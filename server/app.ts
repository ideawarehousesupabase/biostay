import { randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { ROLES } from "../src/domain/config";
import type { Role } from "../src/domain/types";
import { hashPassword, verifyPassword } from "./password";
import { createSession, readSession, SESSION_COOKIE, SESSION_MS } from "./session";
import { EmailTakenError, type PublicUser, type UserRecord, type UserStore } from "./users";

export interface AppOptions {
  /** Names of missing environment variables. When any are missing, sign-in is unavailable. */
  missing: string[];
  sessionSecret: string;
  users: UserStore | null;
  secureCookies: boolean;
}

const FIRESTORE_TIMEOUT_MS = 12_000;
const text = (value: unknown, max = 200) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const password = (value: unknown) => (typeof value === "string" && value.length <= 200 ? value : "");
const toPublic = ({ id, fullName, organisationName, email, role }: UserRecord): PublicUser => ({ id, fullName, organisationName, email, role });
const sessionToken = (req: Request) =>
  req.headers.cookie?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);

/** Firestore retries for a long time when credentials are wrong; fail in a useful time instead. */
function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Firestore timed out")), FIRESTORE_TIMEOUT_MS); });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function createApp({ missing, sessionSecret, users, secureCookies }: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", express.json({ limit: "10kb" }));

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false,
    message: { message: "Too many attempts. Wait 15 minutes and try again." },
  });
  const cookie = { httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/" } as const;
  const notConfigured = (res: Response) => res.status(503).json({
    code: "CONFIG_REQUIRED", missing, message: "Accounts are not set up yet. Firebase configuration is required before anyone can register or sign in.",
  });
  const unavailable = (res: Response, error: unknown) => {
    console.error("[auth] Firestore request failed:", error instanceof Error ? error.message : error);
    return res.status(503).json({
      code: "FIRESTORE_UNAVAILABLE", message: "Could not connect to Firestore. Check the Firebase values in .env and that the Firestore database exists, then restart the server.",
    });
  };
  // Verified against when no account exists, so response time does not reveal which emails are registered.
  const decoyHash = hashPassword(randomUUID());

  app.get("/api/auth/me", (req, res) => {
    const user = readSession(sessionToken(req), sessionSecret);
    if (user) res.json({ user });
    else res.status(401).json({ message: "Not signed in." });
  });

  app.post("/api/auth/logout", (_req, res) => { res.clearCookie(SESSION_COOKIE, cookie).status(204).end(); });

  app.post("/api/auth/register", limiter, async (req, res) => {
    if (missing.length || !users) return notConfigured(res);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = text(body.fullName);
    const organisationName = text(body.organisationName);
    const email = text(body.email, 254).toLowerCase();
    const secret = password(body.password);
    const fields: Record<string, string> = {};
    if (!fullName) fields.fullName = "Enter your full name.";
    if (!organisationName) fields.organisationName = "Enter your hotel or organisation name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter a valid email address.";
    if (!ROLES.includes(body.role as Role)) fields.role = "Choose your role.";
    if (secret.length < 8) fields.password = "Use between 8 and 200 characters.";
    if (body.confirmPassword !== body.password) fields.confirmPassword = "The passwords do not match.";
    if (Object.keys(fields).length) return res.status(400).json({ message: "Check the highlighted fields.", fields });

    try {
      await withTimeout(users.create({
        id: randomUUID(), fullName, organisationName, email, role: body.role as Role,
        passwordHash: await hashPassword(secret), createdAt: new Date().toISOString(),
      }));
      return res.status(201).json({ message: "Account created." });
    } catch (error) {
      if (error instanceof EmailTakenError) {
        const message = "An account with this email address already exists.";
        return res.status(409).json({ message, fields: { email: message } });
      }
      return unavailable(res, error);
    }
  });

  app.post("/api/auth/login", limiter, async (req, res) => {
    if (missing.length || !users) return notConfigured(res);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = text(body.email, 254).toLowerCase();
    const secret = password(body.password);
    if (!email || !secret) return res.status(400).json({ message: "Enter your email address and password." });
    let user: UserRecord | null;
    try {
      user = await withTimeout(users.findByEmail(email));
    } catch (error) {
      return unavailable(res, error);
    }
    const matches = await verifyPassword(secret, user?.passwordHash ?? (await decoyHash));
    if (!user || !matches) return res.status(401).json({ message: "The email address or password is incorrect." });
    res.cookie(SESSION_COOKIE, createSession(toPublic(user), sessionSecret), { ...cookie, maxAge: SESSION_MS });
    return res.json({ user: toPublic(user) });
  });

  app.use("/api", (_req, res) => { res.status(404).json({ message: "Not found." }); });
  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error("[server]", error);
    res.status(status).json({ message: status === 500 ? "Something went wrong." : "The request could not be read." });
  };
  app.use(onError);
  return app;
}

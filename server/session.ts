import { createHmac, timingSafeEqual } from "node:crypto";
import type { PublicUser } from "./users";

export const SESSION_COOKIE = "biostay_session";
export const SESSION_MS = 8 * 60 * 60 * 1000;

const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest();

/** A signed, expiring token. It holds no password data and is only ever sent as an HttpOnly cookie. */
export function createSession(user: PublicUser, secret: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ user, exp: now + SESSION_MS })).toString("base64url");
  return `${body}.${sign(body, secret).toString("base64url")}`;
}

export function readSession(token: string | undefined, secret: string, now = Date.now()): PublicUser | null {
  const [body, signature] = token?.split(".") ?? [];
  if (!body || !signature || !secret) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { user, exp } = JSON.parse(Buffer.from(body, "base64url").toString()) as { user: PublicUser; exp: number };
  return exp > now ? user : null;
}

import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../server/app";
import { readConfig } from "../../server/config";
import { hashPassword, verifyPassword } from "../../server/password";
import { createSession, readSession } from "../../server/session";
import { EmailTakenError, type UserRecord, type UserStore } from "../../server/users";

const SECRET = "x".repeat(40);
const account = {
  fullName: "Fran Desk", organisationName: "Larkmere", email: "Fran@Example.com", role: "Front Desk Staff",
  password: "correct horse", confirmPassword: "correct horse",
};

/** Stands in for Firestore so the HTTP layer can be tested without credentials. */
function memoryStore() {
  const users: UserRecord[] = [];
  const store: UserStore = {
    findByEmail: async (email) => users.find((u) => u.email === email) ?? null,
    create: async (user) => {
      if (users.some((u) => u.email === user.email)) throw new EmailTakenError();
      users.push(user);
    },
  };
  return { users, store };
}

let users: UserRecord[];
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  const m = memoryStore();
  users = m.users;
  app = createApp({ missing: [], sessionSecret: SECRET, users: m.store, secureCookies: false });
});
const register = (over = {}) => request(app).post("/api/auth/register").send({ ...account, ...over });
const login = (email = account.email, password = account.password) => request(app).post("/api/auth/login").send({ email, password });

describe("passwords and sessions", () => {
  it("hashes with a fresh salt and verifies", async () => {
    const [a, b] = await Promise.all([hashPassword("secret-one"), hashPassword("secret-one")]);
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret-one");
    expect(await verifyPassword("secret-one", a)).toBe(true);
    expect(await verifyPassword("secret-two", a)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });
  it("rejects tampered, foreign and expired sessions", () => {
    const user = { id: "1", fullName: "A", organisationName: "B", email: "a@b.c", role: "Housekeeping Staff" as const };
    const token = createSession(user, SECRET, 1000);
    expect(readSession(token, SECRET, 1000)).toEqual(user);
    expect(readSession(token, "y".repeat(40), 1000)).toBeNull();
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ user: { ...user, role: "Supervisor / Hotel Manager" }, exp: 9e15 })).toString("base64url");
    expect(readSession(`${forged}.${sig}`, SECRET, 1000)).toBeNull();
    expect(readSession(body, SECRET, 1000)).toBeNull();
    expect(readSession(token, SECRET, 1000 + 9 * 3600_000)).toBeNull();
    expect(readSession(undefined, SECRET)).toBeNull();
  });
});

describe("registration", () => {
  it("creates a hashed account with the agreed document fields", async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|scrypt/);
    expect(Object.keys(users[0]).sort()).toEqual(["createdAt", "email", "fullName", "id", "organisationName", "passwordHash", "role"]);
    expect(users[0].email).toBe("fran@example.com");
    expect(users[0].passwordHash).not.toContain(account.password);
  });
  it("rejects a duplicate email whatever its case", async () => {
    await register();
    const res = await register({ email: "FRAN@example.com " });
    expect(res.status).toBe(409);
    expect(users).toHaveLength(1);
  });
  it.each([
    ["fullName", { fullName: "  " }], ["organisationName", { organisationName: "" }], ["email", { email: "nope" }],
    ["role", { role: "Administrator" }], ["password", { password: "short", confirmPassword: "short" }],
    ["confirmPassword", { confirmPassword: "different" }], ["email", { email: { $ne: null } }],
  ])("reports an invalid %s", async (field, over) => {
    const res = await register(over);
    expect(res.status).toBe(400);
    expect(res.body.fields[field]).toBeTruthy();
    expect(users).toHaveLength(0);
  });
});

describe("login", () => {
  it("opens a session that /me and logout honour", async () => {
    await register();
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send({ email: "fran@example.com", password: account.password });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ fullName: "Fran Desk", role: "Front Desk Staff" });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/);
    expect((await agent.get("/api/auth/me")).body.user.email).toBe("fran@example.com");
    await agent.post("/api/auth/logout");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
  it("gives the same answer for a wrong password and an unknown email", async () => {
    await register();
    const [wrong, unknown] = await Promise.all([login(account.email, "wrong password"), login("nobody@example.com")]);
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });
  it("rejects malformed bodies without crashing", async () => {
    expect((await request(app).post("/api/auth/login").send({ email: ["a"], password: {} })).status).toBe(400);
    expect((await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad")).status).toBe(400);
  });
  it("limits repeated attempts", async () => {
    let last = 0;
    for (let i = 0; i < 25; i++) last = (await request(app).post("/api/auth/login").send({ email: "x", password: "" })).status;
    expect(last).toBe(429);
  });
});

describe("configuration", () => {
  it("names the missing variables instead of failing", async () => {
    const config = readConfig({ FIREBASE_PROJECT_ID: "demo", SESSION_SECRET: "too-short" });
    expect(config.missing).toEqual(["FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "SESSION_SECRET (at least 32 characters)"]);
    const bare = createApp({ missing: config.missing, sessionSecret: "", users: null, secureCookies: false });
    const res = await request(bare).post("/api/auth/login").send({ email: "a@b.co", password: "whatever1" });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: "CONFIG_REQUIRED", missing: config.missing });
    expect((await request(bare).get("/api/auth/me")).status).toBe(401);
  });
  it("turns escaped newlines in the private key into real ones", () => {
    const c = readConfig({ FIREBASE_PROJECT_ID: "p", FIREBASE_CLIENT_EMAIL: "e", FIREBASE_PRIVATE_KEY: "a\\nb", SESSION_SECRET: SECRET });
    expect(c.missing).toEqual([]);
    expect(c.privateKey).toBe("a\nb");
  });
  it("reports an unreachable Firestore clearly and without internals", async () => {
    const broken: UserStore = { findByEmail: async () => { throw new Error("16 UNAUTHENTICATED secret-detail"); }, create: async () => { throw new Error("x"); } };
    const res = await request(createApp({ missing: [], sessionSecret: SECRET, users: broken, secureCookies: false })).post("/api/auth/login").send({ email: "a@b.co", password: "whatever1" });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("FIRESTORE_UNAVAILABLE");
    expect(JSON.stringify(res.body)).not.toContain("secret-detail");
  });
});

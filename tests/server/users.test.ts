import type { Firestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { EmailTakenError, firestoreUsers, type UserRecord } from "../../server/users";

/** Just enough of the Firestore API to check how the users collection is queried and written. */
function fakeFirestore() {
  const docs = new Map<string, UserRecord>();
  const used: string[] = [];
  const query = (email: string) => ({
    limit: () => ({ get: async () => { const found = [...docs.values()].filter((d) => d.email === email); return { empty: !found.length, docs: found.map((d) => ({ data: () => d })) }; } }),
  });
  const db = {
    collection: (name: string) => { used.push(name); return { where: (_f: string, _op: string, email: string) => query(email), doc: (id: string) => ({ id }) }; },
    runTransaction: (fn: (tx: unknown) => Promise<void>) => fn({ get: (q: { get: () => unknown }) => q.get(), create: (ref: { id: string }, data: UserRecord) => { docs.set(ref.id, data); } }),
  };
  return { db: db as unknown as Firestore, docs, used };
}
const user: UserRecord = { id: "u1", fullName: "A", organisationName: "B", email: "a@b.co", role: "Front Desk Staff", passwordHash: "scrypt$x$y", createdAt: "2026-01-01T00:00:00.000Z" };

describe("Firestore users collection", () => {
  it("stores each account under its id and finds it by email", async () => {
    const { db, docs, used } = fakeFirestore();
    const users = firestoreUsers(db);
    expect(await users.findByEmail(user.email)).toBeNull();
    await users.create(user);
    expect(used).toEqual(["users"]);
    expect(docs.get("u1")).toEqual(user);
    expect(await users.findByEmail(user.email)).toEqual(user);
  });
  it("refuses a second account with the same email", async () => {
    const { db, docs } = fakeFirestore();
    const users = firestoreUsers(db);
    await users.create(user);
    await expect(users.create({ ...user, id: "u2" })).rejects.toBeInstanceOf(EmailTakenError);
    expect(docs.size).toBe(1);
  });
});

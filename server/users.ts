import type { Firestore } from "firebase-admin/firestore";
import type { Role } from "../src/domain/types";

export interface UserRecord {
  id: string;
  fullName: string;
  organisationName: string;
  email: string;
  role: Role;
  passwordHash: string;
  createdAt: string;
}
export type PublicUser = Omit<UserRecord, "passwordHash" | "createdAt">;

export class EmailTakenError extends Error {}

export interface UserStore {
  findByEmail(email: string): Promise<UserRecord | null>;
  /** Throws EmailTakenError when the email already has an account. */
  create(user: UserRecord): Promise<void>;
}

export function firestoreUsers(db: Firestore): UserStore {
  const users = db.collection("users");
  const byEmail = (email: string) => users.where("email", "==", email).limit(1);
  return {
    async findByEmail(email) {
      const { docs } = await byEmail(email).get();
      return docs.length ? (docs[0].data() as UserRecord) : null;
    },
    // Checking and creating in one transaction stops two simultaneous sign-ups sharing an email.
    create: (user) => db.runTransaction(async (tx) => {
      if (!(await tx.get(byEmail(user.email))).empty) throw new EmailTakenError();
      tx.create(users.doc(user.id), user);
    }),
  };
}

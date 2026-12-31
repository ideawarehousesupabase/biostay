import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ServerConfig } from "./config";
import { firestoreUsers, type UserStore } from "./users";

/** Connects to Firestore with the service account. This is the only place it is opened. */
export function connectUsers({ projectId, clientEmail, privateKey }: ServerConfig): UserStore {
  return firestoreUsers(getFirestore(initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId })));
}

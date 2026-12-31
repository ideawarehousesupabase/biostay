/** Server-only settings. Nothing in this folder is ever bundled into the browser build. */
export interface ServerConfig {
  missing: string[];
  projectId: string;
  clientEmail: string;
  privateKey: string;
  sessionSecret: string;
}

export function readConfig(env: Record<string, string | undefined>): ServerConfig {
  const get = (name: string) => env[name]?.trim() ?? "";
  const missing = ["FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY"].filter((name) => !get(name));
  if (get("SESSION_SECRET").length < 32) missing.push("SESSION_SECRET (at least 32 characters)");
  return {
    missing,
    projectId: get("FIREBASE_PROJECT_ID"),
    clientEmail: get("FIREBASE_CLIENT_EMAIL"),
    privateKey: get("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
    sessionSecret: get("SESSION_SECRET"),
  };
}

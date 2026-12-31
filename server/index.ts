import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app";
import { readConfig } from "./config";
import { connectUsers } from "./firebase";
import type { UserStore } from "./users";

const root = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
// Values already set in the environment win; .env.local wins over .env.
for (const file of [".env.local", ".env"]) if (existsSync(root(file))) process.loadEnvFile(root(file));

const config = readConfig(process.env);
let users: UserStore | null = null;
if (!config.missing.length) {
  try {
    users = connectUsers(config);
  } catch (error) {
    console.error("[server] The Firebase service account could not be loaded:", error instanceof Error ? error.message : error);
    config.missing.push("FIREBASE_PRIVATE_KEY (the current value is not a valid key)");
  }
}
if (config.missing.length) console.warn(`[server] Sign-in is unavailable until these are set in .env: ${config.missing.join(", ")}`);

const server = express();
server.disable("x-powered-by");
const dist = root("dist");
if (existsSync(dist)) server.use(express.static(dist));
const api = createApp({ missing: config.missing, sessionSecret: config.sessionSecret, users, secureCookies: process.env.NODE_ENV === "production" });
if (existsSync(dist)) server.get(/^\/(?!api\/)/, (_req, res) => { res.sendFile("index.html", { root: dist }); });
server.use(api);

// In development the web server owns PORT, so the account server keeps the port vite.config.ts proxies to.
const port = (!process.argv.includes("--dev") && Number(process.env.PORT)) || 8787;
server.listen(port, () => console.log(`[server] http://localhost:${port}`));

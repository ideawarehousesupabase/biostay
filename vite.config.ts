import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173, proxy: { "/api": "http://localhost:8787" } },
  test: {
    projects: [
      { extends: true, test: { name: "client", environment: "jsdom", include: ["tests/client/**/*.test.{ts,tsx}"], setupFiles: ["tests/client/setup.ts"] } },
      { extends: true, test: { name: "server", environment: "node", include: ["tests/server/**/*.test.ts"] } },
    ],
  },
});

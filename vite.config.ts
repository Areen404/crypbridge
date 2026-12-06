import { privateFileDeny } from "./dev-file-policy.ts";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
const hosts = [
  process.env.REPLIT_DEV_DOMAIN,
  ...(process.env.REPLIT_DOMAINS || "").split(","),
].filter((v): v is string => Boolean(v));
export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    fs: { deny: privateFileDeny },
    strictPort: true,
    port: 5000,
    host: "0.0.0.0",
    allowedHosts: hosts,
    watch: {
      ignored: [
        "**/.local/**",
        "**/.cache/**",
        "**/.codex-private/**",
        "**/test-results/**",
        "**/playwright-report/**",
        "**/server/**",
        "**/prisma/**",
      ],
    },
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET || "http://127.0.0.1:3001",
        configure(proxy) {
          proxy.on("error", (_error, req, res) => {
            if (!("writeHead" in res) || res.headersSent) return;
            res.writeHead(502, { "Content-Type": "application/json", "Cache-Control": "no-store" });
            res.end(JSON.stringify({
              code: "API_UNAVAILABLE",
              error: "Cannot reach the API server. Check that the backend is running and retry.",
            }));
            console.error(JSON.stringify({ event: "api.proxy.failed", method: req.method, path: req.url, code: "API_UNAVAILABLE" }));
          });
        },
      },
      "/merchant": process.env.API_PROXY_TARGET || "http://127.0.0.1:3001",
      "/mock": "http://127.0.0.1:3001",
      "/ws": { target: "ws://127.0.0.1:3001", ws: true },
    },
  },
});

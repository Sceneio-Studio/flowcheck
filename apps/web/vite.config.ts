import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "./src") } },
  server: {
    host: "127.0.0.1",
    port: 5173,
    allowedHosts: true,
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3001", changeOrigin: true },
      "/docs": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3001", changeOrigin: true },
    },
  },
  build: { outDir: "dist", sourcemap: true },
});

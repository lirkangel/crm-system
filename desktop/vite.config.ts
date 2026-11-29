/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  // Tauri expects the dev server on a fixed port; fail fast if it is taken
  // so the shell (devUrl: http://localhost:1420) always connects reliably.
  server: {
    port: 1420,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    // Tauri loads the bundle from disk, not over a network, so one ~510 kB chunk costs no download time. The limit
    // is raised a little above today's size to keep the warning useful; route-level lazy loading belongs with the
    // dental slice, when a second plugin makes splitting pay.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: true,
  },
});

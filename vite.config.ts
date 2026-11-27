import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: { maxWorkers: 2, environment: "jsdom", setupFiles: ["tests/setup.ts"] },
  build: { chunkSizeWarningLimit: 1600 },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative base path — critical for chrome-extension:// protocol
  base: './',
  build: {
    outDir: '../extension/dashboard',
    emptyOutDir: true
  },
  server: {
    port: 5173
  }
});

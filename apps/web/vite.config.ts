import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // tldraw alone is ~1.9 MB minified; split it out later if load time matters.
  build: { chunkSizeWarningLimit: 2500 },
});

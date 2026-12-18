import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // During development, send any request starting with /api to FastAPI...
    proxy: {
      "/api": "http://localhost:8000",
      // ...and the live-updates WebSocket too.
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
});

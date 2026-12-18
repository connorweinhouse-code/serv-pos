import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // During development, send any request starting with /api to FastAPI.
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});

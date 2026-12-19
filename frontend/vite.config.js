import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable ("Add to Home Screen") and caches the app shell
    // (HTML, JS, CSS, icons) so it still opens on a weak or dropped connection.
    VitePWA({
      // "prompt": a new version waits until src/appUpdates.js decides it's safe to
      // switch (it then reloads the page once). Registered from src/main.jsx.
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Serv POS",
        short_name: "Serv",
        description: "Restaurant orders for servers and the kitchen",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#1b1714",
        background_color: "#1b1714",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Any page address (/server/menu, /kitchen, ...) opens the cached app...
        navigateFallback: "/index.html",
        // ...but API calls and the live connection always go to the network.
        navigateFallbackDenylist: [/^\/api\//, /^\/ws/],
      },
    }),
  ],
  server: {
    // During development, send any request starting with /api to FastAPI...
    proxy: {
      "/api": "http://localhost:8000",
      // ...and the live-updates WebSocket too.
      "/ws": { target: "ws://localhost:8000", ws: true },
    },
  },
});

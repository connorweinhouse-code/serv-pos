import { registerSW } from "virtual:pwa-register";

// Keeps the installed app (the PWA) up to date without reinstalling.
// The app keeps a copy of itself on the device so it opens offline; this checks
// for a newer version whenever the app comes back to the foreground and every
// 30 minutes, downloads it in the background, then reloads once to switch over.
// Unsent orders, the outbox and the server's name are saved on the device, so a
// reload loses nothing, but it waits while someone is on an item screen, where
// half-typed special instructions would be lost.

const CHECK_EVERY_MS = 30 * 60 * 1000;

function safeToReload() {
  return !window.location.pathname.startsWith("/server/menu/item/");
}

export function startAppUpdates() {
  let waiting = null; // timer that retries until it's safe to reload

  const updateSW = registerSW({
    immediate: true,
    // A new version has been downloaded and is ready to use.
    onNeedRefresh() {
      const apply = () => {
        if (!safeToReload()) return;
        clearInterval(waiting);
        updateSW(true); // switch to the new version and reload the page
      };
      apply();
      if (!safeToReload()) waiting = setInterval(apply, 2000);
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {}); // offline: try next time
      };
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
    },
  });
}

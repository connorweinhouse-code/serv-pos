// Remembers which role this device was set up as ("server", "kitchen" or "manager"),
// so opening the app goes straight to that view next time.

const ROLE_KEY = "servpos.role";
const ROLE_PATHS = { server: "/server", kitchen: "/kitchen", manager: "/manager" };

export function getRolePath() {
  return ROLE_PATHS[localStorage.getItem(ROLE_KEY)] ?? null;
}

export function saveRole(role) {
  localStorage.setItem(ROLE_KEY, role);
}

export function clearRole() {
  localStorage.removeItem(ROLE_KEY);
}

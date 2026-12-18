const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatPrice(cents) {
  return money.format(cents / 100);
}

// Price of one line in the order: (item + its modifiers) x quantity.
export function lineTotalCents(line) {
  const modifiers = line.modifiers.reduce((sum, m) => sum + m.priceCents, 0);
  return (line.priceCents + modifiers) * line.quantity;
}

export function orderTotalCents(lines) {
  return lines.reduce((sum, line) => sum + lineTotalCents(line), 0);
}

export function countItems(lines) {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function timeAgo(isoDate) {
  const minutes = Math.floor((Date.now() - Date.parse(isoDate)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
}

// Stopwatch-style "m:ss" since a time, e.g. "12:05". `now` is passed in so a whole
// screen can share one ticking clock.
export function formatElapsed(isoDate, now) {
  const seconds = Math.max(0, Math.floor((now - Date.parse(isoDate)) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Midnight at the start of today on this device, as an ISO time for the API.
export function startOfToday() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return midnight.toISOString();
}

// Wall-clock time like "7:42 PM".
export function formatClock(isoDate) {
  return new Date(isoDate).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function newOrderId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Browsers only offer randomUUID on https or localhost. This fallback builds the
  // same kind of id, so the app also works when a phone opens it over your Wi-Fi.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

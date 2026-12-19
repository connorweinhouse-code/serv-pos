// Every call to the back end goes through this file.

// An error from a back-end call. `status` is the HTTP status, or 0 when the
// server couldn't be reached at all. `retryable` says whether trying the same
// request again later might work (no connection, or the server had a problem),
// as opposed to the server saying "no" (e.g. 409 conflict, 422 bad data).
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
    this.retryable = status === 0 || status >= 500;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(errorMessage(data, response.status), response.status);
  }
  return data;
}

// FastAPI sends errors as {"detail": "text"} or {"detail": [{"msg": "..."}, ...]}.
function errorMessage(data, status) {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) return detail.map((d) => d.msg).join("; ");
  return `Something went wrong (error ${status}).`;
}

// Tables, server names and the menu rarely change. Each is downloaded once per app session and
// a copy is saved on the device, so a server can keep taking orders offline:
// if the server can't be reached, the last saved copy is used instead.
const sessionCache = new Map(); // path -> promise of the data

function getRarelyChanging(path, { fresh = false } = {}) {
  if (fresh) sessionCache.delete(path); // skip this session's copy and ask the server again
  if (!sessionCache.has(path)) {
    const storageKey = `servpos.cache:${path}`;
    const promise = request(path)
      .then((data) => {
        try {
          localStorage.setItem(storageKey, JSON.stringify(data));
        } catch {
          // storage full or blocked: the app still works, just not offline
        }
        return data;
      })
      .catch((error) => {
        sessionCache.delete(path); // try the network again next time
        const saved = error.retryable ? localStorage.getItem(storageKey) : null;
        if (saved) return JSON.parse(saved);
        throw error;
      });
    sessionCache.set(path, promise);
  }
  return sessionCache.get(path);
}

// Pass { fresh: true } to re-download (e.g. after reconnecting, in case the manager changed them).
export function getTables(options) {
  return getRarelyChanging("/api/tables", options);
}

export function getServers(options) {
  return getRarelyChanging("/api/servers", options);
}

// Replace the saved offline copy of a list after a live change.
export function saveCopy(path, data) {
  sessionCache.set(path, Promise.resolve(data));
  try {
    localStorage.setItem(`servpos.cache:${path}`, JSON.stringify(data));
  } catch {
    // storage full or blocked: only the offline copy is affected
  }
}

// Pass { fresh: true } to re-download (e.g. after reconnecting, in case items were 86'd).
export function getMenu(options) {
  return getRarelyChanging("/api/menu", options);
}

// Keep the saved offline copy of the menu up to date after a live change.
export function saveMenuCopy(menu) {
  saveCopy("/api/menu", menu);
}

// The kitchen's "86" switch: available=false marks the item sold out.
export function setMenuItemAvailable(itemId, available) {
  return request(`/api/menu/${itemId}`, { method: "PATCH", body: JSON.stringify({ available }) });
}

// ---- Manager: server names and tables ----

export function addServer(name) {
  return request("/api/servers", { method: "POST", body: JSON.stringify({ name }) });
}

export function renameServer(id, name) {
  return request(`/api/servers/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
}

export function removeServer(id) {
  return request(`/api/servers/${id}`, { method: "DELETE" });
}

export function addTable(label, seats) {
  return request("/api/tables", { method: "POST", body: JSON.stringify({ label, seats }) });
}

// changes = { label?, seats? }
export function updateTable(id, changes) {
  return request(`/api/tables/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
}

// Refused (409) while the table has active orders; the error says why.
export function removeTable(id) {
  return request(`/api/tables/${id}`, { method: "DELETE" });
}

// ---- Manager: menu ----

// Everything, archived rows included (the server app's getMenu leaves them out). Not cached.
export function getFullMenu() {
  return request("/api/menu?include_archived=true");
}

export function addCategory(name) {
  return request("/api/categories", { method: "POST", body: JSON.stringify({ name }) });
}

// changes = { name?, archived? }
export function updateCategory(id, changes) {
  return request(`/api/categories/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
}

// direction = "up" or "down"
export function moveCategory(id, direction) {
  return request(`/api/categories/${id}/move`, { method: "POST", body: JSON.stringify({ direction }) });
}

// item = { category_id, name, price_cents, description }
export function addMenuItem(item) {
  return request("/api/menu", { method: "POST", body: JSON.stringify(item) });
}

// changes = any of { name, category_id, price_cents, description, archived }
export function updateMenuItem(id, changes) {
  return request(`/api/menu/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function addModifier(itemId, name, priceCents) {
  return request(`/api/menu/${itemId}/modifiers`, {
    method: "POST",
    body: JSON.stringify({ name, price_cents: priceCents }),
  });
}

// changes = any of { name, price_cents, archived }
export function updateModifier(id, changes) {
  return request(`/api/modifiers/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function createOrder(order) {
  return request("/api/orders", { method: "POST", body: JSON.stringify(order) });
}

export function getActiveOrders() {
  return request("/api/orders?status=active");
}

export function getOrder(orderId) {
  return request(`/api/orders/${orderId}`);
}

export function updateOrderStatus(orderId, status) {
  return request(`/api/orders/${orderId}`, { method: "PATCH", body: JSON.stringify({ status }) });
}

// Like updateOrderStatus, but if someone else changed the order first (409), it
// fetches the order's real state and attaches it to the error as `error.order`.
export async function changeOrderStatus(orderId, status) {
  try {
    return await updateOrderStatus(orderId, status);
  } catch (error) {
    if (error.status === 409) {
      error.order = await getOrder(orderId).catch(() => null);
    }
    throw error;
  }
}

// This server's orders created since `since` (an ISO time), any status, newest first.
export function getOrderHistory(serverName, since) {
  const params = new URLSearchParams({ status: "history", since, server_name: serverName });
  return request(`/api/orders?${params}`);
}

// The most recently finished (ready or served) orders, newest first.
export function getRecentlyCompleted(limit = 10) {
  return request(`/api/orders?status=completed&limit=${limit}`);
}

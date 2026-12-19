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

// Tables and the menu rarely change. Each is downloaded once per app session and
// a copy is saved on the device, so a server can keep taking orders offline:
// if the server can't be reached, the last saved copy is used instead.
const sessionCache = new Map(); // path -> promise of the data

function getRarelyChanging(path) {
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

export function getTables() {
  return getRarelyChanging("/api/tables");
}

export function getMenu() {
  return getRarelyChanging("/api/menu");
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

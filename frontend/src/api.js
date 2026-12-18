// Every call to the back end goes through this file.

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorMessage(data, response.status));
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

export function getTables() {
  return request("/api/tables");
}

// The menu rarely changes, so fetch it once and reuse it across screens.
let menuPromise = null;
export function getMenu() {
  if (!menuPromise) {
    menuPromise = request("/api/menu").catch((error) => {
      menuPromise = null; // let the next attempt try again
      throw error;
    });
  }
  return menuPromise;
}

export function createOrder(order) {
  return request("/api/orders", { method: "POST", body: JSON.stringify(order) });
}

export function getActiveOrders() {
  return request("/api/orders?status=active");
}

export function updateOrderStatus(orderId, status) {
  return request(`/api/orders/${orderId}`, { method: "PATCH", body: JSON.stringify({ status }) });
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

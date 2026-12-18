import { useCallback, useEffect, useRef, useState } from "react";
import { getActiveOrders } from "./api.js";

// Live list of active orders, shared by the kitchen display and the server app.
//
// How it stays correct:
// 1. Open the WebSocket first and hold any messages that arrive.
// 2. Load the current active orders from GET /api/orders?status=active.
// 3. Apply the held messages, then every new one as it arrives.
// If the connection drops (server restart, phone asleep), it reconnects and
// repeats steps 1-3, so nothing missed while offline is lost.
//
// onMessage(msg) is called for every change that was applied, so a screen can
// react (highlight a new ticket, vibrate the phone). msg = {type, order}.

const ACTIVE = new Set(["new", "in_progress", "ready"]);
const MAX_RETRY_MS = 10000;

function sortOldestFirst(orders) {
  return [...orders].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

function isOlder(order, lastUpdatedAt) {
  return lastUpdatedAt !== undefined && Date.parse(order.updated_at) < Date.parse(lastUpdatedAt);
}

export function useLiveOrders({ onMessage } = {}) {
  const [orders, setOrders] = useState(null); // null until the first load finishes
  const [connected, setConnected] = useState(false);

  const ordersRef = useRef(null);
  const seenRef = useRef(new Map()); // order id -> newest updated_at we've applied
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  });

  function commit(next) {
    ordersRef.current = next;
    setOrders(next);
  }

  // Add, replace, or (if it's served/cancelled) remove one order. Returns false if
  // the update was older than what we already have and was ignored.
  const applyOrder = useCallback((order) => {
    if (isOlder(order, seenRef.current.get(order.id))) return false;
    seenRef.current.set(order.id, order.updated_at);
    const rest = (ordersRef.current ?? []).filter((o) => o.id !== order.id);
    commit(ACTIVE.has(order.status) ? sortOldestFirst([...rest, order]) : rest);
    return true;
  }, []);

  useEffect(() => {
    let stopped = false;
    let socket = null;
    let retryTimer = null;
    let attempt = 0;

    function handle(msg) {
      if (msg?.order && applyOrder(msg.order)) onMessageRef.current?.(msg);
    }

    function applySnapshot(snapshot) {
      const previous = ordersRef.current;
      const fresh = snapshot.filter((o) => !isOlder(o, seenRef.current.get(o.id)));
      fresh.forEach((o) => seenRef.current.set(o.id, o.updated_at));
      commit(sortOldestFirst(fresh));

      // After a reconnect, report what changed while we were offline
      // (e.g. an order that became ready while the phone was asleep).
      if (previous) {
        for (const order of fresh) {
          const before = previous.find((o) => o.id === order.id);
          if (!before) onMessageRef.current?.({ type: "order_created", order });
          else if (before.status !== order.status) onMessageRef.current?.({ type: "order_updated", order });
        }
      }
    }

    function connect() {
      clearTimeout(retryTimer);
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socket = ws;
      let held = []; // messages that arrive before the snapshot has loaded

      ws.onopen = async () => {
        try {
          const snapshot = await getActiveOrders();
          if (stopped || socket !== ws) return;
          attempt = 0;
          applySnapshot(snapshot);
          const pending = held;
          held = null;
          pending.forEach(handle);
          setConnected(true);
        } catch {
          ws.close(); // try again via onclose
        }
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (held) held.push(msg);
        else handle(msg);
      };

      ws.onclose = () => {
        if (socket !== ws) return;
        setConnected(false);
        if (stopped) return;
        const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt);
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
      };
    }

    // Phones often drop the connection while the screen is off; reconnect right
    // away when the app comes back instead of waiting for the next retry.
    function onVisible() {
      if (document.visibilityState === "visible" && socket?.readyState !== WebSocket.OPEN) {
        attempt = 0;
        socket?.close();
        connect();
      }
    }

    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
    };
  }, [applyOrder]);

  return { orders, connected, applyOrder };
}

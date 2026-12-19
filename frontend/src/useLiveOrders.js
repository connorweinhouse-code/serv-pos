import { useCallback, useEffect, useRef, useState } from "react";
import { getActiveOrders } from "./api.js";
import { applyMenuItem, refreshMenu, replaceMenu } from "./menuStore.js";
import { refreshLists, setServers, setTables } from "./listStore.js";

// Live list of active orders, shared by the kitchen display and the server app.
//
// How it stays correct:
// 1. Open the WebSocket first and hold any messages that arrive.
// 2. Load the current active orders from GET /api/orders?status=active.
// 3. Apply the held messages, then every new one as it arrives.
// If the connection drops (server restart, phone asleep, airplane mode), it
// reconnects with growing waits (1s, 2s, 4s ... up to 30s) and repeats steps 1-3,
// so nothing missed while offline is lost.
//
// Safety net: even while connected, it reloads the list every 30 seconds and
// whenever the app comes back to the foreground, in case a message was lost.
//
// It also passes menu changes (an item 86'd or back, or the manager's edits) to menuStore, and re-downloads
// the menu after each reload, in case a change was missed while disconnected.
// Same for the manager's changes to tables and server names (listStore).
//
// `status` is "live", "reconnecting" or "offline" (the device has no network).
// onMessage(msg) is called for every change that was applied, so a screen can
// react (highlight a new ticket, vibrate the phone). msg = {type, order}.

const ACTIVE = new Set(["new", "in_progress", "ready"]);
const MAX_RETRY_MS = 30000;
const REFRESH_MS = 30000;

// Oldest placed first, so an order that waited offline takes its fair place in the queue.
function sortOldestFirst(orders) {
  return [...orders].sort((a, b) => a.placed_at.localeCompare(b.placed_at) || a.id.localeCompare(b.id));
}

function isOlder(order, lastUpdatedAt) {
  return lastUpdatedAt !== undefined && Date.parse(order.updated_at) < Date.parse(lastUpdatedAt);
}

export function useLiveOrders({ onMessage } = {}) {
  const [orders, setOrders] = useState(null); // null until the first load finishes
  const [connected, setConnected] = useState(false);
  const online = useOnline();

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
    let held = null; // while a snapshot is loading, live messages wait here

    function handle(msg) {
      if (msg?.type === "menu_item_updated" && msg.item) applyMenuItem(msg.item);
      else if (msg?.type === "menu_updated" && msg.menu) replaceMenu(msg.menu);
      else if (msg?.type === "tables_updated" && msg.tables) setTables(msg.tables);
      else if (msg?.type === "servers_updated" && msg.servers) setServers(msg.servers);
      else if (msg?.order && applyOrder(msg.order)) onMessageRef.current?.(msg);
    }

    function applySnapshot(snapshot) {
      const previous = ordersRef.current;
      // If we already hold a newer copy of an order (e.g. the kitchen just changed
      // it), keep ours instead of the snapshot's older one.
      const merged = snapshot.map((o) =>
        isOlder(o, seenRef.current.get(o.id)) ? (previous?.find((p) => p.id === o.id) ?? o) : o
      );
      merged.forEach((o) => seenRef.current.set(o.id, o.updated_at));
      commit(sortOldestFirst(merged));

      // Report what changed while we weren't listening (e.g. an order that
      // became ready while the phone was asleep or offline).
      if (previous) {
        for (const order of merged) {
          const before = previous.find((o) => o.id === order.id);
          if (!before) onMessageRef.current?.({ type: "order_created", order });
          else if (before.status !== order.status) onMessageRef.current?.({ type: "order_updated", order });
        }
      }
    }

    // Load the full list, holding live messages until it's in, then replay them.
    async function loadSnapshot(ws) {
      held = [];
      try {
        const snapshot = await getActiveOrders();
        if (stopped || socket !== ws) return false;
        applySnapshot(snapshot);
        refreshMenu();
        refreshLists();
        return true;
      } finally {
        if (socket === ws) {
          const pending = held ?? [];
          held = null;
          pending.forEach(handle);
        }
      }
    }

    function scheduleReconnect() {
      setConnected(false);
      if (stopped) return;
      clearTimeout(retryTimer);
      const delay = Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt);
      attempt += 1;
      retryTimer = setTimeout(connect, delay);
    }

    // Give up on the current socket (it may look open but be dead) and start over.
    function reconnectNow() {
      const old = socket;
      socket = null; // its onclose is ignored from now on
      old?.close();
      attempt = 0;
      setConnected(false);
      connect();
    }

    function connect() {
      clearTimeout(retryTimer);
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socket = ws;

      ws.onopen = async () => {
        try {
          if (!(await loadSnapshot(ws))) return;
          attempt = 0;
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
        socket = null;
        scheduleReconnect();
      };
    }

    // Safety net: reload the list while connected. If that fails, the
    // connection is probably dead even though the socket hasn't noticed yet.
    async function refresh() {
      const ws = socket;
      if (!ws || ws.readyState !== WebSocket.OPEN || held) return;
      try {
        await loadSnapshot(ws);
      } catch {
        if (socket === ws) reconnectNow();
      }
    }

    function onVisible() {
      if (document.visibilityState !== "visible") return;
      // Phones often drop the connection while the screen is off.
      if (socket?.readyState === WebSocket.OPEN) refresh();
      else reconnectNow();
    }

    connect();
    const refreshTimer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reconnectNow); // network is back: don't wait for the next retry
    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reconnectNow);
      const old = socket;
      socket = null;
      old?.close();
    };
  }, [applyOrder]);

  const status = !online ? "offline" : connected ? "live" : "reconnecting";
  return { orders, status, applyOrder };
}

// True while the device says it has a network connection (false in airplane mode).
export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createOrder } from "./api.js";
import { newOrderId } from "./utils.js";
import { seatLabel } from "./seats.js";

// Shared state for the whole app: who the server is, the order being built, and
// the outbox of orders that couldn't be sent yet. All are saved in localStorage
// so a refresh or dead battery doesn't lose them.

const SERVER_KEY = "servpos.serverName";
const DRAFT_KEY = "servpos.draftOrder";
const OUTBOX_KEY = "servpos.outbox";

const OrderContext = createContext(null);

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function sameChoices(a, b) {
  const ids = (line) => line.modifiers.map((m) => m.id).sort().join(",");
  return (
    a.menuItemId === b.menuItemId &&
    a.notes === b.notes &&
    (a.seat ?? null) === (b.seat ?? null) &&
    ids(a) === ids(b)
  );
}

export function OrderProvider({ children }) {
  const [serverName, setServerNameState] = useState(() => localStorage.getItem(SERVER_KEY));
  // draft = { id, table: {id, label, seats}, lines: [...], lastSeat } or null
  // lastSeat = the seat picked for the last item, offered first for the next one.
  const [draft, setDraft] = useState(() => loadJson(DRAFT_KEY, null));
  const [notice, setNotice] = useState(null);
  // outbox = [{ order: <the POST body, with its id>, tableLabel, placedAt, error? }]
  // placedAt = when Send was tapped (Date.now() on this phone).
  const [outbox, setOutbox] = useState(() => loadJson(OUTBOX_KEY, []));
  const outboxRef = useRef(outbox);
  const flushingRef = useRef(false);

  useEffect(() => {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  }, [draft]);

  function saveOutbox(next) {
    outboxRef.current = next;
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(next));
    setOutbox(next);
  }

  // Keep an order that couldn't be sent. It keeps its id, so sending it again
  // later can never create a duplicate.
  function queueOrder(order, tableLabel, placedAt) {
    if (outboxRef.current.some((entry) => entry.order.id === order.id)) return;
    saveOutbox([...outboxRef.current, { order, tableLabel, placedAt }]);
  }

  // Try to send every waiting order, one at a time. Stops at the first one that
  // fails for lack of connection (the rest would fail too); an order the server
  // rejects is kept with the server's reason so the server can see it and discard it.
  const flushOutbox = useCallback(async () => {
    if (flushingRef.current) return;
    flushingRef.current = true;
    try {
      for (const entry of outboxRef.current.filter((e) => !e.error)) {
        try {
          // Tell the server how long this order has been waiting, so the kitchen
          // sees when it was really placed, not when the connection came back.
          const waitedMs = Math.max(0, Date.now() - (entry.placedAt ?? Date.now()));
          await createOrder({ ...entry.order, placed_ms_ago: waitedMs });
          saveOutbox(outboxRef.current.filter((e) => e.order.id !== entry.order.id));
        } catch (e) {
          if (e.retryable) break;
          saveOutbox(outboxRef.current.map((x) => (x.order.id === entry.order.id ? { ...x, error: e.message } : x)));
        }
      }
    } finally {
      flushingRef.current = false;
    }
  }, []);

  function discardQueued(orderId) {
    saveOutbox(outboxRef.current.filter((e) => e.order.id !== orderId));
  }

  function setServerName(name) {
    localStorage.setItem(SERVER_KEY, name);
    setServerNameState(name);
  }

  // The order id is made here, once, so every retry of "Send" reuses it.
  function startOrder(table) {
    setDraft({ id: newOrderId(), table: { id: table.id, label: table.label, seats: table.seats }, lines: [] });
  }

  // line = { menuItemId, name, priceCents, quantity, modifiers: [{id, name, priceCents}], notes, seat }
  // seat = 1, 2, ... or null for shared.
  function addLine(line) {
    setDraft((d) => {
      const match = d.lines.find((l) => sameChoices(l, line));
      const lines = match
        ? d.lines.map((l) => (l === match ? { ...l, quantity: l.quantity + line.quantity } : l))
        : [...d.lines, { ...line, key: newOrderId() }];
      return { ...d, lines, lastSeat: line.seat };
    });
    setNotice(`Added ${line.quantity} × ${line.name} · ${seatLabel(line.seat)}`);
  }

  function changeQuantity(key, delta) {
    setDraft((d) => ({
      ...d,
      lines: d.lines.map((l) =>
        l.key === key ? { ...l, quantity: Math.min(99, Math.max(1, l.quantity + delta)) } : l
      ),
    }));
  }

  function removeLine(key) {
    setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.key !== key) }));
  }

  function clearDraft() {
    setDraft(null);
  }

  const value = {
    serverName,
    setServerName,
    draft,
    startOrder,
    addLine,
    changeQuantity,
    removeLine,
    clearDraft,
    outbox,
    queueOrder,
    flushOutbox,
    discardQueued,
    notice,
    clearNotice: () => setNotice(null),
  };
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export function useOrder() {
  return useContext(OrderContext);
}

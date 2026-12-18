import { createContext, useContext, useEffect, useState } from "react";
import { newOrderId } from "./utils.js";

// Shared state for the whole app: who the server is, and the order being built.
// Both are saved in localStorage so a refresh or dead battery doesn't lose them.

const SERVER_KEY = "servpos.serverName";
const DRAFT_KEY = "servpos.draftOrder";

const OrderContext = createContext(null);

function loadDraft() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
}

function sameChoices(a, b) {
  const ids = (line) => line.modifiers.map((m) => m.id).sort().join(",");
  return a.menuItemId === b.menuItemId && a.notes === b.notes && ids(a) === ids(b);
}

export function OrderProvider({ children }) {
  const [serverName, setServerNameState] = useState(() => localStorage.getItem(SERVER_KEY));
  // draft = { id, table: {id, label}, lines: [...] } or null
  const [draft, setDraft] = useState(loadDraft);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  }, [draft]);

  function setServerName(name) {
    localStorage.setItem(SERVER_KEY, name);
    setServerNameState(name);
  }

  // The order id is made here, once, so every retry of "Send" reuses it.
  function startOrder(table) {
    setDraft({ id: newOrderId(), table: { id: table.id, label: table.label }, lines: [] });
  }

  // line = { menuItemId, name, priceCents, quantity, modifiers: [{id, name, priceCents}], notes }
  function addLine(line) {
    setDraft((d) => {
      const match = d.lines.find((l) => sameChoices(l, line));
      const lines = match
        ? d.lines.map((l) => (l === match ? { ...l, quantity: l.quantity + line.quantity } : l))
        : [...d.lines, { ...line, key: newOrderId() }];
      return { ...d, lines };
    });
    setNotice(`Added ${line.quantity} × ${line.name}`);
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
    notice,
    clearNotice: () => setNotice(null),
  };
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export function useOrder() {
  return useContext(OrderContext);
}

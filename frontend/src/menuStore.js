import { useEffect, useSyncExternalStore } from "react";
import { getMenu, saveMenuCopy } from "./api.js";

// One shared copy of the menu for the whole app, so when the kitchen marks an
// item sold out ("86"), every screen showing the menu updates at once.
// - useMenu() gives a screen the menu (loading it the first time).
// - applyMenuItem(item) swaps in one changed item (from the WebSocket or the kitchen's own toggle).
// - refreshMenu() re-downloads it, to catch changes missed while disconnected.
// - replaceMenu(menu) puts in a whole new menu (the manager edited it).

let state = { data: null, loading: true, error: null };
let started = false; // has any screen asked for the menu yet?
const listeners = new Set();

function setState(next) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function load(options) {
  setState({ loading: !state.data, error: null });
  try {
    setState({ data: await getMenu(options), loading: false });
  } catch (error) {
    // Keep showing the menu we have, if any; only report the error when there's nothing to show.
    setState({ loading: false, error: state.data ? null : error });
  }
}

// Re-download the menu, but only if some screen has loaded it already this session.
export function refreshMenu() {
  if (state.data) load({ fresh: true });
}

export function applyMenuItem(item) {
  if (!state.data) return;
  const data = state.data.map((group) => ({
    ...group,
    items: group.items.map((existing) => (existing.id === item.id ? { ...existing, ...item } : existing)),
  }));
  saveMenuCopy(data);
  setState({ data });
}

export function replaceMenu(menu) {
  saveMenuCopy(menu);
  setState({ data: menu, loading: false, error: null });
}

// Order lines (from OrderContext) priced at today's menu prices, since the manager
// may have changed a price after the line was added. The server charges the price
// at the moment the order is sent, so this is what the order will really cost.
export function withCurrentPrices(lines, menu) {
  if (!menu) return lines;
  const items = new Map(menu.flatMap((group) => group.items).map((item) => [item.id, item]));
  return lines.map((line) => {
    const item = items.get(line.menuItemId);
    if (!item) return line;
    return {
      ...line,
      priceCents: item.price_cents,
      modifiers: line.modifiers.map((m) => ({
        ...m,
        priceCents: item.modifiers.find((x) => x.id === m.id)?.price_cents ?? m.priceCents,
      })),
    };
  });
}

// Why a line can't be sent any more, or null if it's fine.
export function lineProblem(line, menu) {
  if (!menu) return null;
  const item = menu.flatMap((group) => group.items).find((i) => i.id === line.menuItemId);
  if (!item) return "No longer on the menu";
  if (!item.available) return "Sold out";
  if (line.modifiers.some((m) => !item.modifiers.some((x) => x.id === m.id))) return "An option was removed";
  return null;
}

export function useMenu() {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (!started) {
      started = true;
      load();
    }
  }, []);
  return { ...current, retry: () => load({ fresh: true }) };
}

import { useEffect, useSyncExternalStore } from "react";
import { getMenu, saveMenuCopy } from "./api.js";

// One shared copy of the menu for the whole app, so when the kitchen marks an
// item sold out ("86"), every screen showing the menu updates at once.
// - useMenu() gives a screen the menu (loading it the first time).
// - applyMenuItem(item) swaps in one changed item (from the WebSocket or the kitchen's own toggle).
// - refreshMenu() re-downloads it, to catch changes missed while disconnected.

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

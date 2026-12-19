import { useEffect, useSyncExternalStore } from "react";
import { getServers, getTables, saveCopy } from "./api.js";

// Shared live copies of the tables and the server names. The manager can change
// them at any time; the WebSocket delivers the whole new list (tables_updated /
// servers_updated), and every screen showing it updates at once.
// Works like menuStore.js: loaded the first time a screen asks, kept on the
// device for offline use, re-downloaded after each reconnect.

function createListStore(path, download) {
  let state = { data: null, loading: true, error: null };
  let started = false;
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
      setState({ data: await download(options), loading: false });
    } catch (error) {
      setState({ loading: false, error: state.data ? null : error });
    }
  }

  return {
    // A screen's view of the list: { data, loading, error, retry }.
    use() {
      const current = useSyncExternalStore(subscribe, () => state);
      useEffect(() => {
        if (!started) {
          started = true;
          load();
        }
      }, []);
      return { ...current, retry: () => load({ fresh: true }) };
    },
    // Put in a whole new list (from the WebSocket or the manager's own change).
    set(list) {
      saveCopy(path, list);
      setState({ data: list, loading: false, error: null });
    },
    // Re-download, but only if a screen has loaded it this session.
    refresh() {
      if (state.data) load({ fresh: true });
    },
  };
}

const tables = createListStore("/api/tables", getTables);
const servers = createListStore("/api/servers", getServers);

export const useTables = tables.use;
export const useServers = servers.use;
export const setTables = tables.set;
export const setServers = servers.set;

export function refreshLists() {
  tables.refresh();
  servers.refresh();
}

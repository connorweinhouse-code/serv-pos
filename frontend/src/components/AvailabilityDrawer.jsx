import { useState } from "react";
import { setMenuItemAvailable } from "../api.js";
import { applyMenuItem, useMenu } from "../menuStore.js";
import Drawer, { DrawerError } from "./Drawer.jsx";

// Kitchen side panel: every menu item by category with an on/off switch.
// Switching an item off "86s" it: servers' phones show it as Sold out right away.
export default function AvailabilityDrawer({ open, onClose }) {
  const { data: menu, loading, error, retry } = useMenu();
  const [savingId, setSavingId] = useState(null);
  const [saveError, setSaveError] = useState(null);

  if (!open) return null;

  async function toggle(item) {
    setSavingId(item.id);
    setSaveError(null);
    try {
      applyMenuItem(await setMenuItemAvailable(item.id, !item.available));
    } catch (e) {
      setSaveError(`${item.name}: ${e.message}`);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Drawer title="Menu availability" onClose={onClose}>
      {saveError && <DrawerError>{saveError}</DrawerError>}
      {loading && <p className="py-12 text-center text-xl text-muted">Loading…</p>}
      {error && (
        <DrawerError>
          {error.message}
          <button onClick={retry} className="ml-3 min-h-11 underline">
            Try again
          </button>
        </DrawerError>
      )}

      {menu?.map((group) => (
        <section key={group.category} className="mb-6">
          <h3 className="mb-2 text-sm font-bold uppercase tracking-widest text-muted">{group.category}</h3>
          <ul className="space-y-2">
            {group.items.map((item) => (
              <li
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 ${
                  item.available ? "border-ink-3 bg-ink" : "border-soldout bg-soldout/20"
                }`}
              >
                <span className="min-w-0">
                  <span className={`block text-xl font-bold ${item.available ? "" : "text-muted line-through"}`}>
                    {item.name}
                  </span>
                  {!item.available && (
                    <span className="text-sm font-bold uppercase tracking-wide text-soldout-light">86'd · sold out</span>
                  )}
                </span>
                <button
                  role="switch"
                  aria-checked={item.available}
                  aria-label={`${item.name} available`}
                  onClick={() => toggle(item)}
                  disabled={savingId === item.id}
                  className={`relative h-12 w-24 shrink-0 rounded-full text-sm font-black transition disabled:opacity-50 ${
                    item.available ? "bg-ready text-ink" : "bg-ink-3 text-paper"
                  }`}
                >
                  <span
                    className={`absolute top-1 size-10 rounded-full bg-paper shadow transition-all ${
                      item.available ? "left-[3.25rem]" : "left-1"
                    }`}
                    aria-hidden
                  />
                  <span className={`absolute inset-y-0 flex items-center ${item.available ? "left-3" : "right-3"}`}>
                    {item.available ? "ON" : "OFF"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Drawer>
  );
}

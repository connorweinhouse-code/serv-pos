import { useState } from "react";
import { setMenuItemAvailable } from "../api.js";
import { applyMenuItem, useMenu } from "../menuStore.js";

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
    <div className="fixed inset-0 z-30 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Menu availability"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-700 p-4">
          <h2 className="text-2xl font-black">Menu availability</h2>
          <button onClick={onClose} className="min-h-14 rounded-xl bg-slate-700 px-5 text-lg font-bold active:bg-slate-600">
            Close
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {saveError && (
            <p role="alert" className="mb-3 rounded-lg bg-red-900/60 p-3 font-semibold text-red-100">
              {saveError}
            </p>
          )}
          {loading && <p className="py-12 text-center text-xl text-slate-400">Loading…</p>}
          {error && (
            <div role="alert" className="rounded-lg bg-red-900/60 p-3 font-semibold text-red-100">
              {error.message}
              <button onClick={retry} className="ml-3 min-h-11 underline">
                Try again
              </button>
            </div>
          )}

          {menu?.map((group) => (
            <section key={group.category} className="mb-6">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-400">{group.category}</h3>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-xl p-3 ${
                      item.available ? "bg-slate-800" : "bg-red-950/60 ring-1 ring-red-700"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className={`block text-xl font-bold ${item.available ? "" : "text-slate-400 line-through"}`}>
                        {item.name}
                      </span>
                      {!item.available && <span className="text-sm font-bold text-red-300">86'd · sold out</span>}
                    </span>
                    <button
                      role="switch"
                      aria-checked={item.available}
                      aria-label={`${item.name} available`}
                      onClick={() => toggle(item)}
                      disabled={savingId === item.id}
                      className={`relative h-12 w-24 shrink-0 rounded-full text-sm font-black transition disabled:opacity-50 ${
                        item.available ? "bg-emerald-500 text-slate-950" : "bg-slate-600 text-white"
                      }`}
                    >
                      <span
                        className={`absolute top-1 size-10 rounded-full bg-white shadow transition-all ${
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
        </div>
      </aside>
    </div>
  );
}

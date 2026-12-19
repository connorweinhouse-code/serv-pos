import { useEffect, useState } from "react";
import { changeOrderStatus, getRecentlyCompleted } from "../api.js";
import { timeAgo } from "../utils.js";

// Kitchen side panel: the last 10 ready/served orders, each with a "Recall"
// button that sends it back to in_progress (e.g. a dish has to be remade).
export default function CompletedDrawer({ open, onClose, changeCount, onRecalled }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [recallingId, setRecallingId] = useState(null);

  // Load when opened, and reload on every live update while it's open.
  useEffect(() => {
    if (!open) return;
    let active = true;
    getRecentlyCompleted(10).then(
      (data) => {
        if (!active) return;
        setOrders(data);
        setError(null);
      },
      (e) => active && setError(e.message)
    );
    return () => {
      active = false;
    };
  }, [open, changeCount]);

  if (!open) return null;

  async function recall(order) {
    if (!window.confirm(`Recall ${order.table_label} back to the kitchen?`)) return;
    setRecallingId(order.id);
    setError(null);
    try {
      onRecalled(await changeOrderStatus(order.id, "in_progress"));
    } catch (e) {
      if (e.order) {
        // Someone else changed it first: show its real status here and on the board.
        onRecalled(e.order);
        setOrders((list) =>
          list
            .map((o) => (o.id === e.order.id ? e.order : o))
            .filter((o) => o.status === "ready" || o.status === "served")
        );
        setError(`${order.table_label} was already changed on another screen.`);
      } else {
        setError(e.message);
      }
    } finally {
      setRecallingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label="Recently completed"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-700 p-4">
          <h2 className="text-2xl font-black">Recently completed</h2>
          <button onClick={onClose} className="min-h-14 rounded-xl bg-slate-700 px-5 text-lg font-bold active:bg-slate-600">
            Close
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {error && (
            <p role="alert" className="rounded-lg bg-red-900/60 p-3 font-semibold text-red-100">
              {error}
            </p>
          )}
          {orders === null && !error && <p className="py-12 text-center text-xl text-slate-400">Loading…</p>}
          {orders?.length === 0 && <p className="py-12 text-center text-xl text-slate-500">Nothing completed yet</p>}

          {orders?.map((order) => (
            <article key={order.id} className="rounded-xl bg-slate-800 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-3xl font-black">{order.table_label}</p>
                  <p className="text-slate-300">
                    {order.server_name} · {order.status === "served" ? "served" : "ready"} {timeAgo(order.updated_at)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-0.5 text-sm font-bold ${
                    order.status === "served" ? "bg-slate-600 text-slate-100" : "bg-emerald-500 text-slate-950"
                  }`}
                >
                  {order.status === "served" ? "Served" : "Ready"}
                </span>
              </div>
              <ul className="my-3 space-y-1 text-lg">
                {order.items.map((item) => (
                  <li key={item.id}>
                    <span className="font-bold">{item.quantity}×</span> {item.name}
                    {item.modifiers.length > 0 && (
                      <span className="text-amber-300"> · {item.modifiers.map((m) => m.name).join(", ")}</span>
                    )}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => recall(order)}
                disabled={recallingId === order.id}
                className="min-h-14 w-full rounded-xl bg-orange-500 text-xl font-black text-slate-950 active:bg-orange-400 disabled:opacity-50"
              >
                {recallingId === order.id ? "…" : "↩ Recall to kitchen"}
              </button>
            </article>
          ))}
        </div>
      </aside>
    </div>
  );
}

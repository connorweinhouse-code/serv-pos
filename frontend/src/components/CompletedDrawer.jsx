import { useEffect, useState } from "react";
import { changeOrderStatus, getRecentlyCompleted } from "../api.js";
import { timeAgo } from "../utils.js";
import Drawer, { DrawerError } from "./Drawer.jsx";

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
    <Drawer title="Recently completed" onClose={onClose}>
      {error && <DrawerError>{error}</DrawerError>}
      {orders === null && !error && <p className="py-12 text-center text-xl text-muted">Loading…</p>}
      {orders?.length === 0 && <p className="py-12 text-center text-xl text-muted">Nothing completed yet</p>}

      <div className="space-y-3">
        {orders?.map((order) => (
          <article key={order.id} className="rounded-2xl border border-ink-3 bg-ink p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-5xl font-black leading-none">{order.table_label}</p>
                <p className="mt-1 font-bold text-muted">
                  {order.server_name} · {order.status === "served" ? "served" : "ready"} {timeAgo(order.updated_at)}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-0.5 text-sm font-bold uppercase tracking-wide ${
                  order.status === "served" ? "bg-ink-3 text-paper" : "bg-ready text-ink"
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
                    <span className="font-bold text-cooking"> · {item.modifiers.map((m) => m.name).join(", ")}</span>
                  )}
                </li>
              ))}
            </ul>
            <button
              onClick={() => recall(order)}
              disabled={recallingId === order.id}
              className="min-h-14 w-full rounded-xl bg-accent font-display text-3xl font-black uppercase tracking-wide text-ink disabled:opacity-50"
            >
              {recallingId === order.id ? "…" : "↩ Recall to kitchen"}
            </button>
          </article>
        ))}
      </div>
    </Drawer>
  );
}

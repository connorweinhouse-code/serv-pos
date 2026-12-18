import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { updateOrderStatus } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import { Loading, primaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { timeAgo } from "../utils.js";

const STATUS = {
  new: { label: "New", badge: "bg-sky-100 text-sky-800", card: "bg-white" },
  in_progress: { label: "In progress", badge: "bg-amber-100 text-amber-900", card: "bg-white" },
  ready: { label: "Ready to serve", badge: "bg-emerald-600 text-white", card: "bg-emerald-50 ring-2 ring-emerald-500" },
};

export default function MyOrdersScreen() {
  const { serverName } = useOrder();
  // Live orders come from ServerShell, which keeps the WebSocket open.
  const { orders: allOrders, connected, applyOrder } = useOutletContext();
  const orders = allOrders?.filter((order) => order.server_name === serverName);

  return (
    <Layout title="My orders" subtitle={serverName} back="/tables" action={<HeaderLink to="/tables">New order</HeaderLink>}>
      {!connected && allOrders && (
        <p role="status" className="mb-3 rounded-lg bg-amber-100 p-3 font-semibold text-amber-900">
          Connection lost. Reconnecting…
        </p>
      )}
      {!orders && <Loading />}
      {orders?.length === 0 && (
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <p className="mb-4 text-lg text-slate-600">No active orders.</p>
          <Link to="/tables" className={primaryClass}>
            Start an order
          </Link>
        </div>
      )}
      <ul className="grid gap-3">
        {orders?.map((order) => (
          <OrderCard key={order.id} order={order} onChanged={applyOrder} />
        ))}
      </ul>
    </Layout>
  );
}

function OrderCard({ order, onChanged }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const status = STATUS[order.status];

  async function markServed() {
    setSending(true);
    setError(null);
    try {
      onChanged(await updateOrderStatus(order.id, "served")); // removes it from the list right away
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  }

  return (
    <li className={`rounded-xl p-4 shadow-sm ${status.card}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-3xl font-bold">{order.table_label}</span>
        <span className={`rounded-full px-3 py-1 text-base font-bold ${status.badge}`}>{status.label}</span>
      </div>
      <p className="mb-2 text-sm text-slate-500">Sent {timeAgo(order.created_at)}</p>
      <ul className="text-lg">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-semibold">{item.quantity}×</span> {item.name}
            {item.modifiers.length > 0 && (
              <span className="text-slate-600"> · {item.modifiers.map((m) => m.name).join(", ")}</span>
            )}
          </li>
        ))}
      </ul>
      {order.status === "ready" && (
        <>
          {error && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 font-semibold text-red-800">
              {error}
            </p>
          )}
          <button onClick={markServed} disabled={sending} className={`mt-3 ${primaryClass}`}>
            {sending ? "Saving…" : "Mark served"}
          </button>
        </>
      )}
    </li>
  );
}

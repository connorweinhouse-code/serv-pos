import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { updateOrderStatus } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import OrdersTabs from "../components/OrdersTabs.jsx";
import { Loading, alertClass, cardClass, primaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { STATUS } from "../orderStatus.js";
import { timeAgo } from "../utils.js";

export default function MyOrdersScreen() {
  const { serverName } = useOrder();
  // Live orders come from ServerShell, which keeps the WebSocket open.
  const { orders: allOrders, applyOrder } = useOutletContext();
  const orders = allOrders?.filter((order) => order.server_name === serverName);

  return (
    <Layout title="My orders" subtitle={serverName} back="/server/tables" action={<HeaderLink to="/server/tables">New order</HeaderLink>}>
      <OrdersTabs />
      {!orders && <Loading />}
      {orders?.length === 0 && (
        <div className={`p-6 text-center ${cardClass}`}>
          <p className="mb-4 text-lg text-ink-soft">No active orders.</p>
          <Link to="/server/tables" className={primaryClass}>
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
    <li className={`rounded-2xl border p-4 ${status.card}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="font-display text-5xl font-black leading-none">{order.table_label}</span>
        <span className={`rounded-full px-3 py-1 text-base font-bold ${status.badge}`}>{status.label}</span>
      </div>
      <p className="mb-2 mt-1 text-sm font-bold text-ink-soft">Sent {timeAgo(order.placed_at)}</p>
      <ul className="text-lg">
        {order.items.map((item) => (
          <li key={item.id}>
            <span className="font-bold">{item.quantity}×</span> {item.name}
            {item.modifiers.length > 0 && (
              <span className="font-bold text-accent-strong"> · {item.modifiers.map((m) => m.name).join(", ")}</span>
            )}
          </li>
        ))}
      </ul>
      {order.status === "ready" && (
        <>
          {error && (
            <p role="alert" className={`mt-3 ${alertClass}`}>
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

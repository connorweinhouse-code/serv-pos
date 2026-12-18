import { useEffect, useState } from "react";
import { Link } from "react-router";
import { getActiveOrders } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import { Loading, primaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { timeAgo } from "../utils.js";

const REFRESH_MS = 5000; // Step 4 replaces this polling with WebSockets.

const STATUS = {
  new: { label: "New", badge: "bg-sky-100 text-sky-800", card: "bg-white" },
  in_progress: { label: "In progress", badge: "bg-amber-100 text-amber-900", card: "bg-white" },
  ready: { label: "Ready to serve", badge: "bg-emerald-600 text-white", card: "bg-emerald-50 ring-2 ring-emerald-500" },
};

export default function MyOrdersScreen() {
  const { serverName } = useOrder();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const all = await getActiveOrders();
        if (!active) return;
        setOrders(all.filter((order) => order.server_name === serverName));
        setError(null);
      } catch (e) {
        if (active) setError(e.message);
      }
    }
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [serverName]);

  return (
    <Layout title="My orders" subtitle={serverName} back="/tables" action={<HeaderLink to="/tables">New order</HeaderLink>}>
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 font-semibold text-red-800">
          {error} Retrying…
        </p>
      )}
      {orders === null && !error && <Loading />}
      {orders?.length === 0 && (
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <p className="mb-4 text-lg text-slate-600">No active orders.</p>
          <Link to="/tables" className={primaryClass}>
            Start an order
          </Link>
        </div>
      )}
      <ul className="grid gap-3">
        {orders?.map((order) => {
          const status = STATUS[order.status];
          return (
            <li key={order.id} className={`rounded-xl p-4 shadow-sm ${status.card}`}>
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
            </li>
          );
        })}
      </ul>
    </Layout>
  );
}

import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { getOrderHistory } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import OrdersTabs from "../components/OrdersTabs.jsx";
import { ErrorMessage, Loading } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { STATUS } from "../orderStatus.js";
import { formatClock, startOfToday } from "../utils.js";

// This server's orders from today, every status, newest first, filterable by table.
export default function HistoryScreen() {
  const { serverName } = useOrder();
  const { changeCount } = useOutletContext(); // bumps on every live update
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [tableFilter, setTableFilter] = useState("all");

  // Load on open, and again whenever a live update arrives.
  useEffect(() => {
    let active = true;
    getOrderHistory(serverName, startOfToday()).then(
      (data) => {
        if (!active) return;
        setOrders(data);
        setError(null);
      },
      (e) => active && setError(e)
    );
    return () => {
      active = false;
    };
  }, [serverName, changeCount]);

  // One filter button per table that appears in today's orders, in table order.
  const tables = [...new Map((orders ?? []).map((o) => [o.table_id, o.table_label])).entries()].sort(
    (a, b) => a[0] - b[0]
  );
  const shown = tableFilter === "all" ? orders : orders?.filter((o) => o.table_id === tableFilter);
  const servedCount = orders?.filter((o) => o.status === "served").length ?? 0;

  const chip = (selected) =>
    `min-h-12 shrink-0 rounded-full px-5 text-base font-semibold shadow-sm ${
      selected ? "bg-slate-900 text-white" : "bg-white text-slate-700"
    }`;

  return (
    <Layout title="My orders" subtitle={serverName} back="/server/tables" action={<HeaderLink to="/server/tables">New order</HeaderLink>}>
      <OrdersTabs />

      {error && !orders && <ErrorMessage error={error} />}
      {!orders && !error && <Loading />}

      {orders && (
        <>
          <p className="mb-3 text-slate-600">
            Today: <strong>{orders.length}</strong> order{orders.length === 1 ? "" : "s"}, <strong>{servedCount}</strong>{" "}
            served
          </p>

          {tables.length > 1 && (
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
              <button onClick={() => setTableFilter("all")} className={chip(tableFilter === "all")}>
                All tables
              </button>
              {tables.map(([id, label]) => (
                <button key={id} onClick={() => setTableFilter(id)} className={chip(tableFilter === id)}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {shown.length === 0 && (
            <p className="rounded-xl bg-white p-6 text-center text-lg text-slate-600 shadow-sm">No orders yet today.</p>
          )}

          <ul className="grid gap-3">
            {shown.map((order) => {
              const status = STATUS[order.status];
              return (
                <li key={order.id} className={`rounded-xl p-4 shadow-sm ${status.card}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-2xl font-bold">{order.table_label}</span>
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${status.badge}`}>{status.label}</span>
                  </div>
                  <p className="mb-2 text-sm text-slate-500">Sent at {formatClock(order.created_at)}</p>
                  <ul className={`text-base ${order.status === "cancelled" ? "line-through" : ""}`}>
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
        </>
      )}
    </Layout>
  );
}

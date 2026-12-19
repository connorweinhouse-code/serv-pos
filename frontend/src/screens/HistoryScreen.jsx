import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { getOrderHistory } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import OrdersTabs from "../components/OrdersTabs.jsx";
import { ErrorMessage, Loading, cardClass, chipClass } from "../components/ui.jsx";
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

  return (
    <Layout title="My orders" subtitle={serverName} back="/server/tables" action={<HeaderLink to="/server/tables">New order</HeaderLink>}>
      <OrdersTabs />

      {error && !orders && <ErrorMessage error={error} />}
      {!orders && !error && <Loading />}

      {orders && (
        <>
          <p className="mb-3 text-ink-soft">
            Today: <strong>{orders.length}</strong> order{orders.length === 1 ? "" : "s"}, <strong>{servedCount}</strong>{" "}
            served
          </p>

          {tables.length > 1 && (
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
              <button onClick={() => setTableFilter("all")} className={chipClass(tableFilter === "all")}>
                All tables
              </button>
              {tables.map(([id, label]) => (
                <button key={id} onClick={() => setTableFilter(id)} className={chipClass(tableFilter === id)}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {shown.length === 0 && (
            <p className={`p-6 text-center text-lg text-ink-soft ${cardClass}`}>No orders yet today.</p>
          )}

          <ul className="grid gap-3">
            {shown.map((order) => {
              const status = STATUS[order.status];
              return (
                <li key={order.id} className={`rounded-2xl border p-4 ${status.card}`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-4xl font-black leading-none">{order.table_label}</span>
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${status.badge}`}>{status.label}</span>
                  </div>
                  <p className="mb-2 mt-1 text-sm font-bold text-ink-soft">Sent at {formatClock(order.placed_at)}</p>
                  <ul className={`text-base ${order.status === "cancelled" ? "line-through" : ""}`}>
                    {order.items.map((item) => (
                      <li key={item.id}>
                        <span className="font-bold">{item.quantity}×</span> {item.name}
                        {item.modifiers.length > 0 && (
                          <span className="font-bold text-accent-strong"> · {item.modifiers.map((m) => m.name).join(", ")}</span>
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

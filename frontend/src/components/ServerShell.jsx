import { useEffect, useState } from "react";
import { Outlet, useNavigate } from "react-router";
import { useServers } from "../listStore.js";
import { useOrder } from "../OrderContext.jsx";
import { useLiveOrders } from "../useLiveOrders.js";

// Wraps every screen of the server app. It keeps one live connection open while
// the server moves between screens, shares the live orders with those screens,
// and pops up a banner (and vibrates) when one of this server's orders is ready.
export default function ServerShell() {
  const { serverName, outbox, flushOutbox } = useOrder();
  const navigate = useNavigate();
  const [alertIds, setAlertIds] = useState([]);
  // Goes up by one on every live change, so screens like History know to reload.
  const [changeCount, setChangeCount] = useState(0);

  // If the manager renames or removes this server's name, ask them to pick again,
  // so new orders aren't sent under a name that's no longer on the list.
  const { data: servers } = useServers();
  useEffect(() => {
    if (servers && !servers.some((s) => s.name === serverName)) navigate("/server/name", { replace: true });
  }, [servers, serverName, navigate]);

  const live = useLiveOrders({
    onMessage: ({ type, order }) => {
      setChangeCount((n) => n + 1);
      if (type === "order_updated" && order.status === "ready" && order.server_name === serverName) {
        setAlertIds((ids) => (ids.includes(order.id) ? ids : [...ids, order.id]));
        navigator.vibrate?.([200, 100, 200]); // not supported on iPhone; ignored there
      }
    },
  });

  // Send waiting orders as soon as the connection is live, then keep retrying
  // every 15 seconds while any are left (in case the server has a hiccup).
  const waitingCount = outbox.filter((entry) => !entry.error).length;
  useEffect(() => {
    if (live.status !== "live" || waitingCount === 0) return;
    flushOutbox();
    const timer = setInterval(flushOutbox, 15000);
    return () => clearInterval(timer);
  }, [live.status, waitingCount, flushOutbox]);

  // Only show alerts for orders that are still waiting to be served.
  const alerts = alertIds
    .map((id) => live.orders?.find((o) => o.id === id && o.status === "ready"))
    .filter(Boolean);

  function dismiss(id) {
    setAlertIds((ids) => ids.filter((x) => x !== id));
  }

  return (
    <>
      <Outlet context={{ ...live, changeCount }} />

      {alerts.length > 0 && (
        <div role="alert" className="fixed inset-x-0 top-0 z-50 grid gap-2 p-2">
          {alerts.map((order) => (
            <div
              key={order.id}
              className="mx-auto flex w-full max-w-xl animate-rise items-center gap-2 rounded-2xl bg-ready p-3 text-ink shadow-xl ring-4 ring-ready-soft"
            >
              <p className="flex-1 text-xl font-bold">
                <span className="font-display text-3xl font-black uppercase">{order.table_label}</span> is ready to serve!
              </p>
              <button
                onClick={() => {
                  dismiss(order.id);
                  navigate("/server/my-orders");
                }}
                className="min-h-12 rounded-xl bg-ink px-4 text-lg font-bold text-paper"
              >
                View
              </button>
              <button
                onClick={() => dismiss(order.id)}
                className="min-h-12 rounded-xl border-2 border-ink px-4 text-lg font-bold"
              >
                OK
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

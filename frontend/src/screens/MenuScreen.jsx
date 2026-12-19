import { useEffect } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { getMenu } from "../api.js";
import Layout from "../components/Layout.jsx";
import { ErrorMessage, Loading, primaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { useAsync } from "../useAsync.js";
import { countItems, formatPrice, orderTotalCents } from "../utils.js";

export default function MenuScreen() {
  const { serverName, draft, notice, clearNotice } = useOrder();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: menu, loading, error, retry } = useAsync(getMenu);

  // Hide the "Added ..." message after a moment.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(clearNotice, 2500);
    return () => clearTimeout(timer);
  }, [notice]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!draft) return <Navigate to="/server/tables" replace />;

  // The chosen tab lives in the address (?category=Mains) so "back" returns to it.
  const current = menu?.find((c) => c.category === params.get("category")) ?? menu?.[0];
  const itemCount = countItems(draft.lines);

  const footer =
    itemCount > 0 ? (
      <Link to="/server/order" className={primaryClass}>
        Review order · {itemCount} item{itemCount === 1 ? "" : "s"} · {formatPrice(orderTotalCents(draft.lines))}
      </Link>
    ) : null;

  return (
    <Layout title="Menu" subtitle={`${draft.table.label} · ${serverName}`} back="/server/tables" footer={footer}>
      {loading && <Loading />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {menu && (
        <>
          <div className="sticky top-16 z-10 -mx-4 -mt-4 mb-3 flex gap-2 overflow-x-auto bg-slate-100 px-4 py-3">
            {menu.map((group) => (
              <button
                key={group.category}
                onClick={() => setParams({ category: group.category }, { replace: true })}
                className={`min-h-12 shrink-0 rounded-full px-5 text-base font-semibold shadow-sm ${
                  group === current ? "bg-slate-900 text-white" : "bg-white text-slate-700"
                }`}
              >
                {group.category}
              </button>
            ))}
          </div>

          <ul className="grid gap-2">
            {current.items.map((item) => (
              <li key={item.id}>
                <button
                  disabled={!item.available}
                  onClick={() => navigate(`/server/menu/item/${item.id}`)}
                  className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-left shadow-sm active:bg-slate-50 disabled:opacity-50"
                >
                  <span>
                    <span className="block text-lg font-semibold">{item.name}</span>
                    {!item.available && <span className="text-sm font-semibold text-red-700">Sold out</span>}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">{formatPrice(item.price_cents)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-30 flex justify-center px-4">
          <div role="status" className="rounded-full bg-slate-900 px-5 py-3 text-base font-semibold text-white shadow-lg">
            ✓ {notice}
          </div>
        </div>
      )}
    </Layout>
  );
}

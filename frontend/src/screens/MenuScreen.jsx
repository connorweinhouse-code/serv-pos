import { useEffect } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import Layout from "../components/Layout.jsx";
import { ErrorMessage, Loading, cardClass, chipClass, primaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { useMenu, withCurrentPrices } from "../menuStore.js";
import { countItems, formatPrice, orderTotalCents } from "../utils.js";

export default function MenuScreen() {
  const { serverName, draft, notice, clearNotice } = useOrder();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data: menu, loading, error, retry } = useMenu();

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
        Review order · {itemCount} item{itemCount === 1 ? "" : "s"} · {formatPrice(orderTotalCents(withCurrentPrices(draft.lines, menu)))}
      </Link>
    ) : null;

  return (
    <Layout title="Menu" subtitle={`${draft.table.label} · ${serverName}`} back="/server/tables" footer={footer}>
      {loading && <Loading />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {menu && (
        <>
          <div className="sticky top-[var(--header-h,4rem)] z-10 -mx-4 -mt-4 mb-3 flex gap-2 overflow-x-auto border-b border-line bg-paper px-4 py-3">
            {menu.map((group) => (
              <button
                key={group.id ?? group.category}
                onClick={() => setParams({ category: group.category }, { replace: true })}
                className={chipClass(group === current)}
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
                  className={`flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-paper disabled:bg-paper disabled:shadow-none ${cardClass}`}
                >
                  <span>
                    <span className={`block text-lg font-bold ${item.available ? "" : "text-ink-soft line-through"}`}>
                      {item.name}
                    </span>
                    {item.description && <span className="block text-sm text-ink-soft">{item.description}</span>}
                    {!item.available && (
                      <span className="mt-1 inline-block rounded-full bg-soldout px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white">
                        Sold out
                      </span>
                    )}
                  </span>
                  <span className={`text-lg font-bold tabular-nums ${item.available ? "" : "text-ink-soft"}`}>
                    {formatPrice(item.price_cents)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-30 flex justify-center px-4">
          <div role="status" className="animate-rise rounded-full bg-ink px-5 py-3 text-base font-bold text-paper shadow-lg">
            ✓ {notice}
          </div>
        </div>
      )}
    </Layout>
  );
}

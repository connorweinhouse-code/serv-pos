import { Link, useNavigate } from "react-router";
import { getTables } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { ErrorMessage, Loading, cardClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { useAsync } from "../useAsync.js";
import { countItems } from "../utils.js";

export default function TablesScreen() {
  const { serverName, draft, startOrder } = useOrder();
  const navigate = useNavigate();
  const { data: tables, loading, error, retry } = useAsync(getTables);
  const itemCount = draft ? countItems(draft.lines) : 0;

  function pick(table) {
    if (draft?.table.id === table.id) {
      navigate("/server/menu");
      return;
    }
    if (itemCount > 0 && !window.confirm(`Discard the unsent ${draft.table.label} order (${itemCount} items)?`)) {
      return;
    }
    startOrder(table);
    navigate("/server/menu");
  }

  return (
    <Layout title="Pick a table" action={<HeaderLink to="/server/my-orders">My orders</HeaderLink>}>
      <div className={`mb-4 flex items-center justify-between px-4 py-2 ${cardClass}`}>
        <span className="text-lg">
          Server: <strong>{serverName}</strong>
        </span>
        <Link to="/server/name" className="flex min-h-11 items-center px-2 font-bold text-accent-strong">
          Change
        </Link>
      </div>

      {itemCount > 0 && (
        <Link
          to="/server/menu"
          className="mb-4 flex min-h-14 items-center justify-between rounded-2xl border-2 border-accent bg-accent-soft px-4 text-lg font-bold text-ink"
        >
          <span>
            Continue {draft.table.label} · {itemCount} item{itemCount === 1 ? "" : "s"}
          </span>
          <span aria-hidden>›</span>
        </Link>
      )}

      {loading && <Loading />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {tables && (
        <div className="grid grid-cols-3 gap-3">
          {tables.map((table) => (
            <button
              key={table.id}
              onClick={() => pick(table)}
              className={`flex h-24 flex-col items-center justify-center rounded-2xl border bg-card active:bg-paper ${
                draft?.table.id === table.id ? "border-accent ring-4 ring-accent" : "border-line"
              }`}
            >
              <span className="font-display text-5xl font-black leading-none">{table.label}</span>
              <span className="mt-1 text-sm font-bold text-ink-soft">{table.seats} seats</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-8 text-center">
        <SwitchRoleLink />
      </div>
    </Layout>
  );
}

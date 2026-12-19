import { useNavigate } from "react-router";
import Layout from "../components/Layout.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { ErrorMessage, Loading, cardClass } from "../components/ui.jsx";
import { useServers } from "../listStore.js";
import { useOrder } from "../OrderContext.jsx";
import { useLiveOrders } from "../useLiveOrders.js";

export default function ServerScreen() {
  const { serverName, setServerName } = useOrder();
  const navigate = useNavigate();
  const { data: servers, loading, error, retry } = useServers(); // the manager's list
  // This screen sits outside ServerShell, so it opens its own live connection to
  // hear the manager's changes (the orders it also loads aren't used here).
  useLiveOrders();

  function choose(name) {
    setServerName(name);
    navigate("/server/tables", { replace: true });
  }

  return (
    <Layout title="Who's working?" back={serverName ? "/server/tables" : undefined}>
      {loading && <Loading />}
      {error && <ErrorMessage error={error} onRetry={retry} />}
      {servers?.length === 0 && (
        <p className={`p-6 text-center text-lg text-ink-soft ${cardClass}`}>
          No server names yet. Ask the manager to add them.
        </p>
      )}
      <div className="grid gap-3">
        {servers?.map(({ id, name }) => (
          <button
            key={id}
            onClick={() => choose(name)}
            className={`min-h-20 rounded-2xl font-display text-4xl font-extrabold uppercase tracking-wide ${
              name === serverName ? "bg-ink text-paper" : "border border-line bg-card active:bg-paper"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mt-8 text-center">
        <SwitchRoleLink />
      </div>
    </Layout>
  );
}

import { useNavigate } from "react-router";
import Layout from "../components/Layout.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { useOrder } from "../OrderContext.jsx";

const SERVERS = ["Ana", "Ben", "Cara", "Dev"];

export default function ServerScreen() {
  const { serverName, setServerName } = useOrder();
  const navigate = useNavigate();

  function choose(name) {
    setServerName(name);
    navigate("/server/tables", { replace: true });
  }

  return (
    <Layout title="Who's working?" back={serverName ? "/server/tables" : undefined}>
      <div className="grid gap-3">
        {SERVERS.map((name) => (
          <button
            key={name}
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

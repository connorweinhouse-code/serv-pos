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
            className={`min-h-20 rounded-2xl text-2xl font-bold shadow-sm active:scale-[0.98] ${
              name === serverName ? "bg-slate-900 text-white" : "bg-white"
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

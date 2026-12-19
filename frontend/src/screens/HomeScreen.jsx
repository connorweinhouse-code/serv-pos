import { Navigate, useNavigate } from "react-router";
import { getRolePath, saveRole } from "../role.js";

// The front door at "/": pick what this device is for. The choice is remembered,
// so next time the device skips this screen and opens its view directly.
export default function HomeScreen() {
  const navigate = useNavigate();
  const savedPath = getRolePath();
  if (savedPath) return <Navigate to={savedPath} replace />;

  function choose(role, path) {
    saveRole(role);
    navigate(path, { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-slate-900 p-6 text-white">
      <h1 className="text-3xl font-black">serv-pos</h1>
      <p className="text-lg text-slate-300">What is this device for?</p>
      <div className="grid w-full max-w-md gap-4">
        <button
          onClick={() => choose("server", "/server")}
          className="min-h-32 rounded-3xl bg-white text-3xl font-bold text-slate-900 shadow-lg active:scale-[0.98]"
        >
          Server
        </button>
        <button
          onClick={() => choose("kitchen", "/kitchen")}
          className="min-h-32 rounded-3xl bg-amber-400 text-3xl font-bold text-slate-950 shadow-lg active:scale-[0.98]"
        >
          Kitchen display
        </button>
      </div>
    </div>
  );
}


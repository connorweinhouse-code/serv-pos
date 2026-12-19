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
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-ink p-6 text-paper">
      <div className="animate-rise text-center">
        <img src="/favicon.svg" alt="" className="mx-auto mb-4 size-20" />
        <h1 className="font-display text-6xl font-black uppercase leading-none tracking-wide">
          Serv<span className="text-accent">.</span>
        </h1>
        <p className="mt-3 text-lg text-muted">What is this device for?</p>
      </div>
      <div className="grid w-full max-w-md animate-rise gap-4">
        <button
          onClick={() => choose("server", "/server")}
          className="flex min-h-32 flex-col items-center justify-center rounded-3xl bg-accent-strong text-white shadow-[0_4px_0_0_rgb(0_0_0/0.35)] active:bg-accent"
        >
          <span className="font-display text-5xl font-extrabold uppercase tracking-wide">Server</span>
          <span className="text-base text-white/85">Take orders on this phone</span>
        </button>
        <button
          onClick={() => choose("kitchen", "/kitchen")}
          className="flex min-h-32 flex-col items-center justify-center rounded-3xl border-2 border-ink-3 bg-ink-2 text-paper active:bg-ink-3"
        >
          <span className="font-display text-5xl font-extrabold uppercase tracking-wide">Kitchen display</span>
          <span className="text-base text-muted">Show tickets on this screen</span>
        </button>
        <button
          onClick={() => choose("manager", "/manager")}
          className="flex min-h-20 flex-col items-center justify-center rounded-3xl border-2 border-ink-3 text-paper active:bg-ink-2"
        >
          <span className="font-display text-3xl font-extrabold uppercase tracking-wide">Manager</span>
          <span className="text-sm text-muted">Edit servers, tables, and menu</span>
        </button>
      </div>
    </div>
  );
}


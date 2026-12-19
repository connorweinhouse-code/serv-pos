import { Link, useNavigate } from "react-router";
import ServerStatusBar from "./ServerStatusBar.jsx";

// The frame around every screen: dark header on top, page content, optional bar pinned to the bottom.
// `back` can be a path ("/server/tables") or a function to run.
export default function Layout({ title, subtitle, back, action, footer, children }) {
  const navigate = useNavigate();

  function goBack() {
    if (typeof back === "function") back();
    else navigate(back);
  }

  return (
    <div className="flex min-h-dvh flex-col text-slate-900">
      <header className="sticky top-0 z-20 bg-slate-900 text-white">
        <div className="mx-auto flex h-16 max-w-xl items-center gap-2 px-2">
          {back ? (
            <button
              onClick={goBack}
              aria-label="Back"
              className="flex size-12 shrink-0 items-center justify-center rounded-lg text-3xl active:bg-slate-700"
            >
              ‹
            </button>
          ) : (
            <div className="w-2" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold leading-tight">{title}</h1>
            {subtitle && <p className="truncate text-sm text-slate-300">{subtitle}</p>}
          </div>
          {action}
        </div>
        <ServerStatusBar />
      </header>

      <main className={`mx-auto w-full max-w-xl flex-1 p-4 ${footer ? "pb-36" : ""}`}>{children}</main>

      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
        </div>
      )}
    </div>
  );
}

export function HeaderLink({ to, children }) {
  return (
    <Link
      to={to}
      className="flex min-h-12 shrink-0 items-center rounded-lg bg-slate-700 px-3 font-semibold active:bg-slate-600"
    >
      {children}
    </Link>
  );
}

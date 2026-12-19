import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import ServerStatusBar from "./ServerStatusBar.jsx";

// The frame around every screen: dark header on top, page content, optional bar pinned to the bottom.
// `back` can be a path ("/server/tables") or a function to run.
// `banner` is shown under the header (e.g. the connection strip on screens outside the server app).
export default function Layout({ title, subtitle, back, action, banner, footer, children }) {
  const navigate = useNavigate();
  const headerRef = useRef(null);

  // Publish the header's real height (it grows with the connection/outbox bars)
  // as --header-h, so sticky bars below it (menu categories) sit right under it.
  useEffect(() => {
    const header = headerRef.current;
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  function goBack() {
    if (typeof back === "function") back();
    else navigate(back);
  }

  return (
    <div className="flex min-h-dvh flex-col text-ink">
      <header ref={headerRef} className="sticky top-0 z-20 bg-ink text-paper">
        <div className="mx-auto flex h-16 max-w-xl items-center gap-2 px-2">
          {back ? (
            <button
              onClick={goBack}
              aria-label="Back"
              className="flex size-12 shrink-0 items-center justify-center rounded-xl text-4xl leading-none active:bg-ink-3"
            >
              ‹
            </button>
          ) : (
            <div className="w-2" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[1.75rem] font-extrabold uppercase leading-none tracking-wide">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 truncate text-sm font-bold text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
        <ServerStatusBar />
        {banner}
      </header>

      <main className={`mx-auto w-full max-w-xl flex-1 animate-rise p-4 ${footer ? "pb-36" : ""}`}>{children}</main>

      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card/95 backdrop-blur">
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
      className="flex min-h-12 shrink-0 items-center rounded-xl border-2 border-accent px-3 font-bold text-paper active:bg-accent"
    >
      {children}
    </Link>
  );
}

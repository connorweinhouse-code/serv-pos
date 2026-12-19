import { useEffect, useState } from "react";
import { updateOrderStatus } from "../api.js";
import CompletedDrawer from "../components/CompletedDrawer.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { useLiveOrders } from "../useLiveOrders.js";
import { formatElapsed } from "../utils.js";

// Wall-mounted kitchen display: one card ("ticket") per active order, oldest first.

const HIGHLIGHT_MS = 5000;
const WARN_MINUTES = 10;
const LATE_MINUTES = 15;

const STATUS = {
  new: { label: "New", chip: "bg-sky-500/20 text-sky-200" },
  in_progress: { label: "Cooking", chip: "bg-amber-500/20 text-amber-200" },
  ready: { label: "Ready", chip: "bg-emerald-500 text-slate-950" },
};

// The one button each status gets, and the status it moves the order to.
const NEXT_STEP = {
  new: { label: "Start", to: "in_progress", style: "bg-amber-400 text-slate-950 active:bg-amber-300" },
  in_progress: { label: "Ready", to: "ready", style: "bg-emerald-500 text-slate-950 active:bg-emerald-400" },
};

export default function KitchenScreen() {
  const [highlighted, setHighlighted] = useState(() => new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changeCount, setChangeCount] = useState(0); // tells the drawer to reload
  const now = useNow(1000);

  const { orders, connected, applyOrder } = useLiveOrders({
    onMessage: ({ type, order }) => {
      setChangeCount((n) => n + 1);
      if (type !== "order_created") return;
      setHighlighted((ids) => new Set(ids).add(order.id));
      setTimeout(() => {
        setHighlighted((ids) => {
          const next = new Set(ids);
          next.delete(order.id);
          return next;
        });
      }, HIGHLIGHT_MS);
    },
  });

  const count = (status) => orders?.filter((o) => o.status === status).length ?? 0;
  // `orders` is already oldest-first, so both groups keep that order.
  const toCook = orders?.filter((o) => o.status !== "ready") ?? [];
  const ready = orders?.filter((o) => o.status === "ready") ?? [];

  function renderGrid(list) {
    return (
      <div className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] items-start gap-4">
        {list.map((order) => (
          <Ticket
            key={order.id}
            order={order}
            now={now}
            highlighted={highlighted.has(order.id)}
            onChanged={applyOrder}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-950 text-white">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950/95 px-6 py-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-3xl font-black">Kitchen</h1>
          <SwitchRoleLink className="text-slate-400" />
        </div>
        <div className="flex items-center gap-6 text-xl">
          <span>
            <strong>{count("new")}</strong> new
          </span>
          <span>
            <strong>{count("in_progress")}</strong> cooking
          </span>
          <span>
            <strong>{count("ready")}</strong> ready
          </span>
          <span
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-base font-semibold ${
              connected ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
            }`}
          >
            <span className={`size-3 rounded-full ${connected ? "bg-emerald-400" : "animate-pulse bg-red-400"}`} />
            {connected ? "Live" : "Reconnecting…"}
          </span>
          <button
            onClick={() => setDrawerOpen(true)}
            className="min-h-12 rounded-xl bg-slate-800 px-4 text-lg font-bold active:bg-slate-700"
          >
            Recently completed
          </button>
        </div>
      </header>

      <main className="p-6">
        {orders === null && <p className="py-24 text-center text-2xl text-slate-400">Connecting…</p>}
        {orders?.length === 0 && <p className="py-24 text-center text-3xl text-slate-500">No active tickets</p>}

        {/* Tickets still to cook, oldest first: the top-left one is always next. */}
        {orders?.length > 0 && (
          <section className="rounded-2xl border-2 border-amber-600 bg-amber-950/30 p-4">
            <h2 className="mb-4 text-2xl font-black text-amber-300">Cooking required ({toCook.length})</h2>
            {toCook.length > 0 ? (
              renderGrid(toCook)
            ) : (
              <p className="py-8 text-center text-2xl text-slate-400">Nothing to cook</p>
            )}
          </section>
        )}

        {/* Finished tickets waiting for a server, kept apart so they don't crowd the queue. */}
        {ready.length > 0 && (
          <section className="mt-8 rounded-2xl border-2 border-emerald-700 bg-emerald-950/40 p-4">
            <h2 className="mb-4 text-2xl font-black text-emerald-300">Ready for pickup ({ready.length})</h2>
            {renderGrid(ready)}
          </section>
        )}
      </main>

      <CompletedDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        changeCount={changeCount}
        onRecalled={applyOrder}
      />
    </div>
  );
}

// One clock for the whole screen, ticking every `intervalMs`.
function useNow(intervalMs) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function Ticket({ order, now, highlighted, onChanged }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const status = STATUS[order.status];
  const step = NEXT_STEP[order.status];

  // Clear an old error once the ticket moves on.
  useEffect(() => setError(null), [order.status]);

  const minutes = (now - Date.parse(order.created_at)) / 60000;
  const timerStyle =
    minutes >= LATE_MINUTES
      ? "bg-red-600 text-white"
      : minutes >= WARN_MINUTES
        ? "bg-yellow-400 text-slate-950"
        : "bg-slate-700 text-white";

  async function advance() {
    setSending(true);
    setError(null);
    try {
      onChanged(await updateOrderStatus(order.id, step.to));
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <article
      className={`flex flex-col rounded-2xl bg-slate-800 shadow-lg transition ${
        highlighted ? "animate-pulse ring-4 ring-sky-400" : ""
      }`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-slate-700 p-4">
        <div className="min-w-0">
          <p className="text-4xl font-black">{order.table_label}</p>
          <p className="truncate text-lg text-slate-300">{order.server_name}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`rounded-lg px-3 py-1 text-2xl font-bold tabular-nums ${timerStyle}`}>
            {formatElapsed(order.created_at, now)}
          </span>
          <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${status.chip}`}>{status.label}</span>
        </div>
      </header>

      <ul className="flex-1 space-y-4 p-4">
        {order.items.map((item) => (
          <li key={item.id}>
            <p className="flex items-baseline gap-3 text-2xl font-bold">
              <span className="min-w-10 rounded bg-white px-2 text-center text-slate-950">{item.quantity}</span>
              <span>{item.name}</span>
            </p>
            {item.modifiers.map((m) => (
              <p key={m.id} className="ml-[3.25rem] text-xl font-bold uppercase text-amber-300">
                → {m.name}
              </p>
            ))}
            {item.special_instructions && (
              <p className="ml-[3.25rem] mt-1 rounded-lg bg-yellow-300 px-3 py-2 text-lg font-bold text-slate-950">
                ⚠ {item.special_instructions}
              </p>
            )}
          </li>
        ))}
      </ul>

      <footer className="p-4 pt-0">
        {error && (
          <p role="alert" className="mb-2 rounded-lg bg-red-900/60 p-2 font-semibold text-red-100">
            {error}
          </p>
        )}
        {step ? (
          <button
            onClick={advance}
            disabled={sending}
            className={`min-h-16 w-full rounded-xl text-2xl font-black disabled:opacity-50 ${step.style}`}
          >
            {sending ? "…" : step.label}
          </button>
        ) : (
          <p className="flex min-h-16 items-center justify-center rounded-xl border-2 border-dashed border-emerald-500 text-xl font-bold text-emerald-300">
            Waiting for pickup
          </p>
        )}
      </footer>
    </article>
  );
}

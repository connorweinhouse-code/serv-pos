import { useEffect, useState } from "react";
import { changeOrderStatus } from "../api.js";
import AvailabilityDrawer from "../components/AvailabilityDrawer.jsx";
import CompletedDrawer from "../components/CompletedDrawer.jsx";
import ConnectionBanner from "../components/ConnectionBanner.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { useMenu } from "../menuStore.js";
import { useLiveOrders } from "../useLiveOrders.js";
import { formatElapsed } from "../utils.js";

// Wall-mounted kitchen display: one card ("ticket") per active order, oldest first.

const HIGHLIGHT_MS = 5000;
const WARN_MINUTES = 10;
const LATE_MINUTES = 15;
// An order that reached the kitchen this long after it was placed (it waited
// offline on the server's phone) gets a "sent late" tag.
const SENT_LATE_MS = 60 * 1000;

const STATUS = {
  new: { label: "New", chip: "bg-sky-500/20 text-sky-200" },
  in_progress: { label: "Cooking", chip: "bg-amber-500/20 text-amber-200" },
  ready: { label: "Ready", chip: "bg-emerald-500 text-slate-950" },
};

// Status names for messages, including the ones that take a ticket off the screen.
function statusName(status) {
  return STATUS[status]?.label ?? { served: "Served", cancelled: "Cancelled" }[status] ?? status;
}

// The one button each status gets, and the status it moves the order to.
const NEXT_STEP = {
  new: { label: "Start", to: "in_progress", style: "bg-amber-400 text-slate-950 active:bg-amber-300" },
  in_progress: { label: "Ready", to: "ready", style: "bg-emerald-500 text-slate-950 active:bg-emerald-400" },
};

export default function KitchenScreen() {
  const [highlighted, setHighlighted] = useState(() => new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: menu } = useMenu();
  const soldOutCount = menu?.flatMap((group) => group.items).filter((item) => !item.available).length ?? 0;
  const [changeCount, setChangeCount] = useState(0); // tells the drawer to reload
  // order id -> { message, updatedAt }. Kept here, not in the ticket, because a
  // ticket that moves between sections is rebuilt and would lose its message.
  const [ticketErrors, setTicketErrors] = useState({});
  const now = useNow(1000);

  const { orders, status, applyOrder } = useLiveOrders({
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
            error={ticketErrors[order.id]}
            setError={(error) => setTicketErrors((all) => ({ ...all, [order.id]: error }))}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-950 text-white">
      <div className="sticky top-0 z-10">
        <ConnectionBanner status={status} />
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-950/95 px-6 py-4">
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
            <button
              onClick={() => setMenuOpen(true)}
              className={`min-h-12 rounded-xl px-4 text-lg font-bold ${
                soldOutCount > 0 ? "bg-red-700 active:bg-red-600" : "bg-slate-800 active:bg-slate-700"
              }`}
            >
              Menu availability{soldOutCount > 0 ? ` · ${soldOutCount} sold out` : ""}
            </button>
            <button
              onClick={() => setDrawerOpen(true)}
              className="min-h-12 rounded-xl bg-slate-800 px-4 text-lg font-bold active:bg-slate-700"
            >
              Recently completed
            </button>
          </div>
        </header>
      </div>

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

      <AvailabilityDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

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

// `error` ({ message, updatedAt }) is only shown while the ticket is still the
// version it was about, so it disappears as soon as the order changes again.
function Ticket({ order, now, highlighted, onChanged, error, setError }) {
  const [sending, setSending] = useState(false);
  const status = STATUS[order.status];
  const step = NEXT_STEP[order.status];

  // Timed from when the server tapped Send, even if the order waited offline.
  const minutes = (now - Date.parse(order.placed_at)) / 60000;
  const lateMs = Date.parse(order.created_at) - Date.parse(order.placed_at);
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
      onChanged(await changeOrderStatus(order.id, step.to));
    } catch (e) {
      if (e.order) {
        // Someone else changed it first: show the ticket's real status.
        onChanged(e.order);
        setError({
          message: `Already changed on another screen: now ${statusName(e.order.status)}.`,
          updatedAt: e.order.updated_at,
        });
      } else {
        setError({ message: e.message, updatedAt: order.updated_at });
      }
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
          {lateMs >= SENT_LATE_MS && (
            <p className="mt-1 inline-block rounded bg-violet-500/25 px-2 py-0.5 text-sm font-bold text-violet-200">
              Sent late · arrived {Math.round(lateMs / 60000)} min after placing
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`rounded-lg px-3 py-1 text-2xl font-bold tabular-nums ${timerStyle}`}>
            {formatElapsed(order.placed_at, now)}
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
        {error && error.updatedAt === order.updated_at && (
          <p role="alert" className="mb-2 rounded-lg bg-red-900/60 p-2 font-semibold text-red-100">
            {error.message}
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

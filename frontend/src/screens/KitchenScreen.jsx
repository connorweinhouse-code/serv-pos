import { useEffect, useState } from "react";
import { changeOrderStatus } from "../api.js";
import AvailabilityDrawer from "../components/AvailabilityDrawer.jsx";
import CompletedDrawer from "../components/CompletedDrawer.jsx";
import ConnectionBanner from "../components/ConnectionBanner.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { useMenu } from "../menuStore.js";
import { KITCHEN_STATUS as STATUS } from "../orderStatus.js";
import { useLiveOrders } from "../useLiveOrders.js";
import { formatElapsed } from "../utils.js";
import { combineForKitchen, formatSeats } from "../seats.js";

// Wall-mounted kitchen display: one card ("ticket") per active order, oldest first.

const HIGHLIGHT_MS = 5000;
const WARN_MINUTES = 10;
const LATE_MINUTES = 15;
// An order that reached the kitchen this long after it was placed (it waited
// offline on the server's phone) gets a "sent late" tag.
const SENT_LATE_MS = 60 * 1000;

// Status names for messages, including the ones that take a ticket off the screen.
function statusName(status) {
  return STATUS[status]?.label ?? { served: "Served", cancelled: "Cancelled" }[status] ?? status;
}

// The one button each status gets, and the status it moves the order to.
const NEXT_STEP = {
  new: { label: "Start", to: "in_progress", style: "bg-cooking text-ink" },
  in_progress: { label: "Ready", to: "ready", style: "bg-ready text-ink" },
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
    <div className="min-h-dvh bg-ink text-paper">
      <div className="sticky top-0 z-10">
        <ConnectionBanner status={status} />
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink-3 bg-ink/95 px-6 py-3 backdrop-blur">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-5xl font-black uppercase leading-none tracking-wide">
              Kitchen<span className="text-accent">.</span>
            </h1>
            <SwitchRoleLink className="text-muted" />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xl">
            <span className="text-muted">
              <strong className="font-display text-4xl font-black text-new">{count("new")}</strong> new
            </span>
            <span className="text-muted">
              <strong className="font-display text-4xl font-black text-cooking">{count("in_progress")}</strong> cooking
            </span>
            <span className="text-muted">
              <strong className="font-display text-4xl font-black text-ready-light">{count("ready")}</strong> ready
            </span>
            <button
              onClick={() => setMenuOpen(true)}
              className={`min-h-12 rounded-xl px-4 text-lg font-bold ${
                soldOutCount > 0 ? "bg-soldout text-white" : "border-2 border-ink-3 bg-ink-2 active:bg-ink-3"
              }`}
            >
              Menu availability{soldOutCount > 0 ? ` · ${soldOutCount} sold out` : ""}
            </button>
            <button
              onClick={() => setDrawerOpen(true)}
              className="min-h-12 rounded-xl border-2 border-ink-3 bg-ink-2 px-4 text-lg font-bold active:bg-ink-3"
            >
              Recently completed
            </button>
          </div>
        </header>
      </div>

      <main className="animate-rise p-6">
        {orders === null && <p className="py-24 text-center text-2xl text-muted">Connecting…</p>}
        {orders?.length === 0 && (
          <p className="py-24 text-center font-display text-5xl font-extrabold uppercase tracking-wide text-ink-3">
            No active tickets
          </p>
        )}

        {/* Tickets still to cook, oldest first: the top-left one is always next. */}
        {orders?.length > 0 && (
          <section className="rounded-3xl border-2 border-cooking/50 bg-cooking/5 p-4">
            <h2 className="mb-4 font-display text-3xl font-extrabold uppercase tracking-wide text-cooking">
              Cooking required ({toCook.length})
            </h2>
            {toCook.length > 0 ? (
              renderGrid(toCook)
            ) : (
              <p className="py-8 text-center text-2xl text-muted">Nothing to cook</p>
            )}
          </section>
        )}

        {/* Finished tickets waiting for a server, kept apart so they don't crowd the queue. */}
        {ready.length > 0 && (
          <section className="mt-8 rounded-3xl border-2 border-ready/50 bg-ready/5 p-4">
            <h2 className="mb-4 font-display text-3xl font-extrabold uppercase tracking-wide text-ready-light">
              Ready for pickup ({ready.length})
            </h2>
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
      ? "bg-soldout text-white"
      : minutes >= WARN_MINUTES
        ? "bg-cooking text-ink"
        : "bg-ink-3 text-paper";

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
      className={`flex flex-col rounded-2xl border-l-[10px] bg-ink-2 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)] ${status.stripe} ${
        highlighted ? "animate-ticket-new" : ""
      }`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-dashed border-ink-3 p-4">
        <div className="min-w-0">
          <p className="font-display text-6xl font-black leading-none">{order.table_label}</p>
          <p className="mt-1 truncate text-lg font-bold text-muted">{order.server_name}</p>
          {lateMs >= SENT_LATE_MS && (
            <p className="mt-1 inline-block rounded-md border border-muted/50 px-2 py-0.5 text-sm font-bold text-paper">
              Sent late · arrived {Math.round(lateMs / 60000)} min after placing
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`rounded-xl px-3 py-1 font-display text-4xl font-black leading-none tabular-nums ${timerStyle}`}>
            {formatElapsed(order.placed_at, now)}
          </span>
          <span className={`rounded-full px-3 py-0.5 text-sm font-bold uppercase tracking-wide ${status.chip}`}>
            {status.label}
          </span>
        </div>
      </header>

      <ul className="flex-1 space-y-4 p-4">
        {combineForKitchen(order.items).map((group) => (
          <li key={group.key}>
            <p className="flex flex-wrap items-baseline gap-x-3 text-[1.7rem] font-bold leading-tight">
              <span className="min-w-11 rounded-lg bg-paper px-2 text-center font-display font-black text-ink">
                {group.quantity}
              </span>
              <span>{group.name}</span>
              {/* Seats of the plain portions: small and quiet, so they don't crowd the ticket. */}
              {group.plainSeats.length > 0 && (
                <span className="text-base font-bold text-muted">{formatSeats(group.plainSeats)}</span>
              )}
            </p>
            {group.variants.map((variant) => (
              <div key={variant.key} className="ml-14 mt-1">
                <p className="flex flex-wrap items-center gap-x-2 text-xl font-bold uppercase tracking-wide text-cooking">
                  {variant.quantity !== group.quantity && (
                    <span className="font-display text-2xl font-black text-paper">{variant.quantity}×</span>
                  )}
                  {variant.modifiers.length > 0 && <span>→ {variant.modifiers.map((m) => m.name).join(", ")}</span>}
                  {/* Changed or allergy portions keep a clearly visible seat, so they reach the right guest. */}
                  {variant.seats.length > 0 && (
                    <span className="rounded-md bg-accent px-2 font-display text-xl font-black normal-case leading-snug text-ink">
                      {formatSeats(variant.seats)}
                    </span>
                  )}
                </p>
                {variant.note && (
                  <p className="mt-1 rounded-lg bg-note px-3 py-2 text-xl font-bold text-ink">⚠ {variant.note}</p>
                )}
              </div>
            ))}
          </li>
        ))}
      </ul>

      <footer className="p-4 pt-0">
        {error && error.updatedAt === order.updated_at && (
          <p role="alert" className="mb-2 rounded-lg bg-soldout/30 p-2 font-bold text-soldout-light">
            {error.message}
          </p>
        )}
        {step ? (
          <button
            onClick={advance}
            disabled={sending}
            className={`min-h-16 w-full rounded-xl font-display text-4xl font-black uppercase tracking-wide shadow-[0_3px_0_0_rgb(0_0_0/0.4)] disabled:opacity-50 ${step.style}`}
          >
            {sending ? "…" : step.label}
          </button>
        ) : (
          <p className="flex min-h-16 items-center justify-center rounded-xl border-2 border-dashed border-ready text-xl font-bold text-ready-light">
            Waiting for pickup
          </p>
        )}
      </footer>
    </article>
  );
}

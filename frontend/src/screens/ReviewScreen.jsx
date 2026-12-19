import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { createOrder } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import { PrimaryButton, StepButton, alertClass, cardClass, primaryClass, secondaryClass } from "../components/ui.jsx";
import { lineProblem, useMenu, withCurrentPrices } from "../menuStore.js";
import { useOrder } from "../OrderContext.jsx";
import { formatPrice, lineTotalCents, orderTotalCents } from "../utils.js";
import { groupBySeat, seatLabel } from "../seats.js";

export default function ReviewScreen() {
  const { serverName, draft, changeQuantity, removeLine, clearDraft, queueOrder, outbox } = useOrder();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null); // { id, table, queued } once the order is sent or saved
  const sendingRef = useRef(false); // blocks a fast double-tap before the button re-renders as disabled
  const { data: menu } = useMenu(); // live: updates when the kitchen marks an item sold out

  if (sent) {
    // A saved order flips to "sent" here as soon as the outbox delivers it.
    const stillWaiting = sent.queued && outbox.some((entry) => entry.order.id === sent.id);
    return (
      <Layout title={stillWaiting ? "Order saved" : "Order sent"}>
        {stillWaiting ? (
          <div className="mb-6 animate-rise rounded-3xl bg-cooking p-8 text-center text-ink">
            <p className="text-6xl" aria-hidden>
              ⏳
            </p>
            <p className="mt-2 text-2xl font-bold">
              <span className="font-display text-4xl font-black uppercase">{sent.table}</span> saved on this phone
            </p>
            <p className="mt-1 text-lg">No connection right now. It will be sent automatically when you're back online.</p>
          </div>
        ) : (
          <div className="mb-6 animate-rise rounded-3xl bg-ready p-8 text-center text-ink">
            <p className="text-6xl" aria-hidden>
              ✓
            </p>
            <p className="mt-2 text-2xl font-bold">
              <span className="font-display text-4xl font-black uppercase">{sent.table}</span> sent to the kitchen
            </p>
          </div>
        )}
        <div className="grid gap-3">
          <Link to="/server/tables" className={primaryClass}>
            Start next order
          </Link>
          <Link to="/server/my-orders" className={secondaryClass}>
            My orders
          </Link>
        </div>
      </Layout>
    );
  }

  if (!draft) return <Navigate to="/server/tables" replace />;

  // Today's prices (the manager may have changed one since a line was added).
  const lines = withCurrentPrices(draft.lines, menu);
  const total = orderTotalCents(lines);
  // Lines that can't be sent any more: 86'd by the kitchen, or archived by the manager.
  const problems = new Map(lines.map((line) => [line.key, lineProblem(line, menu)]));
  const problemCount = [...problems.values()].filter(Boolean).length;

  async function send() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    const placedAt = Date.now(); // when Send was tapped; kept if the order has to wait offline
    // draft.id was created when the order started, so a retry after a failure
    // sends the same id and the back end won't make a duplicate.
    const order = {
      id: draft.id,
      table_id: draft.table.id,
      server_name: serverName,
      items: lines.map((line) => ({
        menu_item_id: line.menuItemId,
        quantity: line.quantity,
        special_instructions: line.notes || null,
        modifier_option_ids: line.modifiers.map((m) => m.id),
        seat: line.seat ?? null,
      })),
    };
    try {
      await createOrder(order);
      setSent({ id: order.id, table: draft.table.label, queued: false });
      clearDraft();
    } catch (e) {
      if (e.retryable) {
        // No connection (or the server had a problem): keep it in the outbox,
        // which sends it automatically once the connection is back.
        queueOrder(order, draft.table.label, placedAt);
        setSent({ id: order.id, table: draft.table.label, queued: true });
        clearDraft();
      } else {
        setError(e.message); // the server said no (e.g. an item is unavailable): let the server fix it
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function discard() {
    if (window.confirm(`Discard the ${draft.table.label} order?`)) {
      clearDraft();
      navigate("/server/tables");
    }
  }

  const footer = (
    <>
      {problemCount > 0 ? (
        <p role="alert" className={`mb-2 ${alertClass}`}>
          Remove the flagged item{problemCount === 1 ? "" : "s"} to send this order.
        </p>
      ) : (
        error && (
          <p role="alert" className={`mb-2 ${alertClass}`}>
            Not sent: {error}
          </p>
        )
      )}
      <PrimaryButton onClick={send} disabled={sending || lines.length === 0 || problemCount > 0}>
        {sending ? "Sending…" : error ? `Try again · ${formatPrice(total)}` : `Send to kitchen · ${formatPrice(total)}`}
      </PrimaryButton>
    </>
  );

  return (
    <Layout
      title="Review order"
      subtitle={`${draft.table.label} · ${serverName}`}
      back="/server/menu"
      action={<HeaderLink to="/server/menu">+ Add</HeaderLink>}
      footer={footer}
    >
      {lines.length === 0 ? (
        <div className={`p-6 text-center ${cardClass}`}>
          <p className="mb-4 text-lg text-ink-soft">No items yet.</p>
          <Link to="/server/menu" className={primaryClass}>
            Add items
          </Link>
        </div>
      ) : (
        <div className="grid gap-5">
          {groupBySeat(lines, (line) => line.seat).map((group) => (
            <section key={group.seat ?? "shared"}>
              {group.seat !== undefined && (
                <h2 className="mb-2 flex items-baseline gap-2 px-1">
                  <span className="font-display text-2xl font-black uppercase">{seatLabel(group.seat)}</span>
                  <span className="text-sm font-bold text-ink-soft">
                    {formatPrice(orderTotalCents(group.items))}
                  </span>
                </h2>
              )}
              <ul className="grid gap-3">
                {group.items.map((line) => (
                  <li
                    key={line.key}
                    className={`p-4 ${
                      problems.get(line.key)
                        ? "rounded-2xl border border-soldout bg-soldout-soft ring-2 ring-soldout"
                        : cardClass
                    }`}
                  >
                    {problems.get(line.key) && (
                      <p className="mb-2 inline-block rounded-full bg-soldout px-3 py-0.5 text-sm font-bold uppercase tracking-wide text-white">
                        {problems.get(line.key)}: remove this item
                      </p>
                    )}
                    <div className="flex justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-lg font-bold">{line.name}</p>
                        {line.modifiers.length > 0 && (
                          <p className="font-bold text-accent-strong">{line.modifiers.map((m) => m.name).join(", ")}</p>
                        )}
                        {line.notes && (
                          <p className="mt-1 inline-block rounded-lg bg-note px-2 py-0.5 font-bold text-ink">“{line.notes}”</p>
                        )}
                      </div>
                      <p className="text-lg font-bold tabular-nums">{formatPrice(lineTotalCents(line))}</p>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <StepButton
                        label="Less"
                        onClick={() => changeQuantity(line.key, -1)}
                        disabled={sending || line.quantity <= 1}
                      >
                        −
                      </StepButton>
                      <span className="w-10 text-center font-display text-4xl font-black tabular-nums">{line.quantity}</span>
                      <StepButton
                        label="More"
                        onClick={() => changeQuantity(line.key, 1)}
                        disabled={sending || line.quantity >= 99}
                      >
                        +
                      </StepButton>
                      <button
                        onClick={() => removeLine(line.key)}
                        disabled={sending}
                        className="ml-auto min-h-12 rounded-xl px-4 font-bold text-soldout active:bg-soldout-soft disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {lines.length > 0 && (
        <>
          <div className="mt-5 flex items-baseline justify-between border-t-2 border-dashed border-line px-1 pt-4 text-2xl font-bold">
            <span>Total</span>
            <span className="font-display text-4xl font-black tabular-nums">{formatPrice(total)}</span>
          </div>
          <button
            onClick={discard}
            disabled={sending}
            className="mt-6 min-h-12 w-full rounded-xl font-bold text-ink-soft underline decoration-2 underline-offset-4 active:bg-line"
          >
            Discard order
          </button>
        </>
      )}
    </Layout>
  );
}

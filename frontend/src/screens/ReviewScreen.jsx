import { useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { createOrder } from "../api.js";
import Layout, { HeaderLink } from "../components/Layout.jsx";
import { PrimaryButton, StepButton, primaryClass, secondaryClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { formatPrice, lineTotalCents, orderTotalCents } from "../utils.js";

export default function ReviewScreen() {
  const { serverName, draft, changeQuantity, removeLine, clearDraft } = useOrder();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sentTable, setSentTable] = useState(null);
  const sendingRef = useRef(false); // blocks a fast double-tap before the button re-renders as disabled

  if (sentTable) {
    return (
      <Layout title="Order sent">
        <div className="mb-6 rounded-2xl bg-emerald-600 p-8 text-center text-white shadow">
          <p className="text-6xl" aria-hidden>
            ✓
          </p>
          <p className="mt-2 text-2xl font-bold">{sentTable} sent to the kitchen</p>
        </div>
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

  const lines = draft.lines;
  const total = orderTotalCents(lines);

  async function send() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      // draft.id was created when the order started, so a retry after a failure
      // sends the same id and the back end won't make a duplicate.
      await createOrder({
        id: draft.id,
        table_id: draft.table.id,
        server_name: serverName,
        items: lines.map((line) => ({
          menu_item_id: line.menuItemId,
          quantity: line.quantity,
          special_instructions: line.notes || null,
          modifier_option_ids: line.modifiers.map((m) => m.id),
        })),
      });
      setSentTable(draft.table.label);
      clearDraft();
    } catch (e) {
      setError(e.message);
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
      {error && (
        <p role="alert" className="mb-2 rounded-lg bg-red-50 p-3 font-semibold text-red-800">
          Not sent: {error}
        </p>
      )}
      <PrimaryButton onClick={send} disabled={sending || lines.length === 0}>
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
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <p className="mb-4 text-lg text-slate-600">No items yet.</p>
          <Link to="/server/menu" className={primaryClass}>
            Add items
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3">
          {lines.map((line) => (
            <li key={line.key} className="rounded-xl bg-white p-4 shadow-sm">
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{line.name}</p>
                  {line.modifiers.length > 0 && (
                    <p className="text-slate-600">{line.modifiers.map((m) => m.name).join(", ")}</p>
                  )}
                  {line.notes && <p className="italic text-amber-800">“{line.notes}”</p>}
                </div>
                <p className="text-lg font-semibold tabular-nums">{formatPrice(lineTotalCents(line))}</p>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <StepButton
                  label="Less"
                  onClick={() => changeQuantity(line.key, -1)}
                  disabled={sending || line.quantity <= 1}
                >
                  −
                </StepButton>
                <span className="w-8 text-center text-2xl font-bold tabular-nums">{line.quantity}</span>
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
                  className="ml-auto min-h-12 rounded-lg px-4 font-semibold text-red-700 active:bg-red-50 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {lines.length > 0 && (
        <>
          <div className="mt-4 flex justify-between px-1 text-2xl font-bold">
            <span>Total</span>
            <span className="tabular-nums">{formatPrice(total)}</span>
          </div>
          <button
            onClick={discard}
            disabled={sending}
            className="mt-6 min-h-12 w-full rounded-lg font-semibold text-slate-500 active:bg-slate-200"
          >
            Discard order
          </button>
        </>
      )}
    </Layout>
  );
}

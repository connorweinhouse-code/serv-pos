import { useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import Layout from "../components/Layout.jsx";
import { ErrorMessage, Loading, PrimaryButton, StepButton, cardClass } from "../components/ui.jsx";
import { useOrder } from "../OrderContext.jsx";
import { useMenu } from "../menuStore.js";
import { useTables } from "../listStore.js";
import { formatPrice } from "../utils.js";
import { seatLabel } from "../seats.js";

export default function ItemScreen() {
  const { itemId } = useParams();
  const { draft, addLine } = useOrder();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: menu, loading, error, retry } = useMenu();
  const { data: tables } = useTables();

  const [quantity, setQuantity] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [notes, setNotes] = useState("");
  // Start on the seat used for the previous item (servers usually go seat by seat).
  const [seat, setSeat] = useState(() => (draft && "lastSeat" in draft ? draft.lastSeat : 1));

  if (!draft) return <Navigate to="/server/tables" replace />;

  // Go back to the menu tab we came from; if this page was opened directly, go to the menu.
  function goBack() {
    if (location.key !== "default") navigate(-1);
    else navigate("/server/menu", { replace: true });
  }

  const item = menu?.flatMap((group) => group.items).find((i) => String(i.id) === itemId);

  if (!item) {
    return (
      <Layout title="Item" back={goBack}>
        {loading && <Loading />}
        {error && <ErrorMessage error={error} onRetry={retry} />}
        {menu && <ErrorMessage error={new Error("This item isn't on the menu.")} />}
      </Layout>
    );
  }

  function toggle(id) {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  const chosen = item.modifiers.filter((m) => selectedIds.includes(m.id));
  const unitCents = item.price_cents + chosen.reduce((sum, m) => sum + m.price_cents, 0);

  function add() {
    addLine({
      menuItemId: item.id,
      name: item.name,
      priceCents: item.price_cents,
      quantity,
      modifiers: chosen.map((m) => ({ id: m.id, name: m.name, priceCents: m.price_cents })),
      notes: notes.trim(),
      seat,
    });
    goBack();
  }

  const footer = (
    <PrimaryButton onClick={add} disabled={!item.available}>
      {item.available ? `Add ${quantity} to order · ${formatPrice(unitCents * quantity)}` : "Sold out"}
    </PrimaryButton>
  );

  // Seats come from the table (live, in case the manager just changed them); an
  // order started before seats existed falls back to 4.
  const seatCount = tables?.find((t) => t.id === draft.table.id)?.seats ?? draft.table.seats ?? 4;
  const seatChoices = [...Array.from({ length: seatCount }, (_, i) => i + 1), null];

  return (
    <Layout title={item.name} subtitle={formatPrice(item.price_cents)} back={goBack} footer={footer}>
      {item.description && <p className="mb-4 text-lg text-ink-soft">{item.description}</p>}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-widest text-ink-soft">Seat</h2>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Seat">
          {seatChoices.map((s) => (
            <button
              key={s ?? "shared"}
              role="radio"
              aria-checked={seat === s}
              aria-label={seatLabel(s)}
              onClick={() => setSeat(s)}
              className={`min-h-14 rounded-2xl font-black ${s == null ? "px-5 text-lg" : "w-14 font-display text-3xl"} ${
                seat === s ? "bg-ink text-paper" : "border border-line bg-card text-ink active:bg-paper"
              }`}
            >
              {s ?? "Shared"}
            </button>
          ))}
        </div>
      </section>

      <section className={`mb-6 flex items-center justify-center gap-6 py-4 ${cardClass}`}>
        <StepButton label="Less" onClick={() => setQuantity((q) => q - 1)} disabled={quantity <= 1}>
          −
        </StepButton>
        <span className="w-14 text-center font-display text-5xl font-black tabular-nums">{quantity}</span>
        <StepButton label="More" onClick={() => setQuantity((q) => q + 1)} disabled={quantity >= 99}>
          +
        </StepButton>
      </section>

      {item.modifiers.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-widest text-ink-soft">Options</h2>
          <div className="grid gap-2">
            {item.modifiers.map((m) => (
              <label
                key={m.id}
                className="flex min-h-14 items-center gap-4 rounded-2xl border border-line bg-card px-4 has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:ring-2 has-[:checked]:ring-accent"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(m.id)}
                  onChange={() => toggle(m.id)}
                  className="size-6 accent-accent-strong"
                />
                <span className="flex-1 text-lg">{m.name}</span>
                {m.price_cents > 0 && (
                  <span className="font-bold tabular-nums text-ink-soft">+{formatPrice(m.price_cents)}</span>
                )}
              </label>
            ))}
          </div>
        </section>
      )}

      <section>
        <label htmlFor="notes" className="mb-2 block text-sm font-bold uppercase tracking-widest text-ink-soft">
          Special instructions
        </label>
        <textarea
          id="notes"
          rows={2}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. nut allergy, sauce on the side"
          className="w-full rounded-2xl border border-line bg-card p-3 text-lg placeholder:text-ink-soft/70 focus:border-accent"
        />
      </section>
    </Layout>
  );
}

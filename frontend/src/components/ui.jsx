// Small building blocks reused by several screens. Colors and fonts come from
// the design tokens in index.css (ink, paper, card, line, accent, status colors).

export const primaryClass =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent-strong px-5 text-lg font-bold text-white shadow-[0_2px_0_0_rgb(0_0_0/0.18)] active:bg-accent disabled:bg-line disabled:text-ink-soft disabled:shadow-none";

export const secondaryClass =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-card px-5 text-lg font-bold text-ink active:bg-paper";

// A card on the paper background: soft border, barely-there shadow.
export const cardClass = "rounded-2xl border border-line bg-card shadow-[0_1px_0_0_rgb(27_23_20/0.04)]";

// Inline error / warning box (e.g. "Not sent: ...", "Remove the sold-out item").
export const alertClass = "rounded-xl border border-soldout/30 bg-soldout-soft p-3 font-bold text-soldout";

// Pill used for menu categories and history filters.
export function chipClass(selected) {
  return `min-h-12 shrink-0 rounded-full px-5 text-base font-bold ${
    selected ? "bg-ink text-paper" : "border border-line bg-card text-ink-soft active:bg-paper"
  }`;
}

export function PrimaryButton({ children, ...props }) {
  return (
    <button className={primaryClass} {...props}>
      {children}
    </button>
  );
}

export function Loading() {
  return <p className="py-12 text-center text-lg text-ink-soft">Loading…</p>;
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-2xl border border-soldout/30 bg-soldout-soft p-4 text-soldout">
      <p className="font-bold">{error.message ?? String(error)}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 min-h-12 rounded-xl bg-soldout px-5 font-bold text-white">
          Try again
        </button>
      )}
    </div>
  );
}

// Round − / + button used for quantities.
export function StepButton({ label, children, ...props }) {
  return (
    <button
      aria-label={label}
      className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-ink text-2xl font-bold text-ink active:bg-ink active:text-paper disabled:border-line disabled:text-line"
      {...props}
    >
      {children}
    </button>
  );
}

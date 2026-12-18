// Small building blocks reused by several screens.

export const primaryClass =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-lg font-bold text-white shadow-sm active:bg-emerald-700 disabled:bg-slate-400";

export const secondaryClass =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-lg font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 active:bg-slate-50";

export function PrimaryButton({ children, ...props }) {
  return (
    <button className={primaryClass} {...props}>
      {children}
    </button>
  );
}

export function Loading() {
  return <p className="py-12 text-center text-lg text-slate-500">Loading…</p>;
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
      <p className="font-semibold">{error.message ?? String(error)}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 min-h-12 rounded-lg bg-red-700 px-5 font-semibold text-white">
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
      className="flex size-12 shrink-0 items-center justify-center rounded-full bg-slate-200 text-2xl font-bold active:bg-slate-300 disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}

// The kitchen's slide-in side panel (Recently completed, Menu availability):
// dims the board behind it, closes when you tap outside or press Close.
export default function Drawer({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md animate-rise flex-col border-l border-ink-3 bg-ink-2 text-paper shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        aria-label={title}
      >
        <header className="flex items-center justify-between gap-3 border-b border-ink-3 p-4">
          <h2 className="font-display text-4xl font-black uppercase leading-none tracking-wide">{title}</h2>
          <button onClick={onClose} className="min-h-14 rounded-xl bg-ink-3 px-5 text-lg font-bold">
            Close
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
}

// Error line inside a drawer.
export function DrawerError({ children }) {
  return (
    <p role="alert" className="mb-3 rounded-lg bg-soldout/30 p-3 font-bold text-soldout-light">
      {children}
    </p>
  );
}

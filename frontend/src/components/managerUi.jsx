import { useState } from "react";

// Small pieces shared by the manager's pages (staff and tables, menu).

export const inputClass =
  "min-h-12 min-w-0 rounded-xl border border-line bg-card px-3 text-lg focus:border-accent disabled:opacity-60";
export const smallButton = "min-h-12 shrink-0 rounded-xl px-4 font-bold disabled:opacity-40";
export const saveButton = `${smallButton} bg-accent-strong text-white active:bg-accent`;
export const plainButton = `${smallButton} border border-line bg-card text-ink active:bg-paper`;
export const removeButton = `${smallButton} text-soldout active:bg-soldout-soft`;
export const sectionTitle = "mb-3 font-display text-3xl font-black uppercase";

// Runs one change at a time (for one row or form) and keeps its error message.
// run() returns true if the change worked.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function RowError({ message }) {
  return message ? (
    <p role="alert" className="mt-2 font-bold text-soldout">
      {message}
    </p>
  ) : null;
}

// "12.5" or "12.50" -> 1250 cents; anything else (empty, negative, letters) -> null.
export function parsePrice(text) {
  const match = String(text).trim().replace(/^\$/, "").match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}

export function priceText(cents) {
  return (cents / 100).toFixed(2);
}

export const PRICE_HINT = "Enter a price like 4.50 (0 or more)";

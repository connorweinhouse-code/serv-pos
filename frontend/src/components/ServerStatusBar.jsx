import { useOutletContext } from "react-router";
import { useOrder } from "../OrderContext.jsx";
import ConnectionBanner from "./ConnectionBanner.jsx";

// Shown under the header on every server screen: the connection banner, plus a
// line for orders still waiting in the outbox. Shows nothing on screens outside
// ServerShell (like "Who's working?"), which have no live connection.
export default function ServerStatusBar() {
  const live = useOutletContext();
  const { outbox, flushOutbox, discardQueued } = useOrder();
  if (!live?.status) return null;

  const waiting = outbox.filter((entry) => !entry.error);
  const rejected = outbox.filter((entry) => entry.error);

  return (
    <>
      <ConnectionBanner status={live.status} />
      {waiting.length > 0 && (
        <div role="status" className="bg-amber-100 text-amber-950">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-3 py-1">
            <span className="font-bold">
              {waiting.length} order{waiting.length === 1 ? "" : "s"} waiting to send
            </span>
            <button
              onClick={flushOutbox}
              className="min-h-11 rounded-lg px-3 font-semibold text-amber-900 underline underline-offset-2"
            >
              Retry now
            </button>
          </div>
        </div>
      )}
      {rejected.map((entry) => (
        <div key={entry.order.id} role="alert" className="bg-red-100 text-red-900">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-3 py-1">
            <span className="font-semibold">
              {entry.tableLabel} order not accepted: {entry.error}
            </span>
            <button
              onClick={() => discardQueued(entry.order.id)}
              className="min-h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-2"
            >
              Discard
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

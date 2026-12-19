// Strip showing the live connection: a quiet "Live" when all is well,
// yellow while reconnecting, red when the device has no network at all.
// `status` comes from useLiveOrders: "live", "reconnecting" or "offline".
export default function ConnectionBanner({ status }) {
  if (status === "live") {
    return (
      <p className="flex items-center justify-center gap-1.5 bg-ink-2 py-0.5 text-xs font-bold tracking-wide text-ready-light uppercase">
        <span className="size-2 rounded-full bg-ready-light" aria-hidden /> Live
      </p>
    );
  }
  if (status === "offline") {
    return (
      <p role="status" className="bg-soldout px-3 py-2 text-center text-base font-bold text-white">
        Offline: no network. Everything will catch up when you're back online.
      </p>
    );
  }
  return (
    <p role="status" className="flex items-center justify-center gap-2 bg-cooking px-3 py-2 text-base font-bold text-ink">
      <span className="size-2.5 animate-pulse rounded-full bg-ink" aria-hidden />
      Reconnecting…
    </p>
  );
}

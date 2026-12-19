// How each order status looks. Same status colors everywhere (tokens in index.css):
// new = blue, in progress = saffron, ready = basil green, served = neutral, cancelled = wine.

// Server app (light paper background).
export const STATUS = {
  new: { label: "New", badge: "bg-new-soft text-new-strong", card: "border-line bg-card" },
  in_progress: { label: "In progress", badge: "bg-cooking-soft text-cooking-strong", card: "border-line bg-card" },
  ready: {
    label: "Ready to serve",
    badge: "bg-ready text-ink",
    card: "border-ready bg-ready-soft ring-2 ring-ready",
  },
  served: { label: "Served", badge: "bg-line text-ink-soft", card: "border-line bg-card" },
  cancelled: { label: "Cancelled", badge: "bg-soldout-soft text-soldout", card: "border-line bg-card opacity-70" },
};

// Kitchen display (dark ink background): a status chip, plus a thick colored
// stripe down the ticket's left edge so status reads from across the room.
export const KITCHEN_STATUS = {
  new: { label: "New", chip: "bg-new/20 text-new", stripe: "border-l-new" },
  in_progress: { label: "Cooking", chip: "bg-cooking/20 text-cooking", stripe: "border-l-cooking" },
  ready: { label: "Ready", chip: "bg-ready text-ink", stripe: "border-l-ready" },
};

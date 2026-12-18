// How each order status looks in the server app (light theme).
export const STATUS = {
  new: { label: "New", badge: "bg-sky-100 text-sky-800", card: "bg-white" },
  in_progress: { label: "In progress", badge: "bg-amber-100 text-amber-900", card: "bg-white" },
  ready: { label: "Ready to serve", badge: "bg-emerald-600 text-white", card: "bg-emerald-50 ring-2 ring-emerald-500" },
  served: { label: "Served", badge: "bg-slate-200 text-slate-700", card: "bg-white" },
  cancelled: { label: "Cancelled", badge: "bg-red-100 text-red-800", card: "bg-white opacity-70" },
};

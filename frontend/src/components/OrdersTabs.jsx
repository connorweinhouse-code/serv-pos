import { NavLink } from "react-router";

// The "Active | History" switch at the top of the My orders screens.
export default function OrdersTabs() {
  const tab = ({ isActive }) =>
    `flex min-h-12 flex-1 items-center justify-center rounded-xl text-lg font-bold ${
      isActive ? "bg-ink text-paper" : "text-ink-soft active:bg-paper"
    }`;
  return (
    <nav className="mb-4 flex gap-1 rounded-2xl border border-line bg-card p-1">
      <NavLink to="/server/my-orders" replace className={tab}>
        Active
      </NavLink>
      <NavLink to="/server/history" replace className={tab}>
        History
      </NavLink>
    </nav>
  );
}

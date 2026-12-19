import { NavLink } from "react-router";

// The "Active | History" switch at the top of the My orders screens.
export default function OrdersTabs() {
  const tab = ({ isActive }) =>
    `flex min-h-12 flex-1 items-center justify-center rounded-lg text-lg font-semibold ${
      isActive ? "bg-slate-900 text-white shadow" : "text-slate-600 active:bg-slate-200"
    }`;
  return (
    <nav className="mb-4 flex gap-1 rounded-xl bg-white p-1 shadow-sm">
      <NavLink to="/server/my-orders" replace className={tab}>
        Active
      </NavLink>
      <NavLink to="/server/history" replace className={tab}>
        History
      </NavLink>
    </nav>
  );
}

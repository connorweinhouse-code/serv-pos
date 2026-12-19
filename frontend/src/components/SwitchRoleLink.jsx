import { useNavigate } from "react-router";
import { clearRole } from "../role.js";

// Small "Switch role" link shown on the server and kitchen views: it forgets this
// device's role and goes back to the home screen. `className` sets its color.
export default function SwitchRoleLink({ className = "text-ink-soft" }) {
  const navigate = useNavigate();

  function switchRole() {
    clearRole();
    navigate("/", { replace: true });
  }

  return (
    <button
      onClick={switchRole}
      className={`min-h-11 px-2 text-sm font-bold underline decoration-2 underline-offset-4 ${className}`}
    >
      Switch role
    </button>
  );
}

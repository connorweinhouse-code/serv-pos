import { Navigate, Route, Routes } from "react-router";
import { useOrder } from "./OrderContext.jsx";
import ServerScreen from "./screens/ServerScreen.jsx";
import TablesScreen from "./screens/TablesScreen.jsx";
import MenuScreen from "./screens/MenuScreen.jsx";
import ItemScreen from "./screens/ItemScreen.jsx";
import ReviewScreen from "./screens/ReviewScreen.jsx";
import MyOrdersScreen from "./screens/MyOrdersScreen.jsx";

// Every screen except "pick your name" needs to know who the server is.
function RequireServer({ children }) {
  const { serverName } = useOrder();
  return serverName ? children : <Navigate to="/server" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/server" element={<ServerScreen />} />
      <Route path="/tables" element={<RequireServer><TablesScreen /></RequireServer>} />
      <Route path="/menu" element={<RequireServer><MenuScreen /></RequireServer>} />
      <Route path="/menu/item/:itemId" element={<RequireServer><ItemScreen /></RequireServer>} />
      <Route path="/order" element={<RequireServer><ReviewScreen /></RequireServer>} />
      <Route path="/my-orders" element={<RequireServer><MyOrdersScreen /></RequireServer>} />
      <Route path="*" element={<Navigate to="/tables" replace />} />
    </Routes>
  );
}

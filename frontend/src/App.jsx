import { Navigate, Route, Routes } from "react-router";
import ServerShell from "./components/ServerShell.jsx";
import { useOrder } from "./OrderContext.jsx";
import ServerScreen from "./screens/ServerScreen.jsx";
import TablesScreen from "./screens/TablesScreen.jsx";
import MenuScreen from "./screens/MenuScreen.jsx";
import ItemScreen from "./screens/ItemScreen.jsx";
import ReviewScreen from "./screens/ReviewScreen.jsx";
import MyOrdersScreen from "./screens/MyOrdersScreen.jsx";
import HistoryScreen from "./screens/HistoryScreen.jsx";
import KitchenScreen from "./screens/KitchenScreen.jsx";

// Every server screen except "pick your name" needs to know who the server is.
function RequireServer({ children }) {
  const { serverName } = useOrder();
  return serverName ? children : <Navigate to="/server" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/kitchen" element={<KitchenScreen />} />
      <Route path="/server" element={<ServerScreen />} />

      {/* The server app: these screens share one live connection (ServerShell). */}
      <Route element={<RequireServer><ServerShell /></RequireServer>}>
        <Route path="/tables" element={<TablesScreen />} />
        <Route path="/menu" element={<MenuScreen />} />
        <Route path="/menu/item/:itemId" element={<ItemScreen />} />
        <Route path="/order" element={<ReviewScreen />} />
        <Route path="/my-orders" element={<MyOrdersScreen />} />
        <Route path="/history" element={<HistoryScreen />} />
      </Route>

      <Route path="*" element={<Navigate to="/tables" replace />} />
    </Routes>
  );
}

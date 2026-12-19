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
import HomeScreen from "./screens/HomeScreen.jsx";
import ManagerScreen from "./screens/ManagerScreen.jsx";

// Every server screen except "pick your name" needs to know who the server is.
function RequireServer({ children }) {
  const { serverName } = useOrder();
  return serverName ? children : <Navigate to="/server/name" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeScreen />} />
      <Route path="/kitchen" element={<KitchenScreen />} />
      <Route path="/manager" element={<ManagerScreen />} />

      {/* The server app lives under /server. */}
      <Route path="/server">
        <Route path="name" element={<ServerScreen />} />
        {/* These screens share one live connection (ServerShell). */}
        <Route element={<RequireServer><ServerShell /></RequireServer>}>
          <Route index element={<Navigate to="tables" replace />} />
          <Route path="tables" element={<TablesScreen />} />
          <Route path="menu" element={<MenuScreen />} />
          <Route path="menu/item/:itemId" element={<ItemScreen />} />
          <Route path="order" element={<ReviewScreen />} />
          <Route path="my-orders" element={<MyOrdersScreen />} />
          <Route path="history" element={<HistoryScreen />} />
        </Route>
        <Route path="*" element={<Navigate to="/server/tables" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

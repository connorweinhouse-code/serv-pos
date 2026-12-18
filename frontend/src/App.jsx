import { useEffect, useState } from "react";

export default function App() {
  const [health, setHealth] = useState("checking...");

  useEffect(() => {
    fetch("/api/health")
      .then((response) => response.json())
      .then((data) => setHealth(data.status))
      .catch(() => setHealth("error: could not reach the back end"));
  }, []);

  return (
    <main style={{ fontFamily: "sans-serif", padding: "2rem" }}>
      <h1>serv-pos</h1>
      <p>Back end health: {health}</p>
    </main>
  );
}

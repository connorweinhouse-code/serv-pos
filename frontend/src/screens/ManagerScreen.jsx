import { useState } from "react";
import {
  addServer,
  addTable,
  getServers,
  getTables,
  removeServer,
  removeTable,
  renameServer,
  updateTable,
} from "../api.js";
import ConnectionBanner from "../components/ConnectionBanner.jsx";
import Layout from "../components/Layout.jsx";
import SwitchRoleLink from "../components/SwitchRoleLink.jsx";
import { ErrorMessage, Loading, StepButton, cardClass } from "../components/ui.jsx";
import { setServers, setTables, useServers, useTables } from "../listStore.js";
import { useLiveOrders } from "../useLiveOrders.js";

// The manager's view at /manager: edit the server names (which the server app's
// "Who's working?" screen offers) and the tables with their seat counts.
// Every change is broadcast, so open phones and screens update right away.
// No login: this is a demo.

const inputClass =
  "min-h-12 min-w-0 rounded-xl border border-line bg-card px-3 text-lg focus:border-accent disabled:opacity-60";
const smallButton = "min-h-12 shrink-0 rounded-xl px-4 font-bold disabled:opacity-40";
const saveButton = `${smallButton} bg-accent-strong text-white active:bg-accent`;
const removeButton = `${smallButton} text-soldout active:bg-soldout-soft`;
const sectionTitle = "mb-3 font-display text-3xl font-black uppercase";

// Download the list again after a change, so this screen is right even if the
// live connection is down (normally the broadcast has already updated it).
async function reloadTables() {
  setTables(await getTables({ fresh: true }));
}
async function reloadServers() {
  setServers(await getServers({ fresh: true }));
}

// Runs one change at a time per row and keeps its error message.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function RowError({ message }) {
  return message ? (
    <p role="alert" className="mt-2 font-bold text-soldout">
      {message}
    </p>
  ) : null;
}

function SeatStepper({ seats, onChange, disabled }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-bold text-ink-soft">Seats</span>
      <StepButton label="Fewer seats" onClick={() => onChange(seats - 1)} disabled={disabled || seats <= 1}>
        −
      </StepButton>
      <span className="w-9 text-center font-display text-3xl font-black tabular-nums">{seats}</span>
      <StepButton label="More seats" onClick={() => onChange(seats + 1)} disabled={disabled || seats >= 30}>
        +
      </StepButton>
    </div>
  );
}

function ServerRow({ server }) {
  const [name, setName] = useState(server.name);
  const { busy, error, run } = useAction();
  const changed = name.trim() !== server.name;

  async function save() {
    await run(async () => {
      await renameServer(server.id, name.trim());
      await reloadServers();
    });
  }

  async function remove() {
    if (!window.confirm(`Remove ${server.name} from the server list?`)) return;
    await run(async () => {
      await removeServer(server.id);
      await reloadServers();
    });
  }

  return (
    <li className={`p-3 ${cardClass}`}>
      <div className="flex gap-2">
        <input
          aria-label="Server name"
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 ${inputClass}`}
        />
        {changed ? (
          <button onClick={save} disabled={busy || !name.trim()} className={saveButton}>
            Save
          </button>
        ) : (
          <button onClick={remove} disabled={busy} className={removeButton}>
            Remove
          </button>
        )}
      </div>
      <RowError message={error} />
    </li>
  );
}

function TableRow({ table, activeCount }) {
  const [label, setLabel] = useState(table.label);
  const [seats, setSeats] = useState(table.seats);
  const { busy, error, run } = useAction();
  const changed = label.trim() !== table.label || seats !== table.seats;

  async function save() {
    await run(async () => {
      await updateTable(table.id, { label: label.trim(), seats });
      await reloadTables();
    });
  }

  async function remove() {
    if (!window.confirm(`Remove table ${table.label}?`)) return;
    await run(async () => {
      await removeTable(table.id); // the server refuses if the table has active orders
      await reloadTables();
    });
  }

  return (
    <li className={`p-3 ${cardClass}`}>
      <div className="flex gap-2">
        <input
          aria-label="Table name"
          value={label}
          maxLength={10}
          onChange={(e) => setLabel(e.target.value)}
          disabled={busy}
          className={`w-28 font-display text-2xl font-black uppercase ${inputClass}`}
        />
        <div className="flex-1" />
        <button onClick={remove} disabled={busy || activeCount > 0} className={removeButton}>
          Remove
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <SeatStepper seats={seats} onChange={setSeats} disabled={busy} />
        {changed && (
          <button onClick={save} disabled={busy || !label.trim()} className={saveButton}>
            Save
          </button>
        )}
      </div>
      {activeCount > 0 && (
        <p className="mt-2 text-sm font-bold text-cooking-strong">
          Can't remove: {activeCount} active order{activeCount === 1 ? "" : "s"}. Serve or cancel{" "}
          {activeCount === 1 ? "it" : "them"} first.
        </p>
      )}
      <RowError message={error} />
    </li>
  );
}

function AddServerForm() {
  const [name, setName] = useState("");
  const { busy, error, run } = useAction();

  async function submit(e) {
    e.preventDefault();
    const ok = await run(async () => {
      await addServer(name.trim());
      await reloadServers();
    });
    if (ok) setName("");
  }

  return (
    <form onSubmit={submit} className="mt-3">
      <div className="flex gap-2">
        <input
          aria-label="New server name"
          placeholder="New server name"
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          className={`flex-1 ${inputClass}`}
        />
        <button type="submit" disabled={busy || !name.trim()} className={saveButton}>
          Add
        </button>
      </div>
      <RowError message={error} />
    </form>
  );
}

function AddTableForm() {
  const [label, setLabel] = useState("");
  const [seats, setSeats] = useState(4);
  const { busy, error, run } = useAction();

  async function submit(e) {
    e.preventDefault();
    const ok = await run(async () => {
      await addTable(label.trim(), seats);
      await reloadTables();
    });
    if (ok) {
      setLabel("");
      setSeats(4);
    }
  }

  return (
    <form onSubmit={submit} className={`mt-3 border-dashed p-3 ${cardClass}`}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="New table name"
          placeholder="e.g. T13"
          value={label}
          maxLength={10}
          onChange={(e) => setLabel(e.target.value)}
          disabled={busy}
          className={`w-28 ${inputClass}`}
        />
        <SeatStepper seats={seats} onChange={setSeats} disabled={busy} />
        <button type="submit" disabled={busy || !label.trim()} className={`ml-auto ${saveButton}`}>
          Add table
        </button>
      </div>
      <RowError message={error} />
    </form>
  );
}

export default function ManagerScreen() {
  const servers = useServers();
  const tables = useTables();
  // The live connection delivers other devices' changes, and the active orders
  // tell us which tables can't be removed right now.
  const { orders, status } = useLiveOrders();

  const activeByTable = new Map();
  for (const order of orders ?? []) activeByTable.set(order.table_id, (activeByTable.get(order.table_id) ?? 0) + 1);

  return (
    <Layout
      title="Manager"
      action={<SwitchRoleLink className="text-muted" />}
      banner={<ConnectionBanner status={status} />}
    >
      <section>
        <h2 className={sectionTitle}>Servers</h2>
        {servers.loading && <Loading />}
        {servers.error && <ErrorMessage error={servers.error} onRetry={servers.retry} />}
        <ul className="grid gap-2">
          {servers.data?.map((server) => (
            // The key includes the name, so a rename from another device resets this row.
            <ServerRow key={`${server.id}:${server.name}`} server={server} />
          ))}
        </ul>
        <AddServerForm />
      </section>

      <section className="mt-10">
        <h2 className={sectionTitle}>Tables</h2>
        {tables.loading && <Loading />}
        {tables.error && <ErrorMessage error={tables.error} onRetry={tables.retry} />}
        <ul className="grid gap-2">
          {tables.data?.map((table) => (
            <TableRow
              key={`${table.id}:${table.label}:${table.seats}`}
              table={table}
              activeCount={activeByTable.get(table.id) ?? 0}
            />
          ))}
        </ul>
        <AddTableForm />
      </section>
    </Layout>
  );
}

# serv-pos

A lightweight restaurant point-of-sale (POS) system, built as a take-home project for Serv (a restaurant POS company).

- **Servers** take orders on a mobile PWA (progressive web app).
- **The kitchen** sees tickets on a real-time web dashboard.
- **Status changes** made in the kitchen sync back to the server's phone.
- **A manager** edits servers, tables and the menu.

## Project status

- Deployed on Render (see Deploy) and pushed to GitHub (`origin`, branch `main`).
- **Built:** server phone app (PWA) with seat numbers; kitchen display with real-time WebSocket sync and tickets grouped by dish with small seat tags; the server's order history (Active / History tabs) and the kitchen's "Recently completed" panel with Recall; 86 / sold-out switch; role chooser; manager view (servers, tables, seats, menu editing with archiving instead of deleting, prices copied onto orders); connection banners; offline outbox; idempotent order creation; forward-only statuses; automatic app updates.
- **Not there yet:** no README (the user is writing it themselves; Claude fact-checks it and adds the mechanical sections such as setup, API and deploy) and no automated tests.
- **Next sessions:** (1) walk the user through the codebase and quiz them for their Serv interview, without changing code; (2) the README work above.

## Key design decisions (and why)

- **Client-made UUID order ids + idempotent create:** a phone can safely retry a send (offline outbox, flaky Wi-Fi) without making a duplicate ticket.
- **Forward-only statuses, 409 on anything else, every change logged in `order_events`:** two kitchen screens or a stale phone can't move a ticket backward by accident; Recall is the one deliberate exception.
- **Server sets every timestamp; `placed_ms_ago` is a duration:** phone clocks can be wrong.
- **Archive, never delete; hide removed tables:** past orders keep pointing at real rows.
- **Prices copied onto order items:** editing the menu never changes what a past order cost.
- **Kitchen tickets grouped by dish:** the cook sees "3× Burger" once, with seat tags kept small because seats matter to the server, not the cook.
- **One process with in-memory broadcast:** enough for one restaurant on the free plan; scaling out would need Redis pub/sub.
- **Offline-first server app:** menu and tables cached, unsent orders queued in an outbox, so a dead zone in the dining room doesn't stop service.

## Stack (decided — do not change without asking)

- **Back end:** FastAPI + SQLModel. SQLite locally, PostgreSQL in production.
- **Front end:** React + Vite + Tailwind, plain JavaScript (no TypeScript), vite-plugin-pwa.
- **Real time:** FastAPI WebSockets.
- **Deploy:** Render, as one web service where FastAPI also serves the built React files.
- **Folders:** `backend/` (Python) and `frontend/` (React).

## Front-end layout

- One component per screen in `frontend/src/screens/`; shared pieces in `frontend/src/components/`.
- All back-end calls go through `frontend/src/api.js`. Tables and menu are fetched once per session and saved to localStorage (`servpos.cache:<path>`); offline, the saved copy is used so orders can still be taken.
- The server's name and the unsent order (including its id) live in `OrderContext.jsx` and are saved to localStorage (`servpos.serverName`, `servpos.draftOrder`; queued orders in `servpos.outbox`).
- Routes: `/` is the home screen (pick Server, Kitchen display or Manager; the choice is saved in localStorage as `servpos.role` by `role.js` and skips the home screen next time), the kitchen at `/kitchen` and the manager at `/manager`. Every view has a "Switch role" link (`components/SwitchRoleLink.jsx`) that clears the saved role.
- Server app routes: `/server/name` ("Who's working?", `ServerScreen`), then inside `ServerShell`: `/server/tables`, `/server/menu`, `/server/menu/item/:itemId`, `/server/order` (Review), `/server/my-orders` (active orders) and `/server/history` (today's orders, every status, filterable by table). `components/OrdersTabs.jsx` switches between the last two, and `components/ServerStatusBar.jsx` shows the connection banner and outbox lines on every server screen.
- Kitchen side panels: `components/AvailabilityDrawer.jsx` (86) and `components/CompletedDrawer.jsx` (last 10 ready/served orders, each with Recall).
- Mobile-first: tap targets at least 44px, minimal taps, readable at a glance.
- **Design tokens** live in `@theme` in `frontend/src/index.css`: dominant tone `ink`/`paper`/`card`/`line`, one accent (`accent`, paprika), status colors `new`, `cooking`, `ready`, `soldout` (also offline and errors) and `note` (special instructions). Use these utilities (`bg-ink`, `text-accent`, `border-line`, ...) instead of Tailwind's default palette. Fonts are bundled locally (works offline): `font-display` (Big Shoulders Display) for headings, table numbers and timers, and Atkinson Hyperlegible as the body font.
- Shared styles: `components/ui.jsx` (`primaryClass`, `secondaryClass`, `cardClass`, `alertClass`, `chipClass`, buttons), `orderStatus.js` (`STATUS` for the server app, `KITCHEN_STATUS` for the kitchen), `components/Drawer.jsx` (kitchen side panels).

## Menu availability ("86")

`PATCH /api/menu/{id}` with `{"available": bool}` marks an item sold out or back (the same endpoint takes the manager's edits; see Menu editing). The kitchen's "Menu availability" panel (`components/AvailabilityDrawer.jsx`) calls it. On the front end the menu lives in `frontend/src/menuStore.js` (one shared copy; `useMenu()` for screens). `useLiveOrders` applies `menu_item_updated` messages to it and re-downloads the menu after every snapshot reload. Sold-out items can't be added, and Review blocks sending until they're removed. `POST /api/orders` still rejects unavailable items with 422 as the final check.

## Manager (servers and tables)

`/manager` (`screens/ManagerScreen.jsx`, no login for the demo) adds, renames and removes server names and tables (with seat counts). API: `GET/POST /api/servers`, `PATCH/DELETE /api/servers/{id}`, `GET/POST /api/tables`, `PATCH/DELETE /api/tables/{id}`. Names are unique ignoring case (409). Removing a table is refused with 409 while it has active orders (the screen also disables Remove and says why); removed tables are hidden (`dining_tables.removed`), not deleted, so past orders keep their label, and adding the same name again brings the table back. Orders can't be sent to a removed table (422). Orders store the server's name as text, so renames don't change past orders. Each change broadcasts the whole list: `{"type": "tables_updated", "tables": [...]}` / `{"type": "servers_updated", "servers": [...]}`. On the front end `listStore.js` (`useTables`, `useServers`) holds the live lists (offline copies like the menu); `useLiveOrders` applies those messages and re-downloads the lists after every snapshot. If a server's own name is renamed or removed, `ServerShell` sends them back to "Who's working?". The starting names (Ana, Ben, Cara, Dev, in `seed.py`) are added only when the `servers` table is first created.

## Menu editing (manager)

The manager's "Menu" tab (`/manager?tab=menu`, `components/MenuEditor.jsx`; shared form pieces in `components/managerUi.jsx`) edits categories (add, rename, reorder up/down, archive), items (name, category, price, description, archive) and each item's options (name, price, archive).

- **Tables:** `categories` (`name`, `position`, `archived`); `menu_items.category_id`, `description`, `archived`; `modifier_options.archived`. The old `menu_items.category` text column is migrated into `categories` and dropped at startup (`_upgrade_menu_tables` in `db.py`).
- **Archive, never delete:** archived rows vanish from `GET /api/menu` (the server app) but stay in the database because past orders reference them; `GET /api/menu?include_archived=true` (manager) shows them with Restore. Archiving a category hides its items. `POST /api/orders` rejects archived items, items in archived categories and archived modifiers (422).
- **Prices at the time of ordering:** `order_items.unit_price_cents` and `order_item_modifiers.price_cents` are copied from the menu when the order is created, so editing a price never changes a past order (existing rows were backfilled from menu prices, which couldn't be edited before). `OrderItemRead` returns them (`unit_price_cents`, modifiers' `price_cents`). Names are not copied: renaming an item renames it in past orders too.
- **API:** `POST /api/categories`, `PATCH /api/categories/{id}` (`name`, `archived`), `POST /api/categories/{id}/move` (`{"direction": "up" | "down"}`, swaps with the neighbouring active category), `POST /api/menu`, `PATCH /api/menu/{id}` (also the kitchen's `available` switch), `POST /api/menu/{id}/modifiers`, `PATCH /api/modifiers/{id}`.
- **Validation:** names required (60 characters max), price 0 to $10,000, description 300 max; no two active categories with the same name, no two active items with the same name in a category, no two active options with the same name on an item (ignoring case; restoring checks too). Errors are plain sentences in `detail`.
- **Real time:** every manager edit broadcasts `{"type": "menu_updated", "menu": [...]}` (the whole public menu); a change to only `available` still broadcasts `menu_item_updated`. `menuStore.replaceMenu` applies it. Review shows lines at today's prices (`withCurrentPrices`) and flags lines that can't be sent (`lineProblem`: sold out, no longer on the menu, an option removed).

## Seats

Each order item has an optional `seat` (1 to the table's `seats`, which the manager can change; `null` = shared, e.g. an appetizer). `POST /api/orders` rejects a seat above the table's seat count with 422. Items from before seats existed are `null`. `frontend/src/seats.js` (`groupBySeat`, `seatLabel`) groups items for Review (Seat 1, Seat 2, Shared; an order where no item has a seat is shown without seat headings). Kitchen tickets instead combine by menu item (`combineForKitchen`): one line per dish with the total quantity and a small muted seat tag for plain portions (`formatSeats`, e.g. "S1, S3"); portions with options or a note are merged when identical and shown under the dish with their own count and a clearly visible seat tag. The item screen starts on the seat picked for the previous item (`draft.lastSeat`).

## Order queries

`GET /api/orders` takes `status=active` (oldest `placed_at` first), `status=history&since=<ISO time>` (every status placed since then, newest first; the client sends its own local midnight so "today" matches the restaurant's time zone), or `status=completed` (ready/served, most recently finished first, default limit 10). It also takes optional `server_name` and `limit` filters.

## Real time

- WebSocket at `/ws`. The back end broadcasts `{"type": "order_created" | "order_updated", "order": {...full order...}}` after a real create (not an idempotent replay) and after each status change, `{"type": "menu_item_updated", "item": {...}}` after an 86 change, `{"type": "menu_updated", "menu": [...]}` after a manager menu edit, plus `tables_updated` / `servers_updated` (see Manager). Clients send nothing.
- `frontend/src/useLiveOrders.js` is the only WebSocket client (used by the server app, the kitchen, the manager and "Who's working?"): open socket → hold messages → load `GET /api/orders?status=active` → apply held messages → apply live ones. Reconnects with backoff (1s doubling to 30s) and reloads the snapshot each time; also reloads every 30s and when the app returns to the foreground. It reports `status`: `live`, `reconnecting` or `offline` (from `navigator.onLine`), shown by `components/ConnectionBanner.jsx` on both views.
- **Outbox:** an order that fails to send for lack of connection (it remembers when Send was tapped, for `placed_at`) (network error or 5xx, `error.retryable` in `api.js`) is kept in `OrderContext` (localStorage `servpos.outbox`, same order id) and retried by `ServerShell` when the connection is live. A 4xx rejection stays on the Review screen (or, from the outbox, is shown with a Discard button).
- **Kitchen conflicts:** status buttons use `changeOrderStatus` in `api.js`; on 409 it fetches `GET /api/orders/{id}` so the ticket shows the real status.
- The server app opens one connection in `components/ServerShell.jsx` (shared to screens via `useOutletContext`); `/kitchen` opens its own.
- Broadcasting is in-memory (`backend/app/realtime.py`), so the back end must run as a **single process/instance**. Multiple workers would need Redis pub/sub.

## How we work

- Build in small steps. Never build beyond the step the user asks for.
- After each step, explain each new or changed file in one sentence, written for someone new to JavaScript.

## Domain rules

- **Order ids** are UUIDs created on the client (the server's phone), not by the database.
- **Order creation must be idempotent:** sending the same order (same id) twice must not create a duplicate; the second request returns the existing order.
- **Ticket statuses:** `new`, `in_progress`, `ready`, `served`, `cancelled`.
- **Status only moves forward, one step at a time.** The allowed moves are `new → in_progress`, `in_progress → ready`, `ready → served`, and `new → cancelled`.
- **One exception, the kitchen's "Recall":** `ready → in_progress` and `served → in_progress` (a dish has to be remade). No other backward move is allowed, and nothing leaves `cancelled`.
- Anything else (backward, skipping a step) is rejected with 409. Every change, recalls included, is recorded in `order_events`.
- **Timestamps** (`created_at`, `updated_at`, `placed_at`) are set by the server in UTC, never taken from the client as clock times.
- **`placed_at`** is when the server tapped Send. It equals `created_at`, except for an order that waited in the offline outbox: the client sends `placed_ms_ago` (a duration measured on the phone, so a wrong phone clock can't skew it) and the server sets `placed_at = now - placed_ms_ago`, capped at 12 hours. Kitchen timers, "Sent …" times, the active queue order and the history filter all use `placed_at`; the kitchen tags tickets that arrived 1+ minute after being placed as "Sent late".

## Running locally

Back end (from `backend/`):

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed          # first time only: tables T1-T12 and a sample menu (the app also seeds an empty database on startup)
uvicorn app.main:app --reload --port 8000
```

Front end (from `frontend/`), in a second terminal:

```sh
npm install
npm run dev
```

The local SQLite database is `backend/serv_pos.db` (git-ignored). Set `DATABASE_URL` to use another database. Delete the file and re-run the seed to start fresh. There are no migration tools: columns added after a table exists are added at startup in `_upgrade_existing_tables` (`backend/app/db.py`).

The Vite dev server (http://localhost:5173) forwards `/api` requests to the back end on port 8000.

## Production build (locally)

FastAPI serves `frontend/dist` and sends `index.html` for any non-`/api` path, so one process serves everything:

```sh
cd frontend && npm run build
cd ../backend && source .venv/bin/activate
DATABASE_URL=sqlite:////tmp/serv_pos_prod.db uvicorn app.main:app --port 8001
```

Open http://localhost:8001. An empty database is seeded automatically on startup. The service worker only runs in the built app, not under `npm run dev`. Updates: `frontend/src/appUpdates.js` (registered from `main.jsx`, plugin in `prompt` mode) checks for a new version when the app returns to the foreground and every 30 minutes, then reloads once to switch, but never while on an item screen (`/server/menu/item/...`), where unsaved notes would be lost.

## Deploy (Render)

`render.yaml` is a Blueprint: one free web service (single instance) plus a free PostgreSQL database whose `DATABASE_URL` is wired in. `postgres://` URLs are rewritten to the psycopg driver in `backend/app/db.py`.

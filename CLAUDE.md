# serv-pos

A lightweight restaurant point-of-sale (POS) system, built as a take-home project.

- **Servers** take orders on a mobile PWA (progressive web app).
- **The kitchen** sees tickets on a real-time web dashboard.
- **Status changes** made in the kitchen sync back to the server's phone.

## Stack (decided — do not change without asking)

- **Back end:** FastAPI + SQLModel. SQLite locally, PostgreSQL in production.
- **Front end:** React + Vite + Tailwind, plain JavaScript (no TypeScript), vite-plugin-pwa.
- **Real time:** FastAPI WebSockets.
- **Deploy:** Render, as one web service where FastAPI also serves the built React files.
- **Folders:** `backend/` (Python) and `frontend/` (React).

## Front-end layout

- One component per screen in `frontend/src/screens/`; shared pieces in `frontend/src/components/`.
- All back-end calls go through `frontend/src/api.js`.
- The server's name and the unsent order (including its id) live in `OrderContext.jsx` and are saved to localStorage.
- Routes: `/` is the home screen (pick Server or Kitchen display; the choice is saved in localStorage as `servpos.role` and skips the home screen next time), the server app lives under `/server/...`, and the kitchen at `/kitchen`. Both views have a "Switch role" link that clears the saved role.
- Mobile-first: tap targets at least 44px, minimal taps, readable at a glance.

## Order queries

`GET /api/orders` takes `status=active` (oldest first), `status=history&since=<ISO time>` (every status, newest first; the client sends its own local midnight so "today" matches the restaurant's time zone), or `status=completed` (ready/served, most recently finished first, default limit 10). It also takes optional `server_name` and `limit` filters.

## Real time

- WebSocket at `/ws`. The back end broadcasts `{"type": "order_created" | "order_updated", "order": {...full order...}}` after a real create (not an idempotent replay) and after each status change. Clients send nothing.
- `frontend/src/useLiveOrders.js` is the only WebSocket client: open socket → hold messages → load `GET /api/orders?status=active` → apply held messages → apply live ones. Reconnects with backoff and reloads the snapshot each time.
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
- **Timestamps** (`created_at`, `updated_at`) are set by the server in UTC, never taken from the client.

## Running locally

Back end (from `backend/`):

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.seed          # first time only: tables T1-T12 and a sample menu
uvicorn app.main:app --reload --port 8000
```

Front end (from `frontend/`), in a second terminal:

```sh
npm install
npm run dev
```

The local SQLite database is `backend/serv_pos.db` (git-ignored). Set `DATABASE_URL` to use another database. Delete the file and re-run the seed to start fresh.

The Vite dev server (http://localhost:5173) forwards `/api` requests to the back end on port 8000.

## Production build (locally)

FastAPI serves `frontend/dist` and sends `index.html` for any non-`/api` path, so one process serves everything:

```sh
cd frontend && npm run build
cd ../backend && source .venv/bin/activate
DATABASE_URL=sqlite:////tmp/serv_pos_prod.db uvicorn app.main:app --port 8001
```

Open http://localhost:8001. An empty database is seeded automatically on startup. The service worker only runs in the built app, not under `npm run dev`.

## Deploy (Render)

`render.yaml` is a Blueprint: one free web service (single instance) plus a free PostgreSQL database whose `DATABASE_URL` is wired in. `postgres://` URLs are rewritten to the psycopg driver in `backend/app/db.py`.

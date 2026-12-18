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
- Mobile-first: tap targets at least 44px, minimal taps, readable at a glance.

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
- **Status only moves forward, one step at a time.** The only allowed moves are `new → in_progress`, `in_progress → ready`, `ready → served`, and `new → cancelled`. Anything else (backward, skipping a step, or leaving `served`/`cancelled`) is rejected with 409. Every change is recorded in `order_events`.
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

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

## How we work

- Build in small steps. Never build beyond the step the user asks for.
- After each step, explain each new or changed file in one sentence, written for someone new to JavaScript.

## Domain rules

- **Order ids** are UUIDs created on the client (the server's phone), not by the database.
- **Order creation must be idempotent:** sending the same order (same id) twice must not create a duplicate; the second request returns the existing order.
- **Ticket statuses:** `new`, `in_progress`, `ready`, `served`, `cancelled`.
- **Status only moves forward:** `new → in_progress → ready → served`. `cancelled` is a final state. A status may never move backward, and nothing leaves `served` or `cancelled`.

## Running locally

Back end (from `backend/`):

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Front end (from `frontend/`), in a second terminal:

```sh
npm install
npm run dev
```

The Vite dev server (http://localhost:5173) forwards `/api` requests to the back end on port 8000.

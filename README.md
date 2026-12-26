# Serv POS PWA
## Background
Serv POS is a lightweight restaurant point-of-sale system that connects servers, the kitchen, and managers. Servers take orders on their phones, the kitchen sees tickets arrive live and updates their status, and managers edit the menu, tables, and staff to fit differing restaurants. Each device picks its role from the home screen and the app runs in any browser or can be installed to a phone's home screen as a PWA.

**Live app:** [serv-pos.onrender.com](https://serv-pos.onrender.com)
(First load can take up to a minute, hosting sleeps while idle)

## How an order flows
1. A waiter picks a table and builds the order, optionally assigning each item to a seat.
2. The waiter taps Send, and the phone sends a POST /api/orders request with the order and its id. **(frontend/src/api.js)**
3. FastAPI first checks whether an order with that id already exists. If so, it returns that order with 200 and skips validation and the broadcast. Otherwise it validates the request based on if it's the right shape, the table and items exist, and nothings sold out and saves it to Postgres and replies 201. **(backend/app/schemas.py; backend/app/main.py)**
4. FastAPI broadcasts the new order over the WebSocket to every connected screen. **(backend/app/realtime.py)**
5. The kitchen screen receives it and shows the ticket instantly because its WebSocket stays open. **(frontend/src/useLiveOrders.js)**
6. Status changes (Start, Ready, Mark Served) work the same way in reverse. The kitchen taps Start and Ready, and the waiter taps Mark served on their phone. Each one sends a PATCH request and the update is broadcast to every screen through those same steps.

## Tech stack
| Layer | Choice | Why |
| --- | --- | --- |
| Front end | React + Vite + Tailwind as a PWA | Browsers run JavaScript, React builds screens from reusable components. Installable on phones and can open with weak signal |
| Back end | FastAPI (Python) | I'm best with Python and it's a balance between Django and Flask; it has WebSockets built-in and automatic request validation from type hints |
| Database | PostgreSQL (SQLite locally) | Would be able to handle many devices writing at once and persists across redeploys |
| Real time | WebSockets | Kitchen and phones update instantly instead of constantly polling |
| Hosting | Render | Deploys from GitHub and runs the app as one service at one address with a managed Postgres database beside it |

## Design constraints and decisions
I designed around three main constraints. Staff use it during a rush, the server and kitchen views must stay in sync, and connections will drop.

1. **Built for a rush:** big tap targets, few taps per order, seats remembered between items, sold-out items greyed out before they can be ordered, and color-coded ticket timers so cooks see the oldest orders at a glance.
2. **Order ids are client-generated to avoid duplicates:** The phone creates each order's id and reuses it on every retry so if the connection drops suddenly after the order has already been saved the resend returns the existing order (200) instead of creating a duplicate ticket.
3. **Forward-only statuses with compare-and-set:** Tickets only move forward (new; in progress; ready; served), so a mistap can't undo a cooks progress and any other move returns 409. The one deliberate exception is recall which brings a finished ticket back. Status updates are conditional on the current status at the moment of saving so if two tablets tap Ready at once, only one change goes through and the other gets a 409.
4. **Offline outbox and reconnect-and-reload:** If an order can't be sent it waits in an outbox on the phone and resends automatically with the same id as soon as the connection returns, then every 15 seconds until it goes through. Late orders are tagged as "sent late" with a timer that counts from when Send was originally tapped. If a screen's WebSocket drops it reconnects with backoff to avoid overloading the backend with data just after restarting and then reloads all active orders. It also reloads every 30 seconds as a safety net. Together these make no order be lost and make sure that no screen falls behind when Wi-Fi drops.
5. **Archive instead of delete; prices copied onto orders:** Past order lines reference menu items by id so deleting an item would leave broken references and break order history. But archiving hides it from the menu while keeping history intact and it can be restored easily later. Each order line also copies the items price at the moment it was ordered so if a manager changes a price later past orders still show what the guest was actually charged.
6. **Kitchen tickets grouped by dish:** Tickets group items by dish, for example "3× Classic Burger" because cooks prepare the same item in batches. Each item keeps a small seat tag so whoever delivers the food knows which seat it goes to. Additionally any modification or note is highlighted clearly on its own line so it isn't missed and is given a more clearly visible seat tag to guarantee changed dishes reach the right guest.

## Assumptions
- **One restaurant:** All data belongs to a single location because scaling to multiple was initially out of scope. Support and design changes for multiple restaurants would be a part of future steps.
- **No logins:** Each device picks its role (server, kitchen, manager) from the home screen since in a restaurant each device usually has one fixed job.
- **Seeded starting data:** The menu, tables, and server names are pre-loaded on the first start and managers must edit them from the web page.
- **Ordering and kitchen flow only:** Payments and integrations with outside POS systems are out of scope.
- **Staff devices are trusted:** Anyone with the link can open any view which works for a demo but would need to change for production to incorporate further security.

## Trade-offs
- **No logins:** Currently no logins make it so staff can pick their role instantly with no accounts to manage but any device with the link can open any view which isn't ultimately secure enough for production.
- **Single back-end instance:** A single instance of FastAPI easily handles one restaurant and keeps live updates simple since every WebSocket connection lives in one process' memory but scaling to many restaurants would need more instances plus Redis pub/sub so they share updates across back end instances.
- **SQLite locally, Postgres in production:** SQLite locally requires zero setup while developing but the two databases can behave slightly differently so a bug could appear only in production. Running Postgres locally would remove that gap.
- **Render free tier:** Render is free and simple to deploy straight from GitHub but the app sleeps when idle so the first load can take up to a minute, getting the paid version would remove this issue.

## Next steps
1. **Multi-restaurant data:** To scale to multiple restaurants the PWA would need a restaurants data table and a restaurant_id on every other table (orders, menu items, dining tables, servers) with every query filtered by it so each restaurant only sees its own data.
2. **Redis pub/sub:** Serving many restaurants would need multiple back end instances. Each instance only knows the devices connected to it so I'd add Redis pub/sub with a channel per restaurant so every instance publishes updates there and forwards them to its own devices making every screen stay in sync regardless of the instance it's connected to.
3. **Logins and roles:** Real use would need accounts for servers, kitchen staff, and managers so each person only sees their own restaurant and can only do what their role allows rather than any device opening any view as it's set up now.
4. **Smaller improvements:** If being implemented for real use I would add seat-level allergy flags for every ticket produced, route tickets to their specific kitchen stations (grill, fryer, oven, etc.), and add monitoring with alerts for when a restaurant's devices go offline so the web app's staff can address disconnection immediately.
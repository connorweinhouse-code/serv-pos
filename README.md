# Serv POS PWA
Serv POS is a lightweight restaurant point-of-sale system that connects servers, the kitchen, and managers. Servers take orders on their phones, the kitchen sees tickets arrive live and updates their status, and managers edit the menu, tables, and staff to fit differing restaurants. Each device picks its role from the home screen and the app runs in any browser or can be installed to a phone's home screen as a PWA.

**Live app:** [serv-pos.onrender.com](https://serv-pos.onrender.com)
(First load can take up to a minute, hosting sleeps while idle)

# How an order flows
1. A waiter picks a table and builds the order, assigning each item to a seat.
2. The waiter taps Send, and the phone sends a POST /api/orders request with the order and its id. **(frontend/src/api.js)**
3. FastAPI validates the request: the data is the right shape, the table and items exist and nothing is sold out and that the order isn't a duplicate. If its valid it saves the order to Postgres and replies 201 to the phone. **(backend/app/schemas.py; backend/app/main.py)**
4. FastAPI broadcasts the new order over the WebSocket to every connected screen. **(backend/app/realtime.py)**
5. The kitchen screen receives it and shows the ticket instantly because its WebSocket stays open. **(frontend/src/useLiveOrders.js)**
6. Status changes (Start, Ready, Served) work the same way in reverse. The kitchen sends a PATCH request and the update is broadcast back to the waiter's phone through those same steps.

# Tech Stack (add why)
1. Frontend - React+Vite+Tailwind as a PWA
2. Backend - FastAPI bc of python
3. Database - PostgreSQL
4. Real time updates - WebSockets
5. Hosting - Render

# Design decisions (add why)
1. Order ids are client-generated to avoid duplicates. 
2. Forward-only statuses, compare-and-set
3. Offline outbox and reconnect-and-reload
4. Archive menu items instead of deleting and prcies stored on orders
5. Kitchen tickets grouped by dish w/ seat tags and highlighted notes/modifiers

# Assumptions

# Trade-offs

# Theoretical next steps

# Running Locally
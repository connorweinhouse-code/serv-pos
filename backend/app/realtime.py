"""Keeps track of connected WebSocket clients and pushes order updates to all of them.

This lives in the memory of one process, which is fine for a single Render instance.
Running several workers or instances would need a shared channel (e.g. Redis pub/sub)
so that an update handled by one process reaches clients connected to another.
"""

import asyncio

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self._clients: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._clients.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._clients.discard(websocket)

    async def broadcast(self, message: dict) -> None:
        clients = list(self._clients)
        # Send to everyone at once so one slow phone doesn't delay the kitchen.
        results = await asyncio.gather(
            *(client.send_json(message) for client in clients), return_exceptions=True
        )
        for client, result in zip(clients, results):
            if isinstance(result, Exception):
                self.disconnect(client)


manager = ConnectionManager()

"""Exercise a real local backend, its three stores, WebSockets, and managed AI."""

import argparse
import asyncio
import json
import secrets
import uuid

from pathlib import Path

import httpx

from websockets.asyncio.client import connect


async def main(url: str) -> None:
    """Create disposable test data and prove persistence plus two-peer relay behavior."""
    identity = uuid.uuid4().hex
    username = f"smoke-{identity}@example.com"
    password = secrets.token_urlsafe(24)
    async with httpx.AsyncClient(base_url=url, timeout=100) as client:
        response = await client.post("/users/signup", json={
            "email": username, "username": username, "name": "Integration smoke", "password": password,
        })
        response.raise_for_status()
        assert response.json()["status"] == "success", "Test signup failed"
        response = await client.post("/users/signin", data={"username": username, "password": password})
        response.raise_for_status()
        token = response.json()["data"]["token"]["access_token"]
        client.headers["Authorization"] = f"Bearer {token}"
        response = await client.put("/boards")
        response.raise_for_status()
        board = response.json()["data"]["graph_id"]
        tickets = []
        for _ in range(2):
            response = await client.post(f"/boards/{board}/collab/ticket")
            response.raise_for_status()
            tickets.append(response.json()["data"]["ticket"])
        ws_url = url.replace("https://", "wss://").replace("http://", "ws://")
        node_id = str(uuid.uuid4())
        node = {"id": node_id, "type": "sheet", "x": 80, "y": 100, "w": 400, "h": 240, "z": 1, "angle": 0,
                "content": "Pilot teams must receive invitations before the final launch week.", "style": {}, "data": {"label": "Smoke evidence"}}
        async with connect(f"{ws_url}/boards/{board}/collab?ticket={tickets[0]}&proto=2", open_timeout=20) as sender:
            assert json.loads(await sender.recv())["kind"] == "welcome"
            async with connect(f"{ws_url}/boards/{board}/collab?ticket={tickets[1]}&proto=2", open_timeout=20) as peer:
                assert json.loads(await peer.recv())["kind"] == "welcome"
                await sender.send(json.dumps({"kind": "op", "client_seq": 1, "batch": {
                    "id": str(uuid.uuid4()), "clientId": "smoke", "origin": "local", "ops": [{"type": "node.add", "node": node}],
                }}))
                ack = json.loads(await asyncio.wait_for(sender.recv(), 90))
                assert ack["kind"] == "op-applied", ack
                echoed = json.loads(await asyncio.wait_for(peer.recv(), 20))
                assert echoed["kind"] == "peer-op" and echoed["seq"] == ack["seq"]
        response = await client.get(f"/boards/{board}/notes/{node_id}")
        response.raise_for_status()
        assert "Pilot teams" in response.json()["data"]["note"]["content"]["markdown"]
        print("PASS: signup, signin, SQL board, Qdrant note, local embeddings, Redis tickets, and two-peer WebSocket relay")
        response = await client.post("/ai/llm", json={
            "model": "gpt-5.4-mini", "messages": [{"role": "user", "content": "Reply exactly: backend gateway ready"}],
        })
        response.raise_for_status()
        assert response.json()["data"]["choices"][0]["message"]["content"]
        print("PASS: authenticated Python managed AI through Netlify Gateway")
        output = Path(__file__).resolve().parents[2] / ".netlify" / "smoke-user.json"
        output.parent.mkdir(exist_ok=True)
        output.write_text(json.dumps({"username": username, "password": password, "board": board}), encoding="utf-8")
        print("Disposable test credentials saved in ignored .netlify state.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:18888")
    args = parser.parse_args()
    if not args.url.startswith(("http://127.0.0.1:", "http://localhost:")):
        parser.error("This smoke script creates test accounts and is restricted to a local backend.")
    asyncio.run(main(args.url))

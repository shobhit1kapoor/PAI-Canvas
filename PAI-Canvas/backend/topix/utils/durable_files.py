"""Optional Netlify Blobs mirror for files on servers with ephemeral disks."""

import hashlib
import json
import os
import uuid

from pathlib import Path

import httpx

CHUNK_BYTES = 3_000_000


def _client():
    """Use only the explicitly configured private storage service."""
    url = os.getenv("PAI_BLOB_STORE_URL")
    if not url:
        return None
    secret = os.getenv("PAI_BACKEND_RELAY_SECRET")
    if not secret:
        raise RuntimeError("PAI_BACKEND_RELAY_SECRET is required for durable file storage.")
    return httpx.Client(
        base_url=url, headers={"Authorization": f"Bearer {secret}"}, timeout=30,
        transport=httpx.HTTPTransport(retries=2),
    )


def mirror_file(relative_path: str, content: bytes) -> None:
    """Upload immutable chunks, then commit a manifest; failures never report a durable save."""
    client = _client()
    if client is None:
        return
    key = hashlib.sha256(relative_path.encode()).hexdigest()
    version = uuid.uuid4().hex
    chunks = max(1, (len(content) + CHUNK_BYTES - 1) // CHUNK_BYTES)
    with client:
        for index in range(chunks):
            response = client.put("", params={"key": f"{key}/{version}/{index}"}, content=content[index * CHUNK_BYTES:(index + 1) * CHUNK_BYTES])
            response.raise_for_status()
        response = client.put("", params={"key": f"{key}/manifest"}, content=json.dumps({
            "version": version, "chunks": chunks, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest(),
        }).encode())
        response.raise_for_status()


def restore_file(relative_path: str, target: Path) -> None:
    """Rehydrate an absent local file and verify its integrity before making it readable."""
    client = _client()
    if client is None:
        return
    key = hashlib.sha256(relative_path.encode()).hexdigest()
    with client:
        response = client.get("", params={"key": f"{key}/manifest"})
        if response.status_code == 404:
            return
        response.raise_for_status()
        manifest = response.json()
        version = manifest["version"]
        count = manifest["chunks"]
        if not isinstance(version, str) or len(version) != 32 or any(c not in "0123456789abcdef" for c in version):
            raise ValueError("Invalid stored file version.")
        if not isinstance(count, int) or not 1 <= count <= 100_000:
            raise ValueError("Invalid stored chunk count.")
        content = bytearray()
        for index in range(count):
            response = client.get("", params={"key": f"{key}/{version}/{index}"})
            response.raise_for_status()
            content.extend(response.content)
        if len(content) != manifest["bytes"] or hashlib.sha256(content).hexdigest() != manifest["sha256"]:
            raise ValueError("Stored file integrity check failed.")
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = target.with_name(f"{target.name}.{uuid.uuid4().hex}.part")
        try:
            temporary.write_bytes(content)
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)

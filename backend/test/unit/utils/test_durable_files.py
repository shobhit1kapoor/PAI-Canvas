"""Durable file storage survives local disk loss without changing file references."""

import json

from unittest.mock import patch

import httpx
import pytest

from topix.utils.durable_files import mirror_file, restore_file


def test_chunked_file_restores_after_restart_and_checks_integrity(tmp_path):
    """A file larger than one function payload round-trips through immutable chunks."""
    objects = {}

    def handle(request):
        """Emulate the private object service with real HTTP request serialization."""
        key = request.url.params["key"]
        if request.method == "PUT":
            objects[key] = request.content
            return httpx.Response(204)
        return httpx.Response(200, content=objects[key]) if key in objects else httpx.Response(404)

    def client():
        """Give each operation an independently closable connection."""
        return httpx.Client(base_url="https://workspace.example/api/storage", transport=httpx.MockTransport(handle))

    data = b"original-pdf-content" * 200_000
    target = tmp_path / "restored.pdf"
    with patch("topix.utils.durable_files._client", side_effect=client):
        mirror_file("files/example.pdf", data)
        assert len(objects) == 3
        restore_file("files/example.pdf", target)
        assert target.read_bytes() == data
        manifest_key = next(key for key in objects if key.endswith("manifest"))
        manifest = json.loads(objects[manifest_key])
        manifest["sha256"] = "0" * 64
        objects[manifest_key] = json.dumps(manifest).encode()
        with pytest.raises(ValueError, match="integrity"):
            restore_file("files/example.pdf", tmp_path / "corrupt.pdf")
        assert not (tmp_path / "corrupt.pdf").exists()

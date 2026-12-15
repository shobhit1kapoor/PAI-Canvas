"""Deployment connection configuration preserves local defaults and secret values."""

from unittest.mock import patch

from topix.config.config import PostgresConfig, QdrantConfig, RedisConfig
from topix.store.qdrant.base import QdrantStore


def test_database_url_preserves_tls_and_encoded_credentials(monkeypatch):
    """Hosted Postgres DSNs pass through without losing query parameters."""
    url = "postgresql://user:encoded%40password@db.example.test/work?sslmode=require"
    monkeypatch.setenv("DATABASE_URL", url)
    config = PostgresConfig()
    assert config.dsn() == url
    assert "encoded%40password" not in repr(config)


def test_component_postgres_credentials_are_configurable(monkeypatch):
    """Self-hosted credentials remain supported when no complete DSN is supplied."""
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("NETLIFY_DATABASE_URL", raising=False)
    monkeypatch.setenv("POSTGRES_USER", "canvas")
    monkeypatch.setenv("POSTGRES_DB", "workspace")
    monkeypatch.setenv("POSTGRES_PASSWORD", "local password")
    assert PostgresConfig().dsn().endswith("@localhost:5432/workspace")


def test_qdrant_cloud_uses_plain_secret_at_client_boundary(monkeypatch):
    """SecretStr never reaches the Qdrant client in place of an actual API key."""
    monkeypatch.setenv("QDRANT_API_KEY", "test-qdrant-secret")
    monkeypatch.setenv("QDRANT_HTTPS", "true")
    config = QdrantConfig()
    with patch("topix.store.qdrant.base.Config.instance") as instance, patch("topix.store.qdrant.base.AsyncQdrantClient") as client:
        instance.return_value.run.databases.qdrant = config
        QdrantStore.from_config()
    assert client.call_args.kwargs["api_key"] == "test-qdrant-secret"
    assert client.call_args.kwargs["https"] is True


def test_redis_url_keeps_tls_connection_details_private(monkeypatch):
    """Redis TLS URLs are carried as secrets for hosted Redis providers."""
    monkeypatch.setenv("REDIS_URL", "rediss://default:private-value@cache.example.test:6380")
    config = RedisConfig()
    assert config.url.get_secret_value().startswith("rediss://")
    assert "private-value" not in repr(config)

"""Local embedding preserves full inputs and keeps vector collections isolated."""

from unittest.mock import patch

import numpy as np
import pytest

from topix.config.config import QdrantConfig
from topix.nlp.embed import OpenAIEmbedder
from topix.nlp.local_embed import LocalEmbedder


@pytest.mark.asyncio
async def test_long_text_segments_are_folded_and_empty_input_is_safe():
    """Every segment contributes to one normalized vector per original input."""
    received = []

    class Model:
        """Capture model input without downloading weights during unit tests."""

        def embed(self, texts, batch_size):
            """Return distinct segment vectors to detect accidental truncation."""
            received.extend(texts)
            return [np.array([1.0, 0.0]), np.array([0.0, 1.0]), np.array([1.0, 0.0])]

    with patch("topix.nlp.local_embed.local_model", return_value=Model()):
        vectors = await LocalEmbedder().embed(["a" * 481, ""])
    assert [len(text) for text in received] == [480, 1, 1]
    assert vectors[0] == pytest.approx([2 ** -0.5, 2 ** -0.5])
    assert vectors[1] == [1.0, 0.0]
    assert await LocalEmbedder().embed([]) == []


def test_local_provider_is_opt_in_and_uses_a_separate_collection(monkeypatch):
    """Changing vector dimensions cannot accidentally reuse the original collection."""
    monkeypatch.delenv("QDRANT_COLLECTION", raising=False)
    monkeypatch.setenv("EMBEDDING_PROVIDER", "local")
    assert isinstance(OpenAIEmbedder.from_config(), LocalEmbedder)
    assert QdrantConfig().collection == "pai_local_multilingual_v1"
    monkeypatch.delenv("EMBEDDING_PROVIDER")
    assert QdrantConfig().collection == "topix"

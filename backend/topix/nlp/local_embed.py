"""Optional local multilingual embeddings for deployments without an embedding API."""

import asyncio
import os
import threading

from functools import lru_cache

import numpy as np

LOCAL_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
LOCAL_DIMENSIONS = 384
_inference_lock = threading.Lock()


@lru_cache(maxsize=1)
def local_model():
    """Share one ONNX model across stores and load it only when first needed."""
    try:
        from fastembed import TextEmbedding
    except ImportError as exc:
        raise RuntimeError("Install the local-embeddings extra to use local semantic search.") from exc
    return TextEmbedding(
        model_name=LOCAL_MODEL,
        cache_dir=os.getenv("FASTEMBED_CACHE_PATH"),
        threads=int(os.getenv("PAI_EMBED_THREADS", "2")),
    )


class LocalEmbedder:
    """Preserve semantic retrieval without sending embedding text to another provider."""

    dimensions = LOCAL_DIMENSIONS
    model = LOCAL_MODEL

    async def embed(self, texts: list[str], batch_size: int = 16) -> list[list[float]]:
        """Embed off the event loop; fold long text segments rather than silently dropping them."""
        if not texts:
            return []

        def compute() -> list[list[float]]:
            with _inference_lock:
                segments = [[text[i:i + 480] for i in range(0, len(text), 480)] or ["$"] for text in texts]
                vectors = list(local_model().embed([part for pieces in segments for part in pieces], batch_size=batch_size))
                result = []
                offset = 0
                for pieces in segments:
                    average = np.mean(vectors[offset:offset + len(pieces)], axis=0)
                    norm = np.linalg.norm(average)
                    result.append((average / norm if norm else average).tolist())
                    offset += len(pieces)
                return result

        return await asyncio.to_thread(compute)

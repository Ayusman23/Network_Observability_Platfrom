import json
import time
from typing import Any, Dict, Optional

import redis

from .config import get_settings


class TelemetryCache:
    """Redis-backed cache with automatic in-memory TTL fallback when Redis is unavailable."""

    def __init__(self) -> None:
        settings = get_settings()
        self._redis: Optional[redis.Redis] = None
        self._memory_store: Dict[str, tuple[float, str]] = {}
        self.hits = 0
        self.misses = 0

        if settings.redis_url.strip():
            try:
                client = redis.from_url(settings.redis_url.strip(), decode_responses=True, socket_connect_timeout=2)
                client.ping()
                self._redis = client
            except Exception:
                self._redis = None

    @property
    def backend_name(self) -> str:
        return "redis" if self._redis is not None else "in-memory-fallback"

    def get_json(self, key: str) -> Optional[Any]:
        if self._redis is not None:
            try:
                raw = self._redis.get(key)
                if raw is not None:
                    self.hits += 1
                    return json.loads(raw)
                self.misses += 1
                return None
            except Exception:
                pass

        entry = self._memory_store.get(key)
        if entry is not None:
            expires_at, raw = entry
            if expires_at > time.time():
                self.hits += 1
                return json.loads(raw)
            self._memory_store.pop(key, None)

        self.misses += 1
        return None

    def set_json(self, key: str, value: Any, ttl_seconds: int = 10) -> None:
        raw = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                self._redis.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass

        self._memory_store[key] = (time.time() + ttl_seconds, raw)

    def invalidate_prefix(self, prefix: str) -> None:
        if self._redis is not None:
            try:
                for k in self._redis.scan_iter(match=f"{prefix}*"):
                    self._redis.delete(k)
            except Exception:
                pass

        for k in [key for key in self._memory_store if key.startswith(prefix)]:
            self._memory_store.pop(k, None)

    def stats(self) -> Dict[str, Any]:
        total = self.hits + self.misses
        hit_ratio = round((self.hits / total) * 100, 1) if total > 0 else 0.0
        return {
            "backend": self.backend_name,
            "hits": self.hits,
            "misses": self.misses,
            "hit_ratio_pct": hit_ratio,
        }


cache = TelemetryCache()

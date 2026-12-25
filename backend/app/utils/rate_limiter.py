"""Zero-dependency thread-safe in-memory sliding-window rate limiter.

Note: Suitable for local/single-process deployments. For multi-worker production
deployments, enforce rate limiting with a shared store (e.g., Redis) or at the
reverse proxy / API gateway layer.
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque


class SlidingWindowRateLimiter:
    """Tracks per-key request timestamps within a sliding time window."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        """Record a hit if under limit. Return (allowed, retry_after_seconds)."""
        if limit <= 0 or window_seconds <= 0:
            return True, 0

        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                oldest = bucket[0]
                retry_after = max(1, int(math.ceil(oldest + window_seconds - now)))
                return False, retry_after

            bucket.append(now)

            # Periodic lightweight cleanup of stale keys
            if len(self._buckets) > 2048:
                stale_keys = [
                    k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff
                ]
                for stale_key in stale_keys:
                    self._buckets.pop(stale_key, None)

        return True, 0

    def reset(self) -> None:
        """Clear all tracked rate-limit buckets."""
        with self._lock:
            self._buckets.clear()

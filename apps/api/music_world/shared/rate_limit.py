"""Sliding-window rate limits per key.

`SlidingWindowLimiter` keeps the hits in process memory (tests, and the fallback when Redis is down).
`RedisSlidingWindowLimiter` keeps them in Redis, so every API worker and instance shares one count.
"""

import uuid
from collections import deque
from collections.abc import Callable
from time import monotonic
from typing import Protocol

import structlog
from redis.asyncio import Redis
from redis.exceptions import RedisError

_log = structlog.get_logger(__name__)
_MAX_TRACKED_KEYS = 10_000

# KEYS[1] = window set; ARGV = window ms, limit, unique member. Atomic: trim, count, then record the hit.
# Time comes from the Redis server, so instances with different clocks agree.
_SLIDING_WINDOW_LUA = """
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local window = tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  return 0
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('PEXPIRE', KEYS[1], window)
return 1
"""


class RateLimiter(Protocol):
    async def allow(self, key: str) -> bool: ...


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_sec: float, clock: Callable[[], float] = monotonic) -> None:
        self.limit, self.window_sec = limit, window_sec
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}

    async def allow(self, key: str) -> bool:
        now = self._clock()
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - self.window_sec:
            hits.popleft()
        if len(hits) >= self.limit:
            return False
        hits.append(now)
        if len(self._hits) > _MAX_TRACKED_KEYS:  # bound memory: forget idle keys
            for k in [k for k, v in self._hits.items() if not v]:
                del self._hits[k]
        return True


class RedisSlidingWindowLimiter:
    """Shared limit. A Redis outage must not take the API down: it falls back to the in-memory count."""

    def __init__(self, redis: Redis, name: str, limit: int, window_sec: float) -> None:
        self._redis, self._name, self.limit, self.window_sec = redis, name, limit, window_sec
        self._fallback = SlidingWindowLimiter(limit, window_sec)

    async def allow(self, key: str) -> bool:
        try:
            allowed = await self._redis.eval(  # type: ignore[misc]
                _SLIDING_WINDOW_LUA,
                1,
                f"rl:{self._name}:{key}",
                str(int(self.window_sec * 1000)),
                str(self.limit),
                uuid.uuid4().hex,
            )
        except (RedisError, OSError) as error:
            _log.warning("rate_limit_redis_unavailable", limiter=self._name, error=type(error).__name__)
            return await self._fallback.allow(key)
        return bool(allowed)


def share_limiters(owner: object, redis: Redis, prefix: str) -> None:
    """Swaps every in-memory limiter attribute of `owner` for a Redis one with the same limit and window."""
    for attr, value in list(vars(owner).items()):
        if isinstance(value, SlidingWindowLimiter):
            setattr(owner, attr, RedisSlidingWindowLimiter(redis, f"{prefix}.{attr}", value.limit, value.window_sec))

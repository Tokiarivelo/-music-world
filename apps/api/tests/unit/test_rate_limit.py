from typing import Any

import pytest
from redis.exceptions import ConnectionError as RedisConnectionError

from music_world.shared.rate_limit import (
    RedisSlidingWindowLimiter,
    SlidingWindowLimiter,
    share_limiters,
)


class _Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


class _FakeRedis:
    """Evaluates the Lua script's contract in Python: allowed while fewer than `limit` hits are in the window."""

    def __init__(self, fail: bool = False) -> None:
        self.fail, self.hits, self.calls = fail, 0, []
        self.calls: list[tuple[Any, ...]] = []

    async def eval(self, script: str, numkeys: int, *args: Any) -> int:
        if self.fail:
            raise RedisConnectionError("down")
        self.calls.append(args)
        if self.hits >= int(args[2]):
            return 0
        self.hits += 1
        return 1


async def test_in_memory_window_slides() -> None:
    clock = _Clock()
    limiter = SlidingWindowLimiter(2, 10.0, clock)
    assert [await limiter.allow("a"), await limiter.allow("a"), await limiter.allow("a")] == [True, True, False]
    assert await limiter.allow("b")
    clock.now = 11.0
    assert await limiter.allow("a")


async def test_redis_limiter_passes_window_limit_and_namespaced_key() -> None:
    redis = _FakeRedis()
    limiter = RedisSlidingWindowLimiter(redis, "director.limiter", 1, 3600.0)  # type: ignore[arg-type]
    assert [await limiter.allow("user:1"), await limiter.allow("user:1")] == [True, False]
    key, window_ms, limit = redis.calls[0][0], redis.calls[0][1], redis.calls[0][2]
    assert (key, window_ms, limit) == ("rl:director.limiter:user:1", "3600000", "1")


async def test_redis_outage_falls_back_to_the_local_count() -> None:
    limiter = RedisSlidingWindowLimiter(_FakeRedis(fail=True), "x", 1, 60.0)  # type: ignore[arg-type]
    assert [await limiter.allow("k"), await limiter.allow("k")] == [True, False]


async def test_share_limiters_swaps_only_in_memory_limiters() -> None:
    class Owner:
        def __init__(self) -> None:
            self.limiter: Any = SlidingWindowLimiter(5, 60.0)
            self.other = "untouched"

    owner = Owner()
    share_limiters(owner, _FakeRedis(), "models")  # type: ignore[arg-type]
    assert isinstance(owner.limiter, RedisSlidingWindowLimiter)
    assert (owner.limiter.limit, owner.limiter.window_sec, owner.other) == (5, 60.0, "untouched")
    pytest.importorskip("redis")

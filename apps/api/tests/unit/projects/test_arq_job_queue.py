from typing import Any

from music_world.projects.application.use_cases.enqueue_job import EnqueueJob
from music_world.projects.infrastructure.arq_job_queue import ArqJobQueue
from tests.fakes import FakeClock, InMemoryJobRepository, SequentialIds


class _Redis:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def enqueue_job(self, function: str, job_id: str, **kwargs: Any) -> None:
        self.calls.append({"function": function, "args": job_id, **kwargs})


async def test_light_jobs_go_to_their_own_queue_and_analyses_to_the_default_one() -> None:
    redis = _Redis()
    enqueue = EnqueueJob(
        InMemoryJobRepository(),
        ArqJobQueue(redis, "music_world:light"),  # type: ignore[arg-type]
        {"analyze_project", "search_lyrics"},
        SequentialIds(),
        FakeClock(),
    )
    await enqueue.execute("analyze_project")
    await enqueue.execute("search_lyrics")
    assert [c["_queue_name"] for c in redis.calls] == [None, "music_world:light"]


async def test_without_a_light_queue_everything_shares_the_default_one() -> None:
    redis = _Redis()
    await ArqJobQueue(redis).enqueue("j1", light=True)  # type: ignore[arg-type]
    assert redis.calls[0]["_queue_name"] is None

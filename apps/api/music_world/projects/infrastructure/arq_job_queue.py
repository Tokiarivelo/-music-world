from arq.connections import ArqRedis

RUN_JOB_FUNCTION = "run_job"


class ArqJobQueue:
    """`light_queue` empty = one queue for everything (single worker, development)."""

    def __init__(self, redis: ArqRedis, light_queue: str = "") -> None:
        self._redis, self._light_queue = redis, light_queue

    async def enqueue(self, job_id: str, *, light: bool = False) -> None:
        # arq job id = our job id: enqueuing twice is a no-op.
        queue = self._light_queue if light and self._light_queue else None
        await self._redis.enqueue_job(RUN_JOB_FUNCTION, job_id, _job_id=job_id, _queue_name=queue)

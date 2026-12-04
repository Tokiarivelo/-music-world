from dataclasses import replace
from datetime import datetime, timedelta

from music_world.projects.application.ports import AnalysisLoad, Clock, JobRepository
from music_world.projects.domain.errors import JobNotFoundError
from music_world.projects.domain.job import Job, JobStatus

QUEUE_WINDOW = timedelta(minutes=45)  # 3 tries x the 15 minute job timeout; older unfinished jobs are lost ones


async def with_queue_position(job: Job, load: AnalysisLoad | None, now: datetime) -> Job:
    """A queued job tells how many analyses run or wait ahead of it."""
    if load is None or job.status is not JobStatus.QUEUED:
        return job
    return replace(job, queue_position=await load.jobs_ahead(job, now - QUEUE_WINDOW))


class GetJob:
    def __init__(self, repo: JobRepository, load: AnalysisLoad | None = None, clock: Clock | None = None) -> None:
        self._repo, self._load, self._clock = repo, load, clock

    async def execute(self, job_id: str) -> Job:
        job = await self._repo.get(job_id)
        if job is None:
            raise JobNotFoundError(f"job {job_id} not found")
        return await with_queue_position(job, self._load, self._clock()) if self._clock else job

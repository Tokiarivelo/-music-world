from datetime import datetime

from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from music_world.projects.domain.job import Job, JobStatus
from music_world.projects.domain.job_kinds import ANALYZE_PROJECT_JOB_KIND
from music_world.projects.infrastructure.sqlalchemy_job_repository import JobRow, _to_domain
from music_world.projects.infrastructure.sqlalchemy_project_repository import ProjectRow

_UNFINISHED = (JobStatus.QUEUED.value, JobStatus.RUNNING.value)


class SqlAlchemyAnalysisLoad:
    def __init__(self, sessions: async_sessionmaker[AsyncSession]) -> None:
        self._sessions = sessions

    async def in_flight_for_audio(self, audio_hash: str, since: datetime) -> Job | None:
        query = (
            select(JobRow)
            .join(ProjectRow, ProjectRow.job_id == JobRow.id)
            .where(
                ProjectRow.audio_hash == audio_hash,
                JobRow.kind == ANALYZE_PROJECT_JOB_KIND,
                JobRow.status.in_(_UNFINISHED),
                JobRow.updated_at >= since,
            )
            .order_by(JobRow.created_at)
            .limit(1)
        )
        async with self._sessions() as session:
            row = (await session.execute(query)).scalar_one_or_none()
            return _to_domain(row) if row else None

    async def jobs_ahead(self, job: Job, since: datetime) -> int:
        query = (
            select(func.count())
            .select_from(JobRow)
            .where(
                JobRow.kind == ANALYZE_PROJECT_JOB_KIND,
                JobRow.status.in_(_UNFINISHED),
                JobRow.updated_at >= since,
                JobRow.created_at < job.created_at,
            )
        )
        async with self._sessions() as session:
            return int((await session.execute(query)).scalar_one())

    async def queue_depth(self, since: datetime) -> int:
        query = (
            select(func.count())
            .select_from(JobRow)
            .where(JobRow.kind == ANALYZE_PROJECT_JOB_KIND, JobRow.status.in_(_UNFINISHED), JobRow.updated_at >= since)
        )
        async with self._sessions() as session:
            return int((await session.execute(query)).scalar_one())

    async def active_for_owner(self, owner_id: str, since: datetime) -> int:
        query = (
            select(func.count(distinct(JobRow.id)))
            .select_from(JobRow)
            .join(ProjectRow, ProjectRow.job_id == JobRow.id)
            .where(
                ProjectRow.owner_id == owner_id,
                JobRow.kind == ANALYZE_PROJECT_JOB_KIND,
                JobRow.status.in_(_UNFINISHED),
                JobRow.updated_at >= since,
            )
        )
        async with self._sessions() as session:
            return int((await session.execute(query)).scalar_one())

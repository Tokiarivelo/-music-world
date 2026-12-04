from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import pytest

from music_world.projects.domain.job import Job
from music_world.projects.domain.job_kinds import ANALYZE_PROJECT_JOB_KIND
from music_world.projects.domain.project import Project
from music_world.projects.infrastructure.sqlalchemy_analysis_load import SqlAlchemyAnalysisLoad
from music_world.projects.infrastructure.sqlalchemy_job_repository import SqlAlchemyJobRepository
from music_world.projects.infrastructure.sqlalchemy_project_repository import SqlAlchemyProjectRepository
from music_world.shared.db import Base, create_engine, create_session_factory
from music_world.shared.ids import uuid7

NOW = datetime(2026, 12, 1, 10, tzinfo=UTC)
SINCE = NOW - timedelta(minutes=45)


class Fixture:
    def __init__(self, jobs: SqlAlchemyJobRepository, projects: SqlAlchemyProjectRepository) -> None:
        self.jobs, self.projects = jobs, projects

    async def add(self, audio_hash: str, owner: str | None, at: datetime = NOW, finish: bool = False) -> Job:
        job = Job.queued(uuid7(), ANALYZE_PROJECT_JOB_KIND, at)
        if finish:
            job.fail("STAGE_FAILED", at)
        await self.jobs.add(job)
        await self.projects.add(Project(uuid7(), audio_hash, "k", "wav", 10.0, None, job.id, at, owner))
        return job


@pytest.fixture
async def world() -> AsyncIterator[tuple[SqlAlchemyAnalysisLoad, Fixture]]:
    engine = create_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = create_session_factory(engine)
    yield (
        SqlAlchemyAnalysisLoad(sessions),
        Fixture(SqlAlchemyJobRepository(sessions), SqlAlchemyProjectRepository(sessions)),
    )
    await engine.dispose()


async def test_finds_only_an_unfinished_recent_job_of_the_same_audio(
    world: tuple[SqlAlchemyAnalysisLoad, Fixture],
) -> None:
    load, fx = world
    await fx.add("sha256:done", None, finish=True)
    await fx.add("sha256:stale", None, at=SINCE - timedelta(minutes=1))
    running = await fx.add("sha256:a", "u1")
    found = await load.in_flight_for_audio("sha256:a", SINCE)
    assert found is not None and found.id == running.id
    assert [await load.in_flight_for_audio(h, SINCE) for h in ("sha256:done", "sha256:stale", "sha256:none")] == [
        None,
        None,
        None,
    ]


async def test_counts_distinct_active_jobs_of_one_owner(world: tuple[SqlAlchemyAnalysisLoad, Fixture]) -> None:
    load, fx = world
    await fx.add("sha256:a", "u1")
    await fx.add("sha256:b", "u1")
    await fx.add("sha256:c", "u1", finish=True)
    await fx.add("sha256:d", "u2")
    assert (await load.active_for_owner("u1", SINCE), await load.active_for_owner("u2", SINCE)) == (2, 1)


async def test_counts_the_unfinished_jobs_created_before_a_given_one(
    world: tuple[SqlAlchemyAnalysisLoad, Fixture],
) -> None:
    load, fx = world
    first = await fx.add("sha256:a", None, at=NOW)
    await fx.add("sha256:done", None, at=NOW + timedelta(seconds=1), finish=True)
    second = await fx.add("sha256:b", None, at=NOW + timedelta(seconds=2))
    third = await fx.add("sha256:c", None, at=NOW + timedelta(seconds=3))
    assert [await load.jobs_ahead(j, SINCE) for j in (first, second, third)] == [0, 1, 2]

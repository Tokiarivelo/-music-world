from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from music_world.accounts.domain.model import Session, User
from music_world.accounts.infrastructure.sqlalchemy_repositories import (
    SqlAlchemySessionRepository,
    SqlAlchemyUserRepository,
)
from music_world.shared.db import Base, create_engine, create_session_factory

NOW = datetime(2026, 11, 25, 10, 0, tzinfo=UTC)


@pytest.fixture
async def sessions() -> AsyncIterator[Any]:
    engine = create_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield create_session_factory(engine)
    await engine.dispose()


async def test_users_round_trip(sessions: Any) -> None:
    repo = SqlAlchemyUserRepository(sessions)
    user = User("00000000-0000-7000-8000-000000000001", "ada@example.com", "creator-abcdef", NOW)
    await repo.add(user)
    assert await repo.get(user.id) == user
    assert await repo.get_by_email("ada@example.com") == user
    assert await repo.get_by_email("bob@example.com") is None


async def test_sessions_round_trip_and_delete(sessions: Any) -> None:
    repo = SqlAlchemySessionRepository(sessions)
    session = Session("d" * 64, "00000000-0000-7000-8000-000000000001", NOW + timedelta(days=30), NOW)
    await repo.add(session)
    assert await repo.get("d" * 64) == session
    await repo.delete("d" * 64)
    assert await repo.get("d" * 64) is None

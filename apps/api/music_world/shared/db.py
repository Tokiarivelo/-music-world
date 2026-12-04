"""Async SQLAlchemy engine and session factory."""

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


def create_engine(
    url: str, *, pool_size: int | None = None, max_overflow: int | None = None, pool_timeout_sec: float | None = None
) -> AsyncEngine:
    """`pool_*` apply to server databases only (omit them for SQLite, whose pool takes no such options).
    Every API process opens its own pool: (uvicorn workers + arq workers) x (pool_size + max_overflow) must stay
    below Postgres `max_connections`."""
    pool: dict[str, int | float] = {}
    if pool_size is not None:
        pool["pool_size"] = pool_size
    if max_overflow is not None:
        pool["max_overflow"] = max_overflow
    if pool_timeout_sec is not None:
        pool["pool_timeout"] = pool_timeout_sec
    return create_async_engine(url, pool_pre_ping=True, **pool)


def create_session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)

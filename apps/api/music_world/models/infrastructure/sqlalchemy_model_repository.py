"""SQLAlchemy adapter of `ModelRepository` (table `model_assets`, migration `0008_model_assets`)."""

from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Uuid, delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import Mapped, mapped_column

from music_world.models.domain.model import ModelAsset
from music_world.shared.db import Base


class ModelAssetRow(Base):
    __tablename__ = "model_assets"

    id: Mapped[str] = mapped_column(String(34), primary_key=True)
    owner_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), index=True)
    name: Mapped[str] = mapped_column(String(40))
    license: Mapped[str] = mapped_column(String(16))
    author: Mapped[str | None] = mapped_column(String(80))
    size_bytes: Mapped[int] = mapped_column(Integer)
    triangles: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def _to_domain(row: ModelAssetRow) -> ModelAsset:
    created = row.created_at if row.created_at.tzinfo else row.created_at.replace(tzinfo=UTC)
    return ModelAsset(
        id=row.id,
        owner_id=str(row.owner_id),
        name=row.name,
        license=row.license,
        author=row.author,
        size_bytes=row.size_bytes,
        triangles=row.triangles,
        sha256=row.sha256,
        created_at=created,
    )


class SqlAlchemyModelRepository:
    def __init__(self, sessions: async_sessionmaker[AsyncSession]) -> None:
        self._sessions = sessions

    async def add(self, asset: ModelAsset) -> None:
        async with self._sessions() as session, session.begin():
            session.add(
                ModelAssetRow(
                    id=asset.id,
                    owner_id=asset.owner_id,
                    name=asset.name,
                    license=asset.license,
                    author=asset.author,
                    size_bytes=asset.size_bytes,
                    triangles=asset.triangles,
                    sha256=asset.sha256,
                    created_at=asset.created_at,
                )
            )

    async def get(self, asset_id: str) -> ModelAsset | None:
        async with self._sessions() as session:
            row = await session.get(ModelAssetRow, asset_id)
            return _to_domain(row) if row else None

    async def list_for_owner(self, owner_id: str) -> list[ModelAsset]:
        async with self._sessions() as session:
            rows = await session.scalars(
                select(ModelAssetRow)
                .where(ModelAssetRow.owner_id == owner_id)
                .order_by(ModelAssetRow.created_at.desc())
            )
            return [_to_domain(r) for r in rows]

    async def delete(self, asset_id: str, owner_id: str) -> bool:
        async with self._sessions() as session, session.begin():
            result = await session.execute(
                delete(ModelAssetRow).where(ModelAssetRow.id == asset_id, ModelAssetRow.owner_id == owner_id)
            )
            return bool(result.rowcount)  # type: ignore[attr-defined]

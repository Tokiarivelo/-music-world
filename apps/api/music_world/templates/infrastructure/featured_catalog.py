"""Launch templates shipped with the app (`featured/*.json`), validated like any submission at start-up."""

import json
from datetime import UTC, datetime
from pathlib import Path

from music_world.templates.application.ports import ThumbnailStore
from music_world.templates.application.validation import validated_document
from music_world.templates.domain.model import StoreTemplate, TemplateStatus

FEATURED_DIR = Path(__file__).parent / "featured"
THUMBNAIL_DIR = FEATURED_DIR / "thumbnails"  # one `<file stem>.webp` per launch template (web scripts)
THUMBNAIL_PREFIX = "featured/"  # keys under this prefix are read from `THUMBNAIL_DIR`, not from storage
THUMBNAIL_TYPE = "image/webp"
FEATURED_AUTHOR = "Music World"
FEATURED_OWNER = "00000000-0000-7000-8000-000000000000"
KIROWEEN_STORE_ID = "00000000-0000-7000-8000-000000000001"
NEMO_STORE_ID = "00000000-0000-7000-8000-000000000002"
AURORA_STORE_ID = "00000000-0000-7000-8000-000000000003"
LIVING_CITY_STORE_ID = "00000000-0000-7000-8000-000000000004"
ABYSSAL_STORE_ID = "00000000-0000-7000-8000-000000000005"
ENCHANTED_STORE_ID = "00000000-0000-7000-8000-000000000006"
HAUNTED_HOLLOW_STORE_ID = "00000000-0000-7000-8000-000000000007"
RUSTIC_VILLAGE_STORE_ID = "00000000-0000-7000-8000-000000000008"
NEW_YORK_STORE_ID = "00000000-0000-7000-8000-000000000009"
MEADOW_HAMLET_STORE_ID = "00000000-0000-7000-8000-00000000000a"
WALLED_DISTRICTS_STORE_ID = "00000000-0000-7000-8000-00000000000b"
HILL_CITADEL_STORE_ID = "00000000-0000-7000-8000-00000000000c"
STAR_BASTION_STORE_ID = "00000000-0000-7000-8000-00000000000d"
LAKE_ISLE_STORE_ID = "00000000-0000-7000-8000-00000000000e"
FEATURED_AT = datetime(2026, 11, 26, tzinfo=UTC)
# Store id → file. Fixed UUIDv7-shaped ids so links to a launch template never change.
FEATURED_FILES: dict[str, str] = {
    KIROWEEN_STORE_ID: "kiroween-pumpkin-night.json",  # Halloween launch template
    NEMO_STORE_ID: "nemo-reef.json",  # ocean launch template
    AURORA_STORE_ID: "aurora-night.json",  # northern lights launch template (staff style aurora)
    LIVING_CITY_STORE_ID: "living-city.json",  # trees, clouds, cars and planes (I8)
    ABYSSAL_STORE_ID: "abyssal-currents.json",  # ocean world whose notes ride sea currents (staff style current)
    ENCHANTED_STORE_ID: "enchanted-realm.json",  # fantasy world: castle, dragons, towers, mushrooms (I40)
    HAUNTED_HOLLOW_STORE_ID: "haunted-hollow.json",  # rich Halloween world with custom 3D recipes
    RUSTIC_VILLAGE_STORE_ID: "rustic-village.json",  # realistic Blender-modelled village
    NEW_YORK_STORE_ID: "new-york-skyline.json",  # living city with only authored, photo-based towers and the Statue of Liberty
    # One village per base plan (14-base-plans): the ground changes, the notes build the same kind of world on it.
    MEADOW_HAMLET_STORE_ID: "meadow-hamlet.json",  # plan hamlet: lanes, farms, fields
    WALLED_DISTRICTS_STORE_ID: "walled-districts.json",  # plan districts: two walls with gates
    HILL_CITADEL_STORE_ID: "hill-citadel.json",  # plan citadel: three walls, a keep, houses in rings
    STAR_BASTION_STORE_ID: "star-bastion.json",  # plan bastion: a star fort
    LAKE_ISLE_STORE_ID: "lake-isle.json",  # plan island: a town in a lake
}


def _thumbnail_key(name: str, directory: Path) -> str | None:
    """`featured/<stem>.webp` when the launch template ships a thumbnail next to its JSON file."""
    stem = Path(name).stem
    return f"{THUMBNAIL_PREFIX}{stem}.webp" if (directory / "thumbnails" / f"{stem}.webp").is_file() else None


class FileFeaturedCatalog:
    def __init__(self, files: dict[str, str] | None = None, directory: Path = FEATURED_DIR) -> None:
        self._templates = [
            StoreTemplate(
                id=store_id,
                owner_id=FEATURED_OWNER,
                template_id=str(doc["id"]),
                author_name=FEATURED_AUTHOR,
                status=TemplateStatus.PUBLISHED,
                document=doc,
                created_at=FEATURED_AT,
                published_at=FEATURED_AT,
                featured=True,
                thumbnail_key=(key := _thumbnail_key(name, directory)),
                thumbnail_type=THUMBNAIL_TYPE if key else None,
            )
            for store_id, name in (FEATURED_FILES if files is None else files).items()
            for doc in [validated_document(json.loads((directory / name).read_text()))]
        ]

    def all(self) -> list[StoreTemplate]:
        return list(self._templates)


class FeaturedThumbnailStore:
    """Serves the thumbnails of the launch templates from disk; every other key goes to the real thumbnail store."""

    def __init__(self, inner: ThumbnailStore, directory: Path = THUMBNAIL_DIR) -> None:
        self._inner, self._directory = inner, directory

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> None:
        await self._inner.put_bytes(key, data, content_type)

    async def get_bytes(self, key: str) -> bytes | None:
        if not key.startswith(THUMBNAIL_PREFIX):
            return await self._inner.get_bytes(key)
        path = self._directory / Path(key[len(THUMBNAIL_PREFIX) :]).name  # name only: no path traversal
        return path.read_bytes() if path.is_file() else None

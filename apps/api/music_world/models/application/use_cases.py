import hashlib
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

from music_world.models.application.ports import ModelConverter, ModelRepository, ModelStore
from music_world.models.domain import limits
from music_world.models.domain.errors import ModelError, ModelNotFoundError, ModelQuotaError, ModelUnsupportedError
from music_world.models.domain.formats import CONVERTED, ModelFormat, detect_format
from music_world.models.domain.glb import read_glb
from music_world.models.domain.glb_writer import write_glb
from music_world.models.domain.model import ModelAsset
from music_world.models.domain.optimise import OptimiseReport, optimise

_ID = re.compile(r"^a_[0-9a-f]{32}$")
_CONTENT_TYPE = "model/gltf-binary"


@dataclass(frozen=True)
class ImportCommand:
    owner_id: str
    data: bytes
    name: str
    license: str
    author: str | None
    filename: str = "model.glb"


@dataclass(frozen=True)
class Imported:
    asset: ModelAsset
    report: OptimiseReport


def check_metadata(name: str, license_id: str, author: str | None) -> tuple[str, str | None]:
    """The trimmed name and author, or a `ModelError` naming what is wrong."""
    name = name.strip()
    if not 1 <= len(name) <= limits.MAX_NAME_LENGTH:
        raise ModelError(f"the name must be 1 to {limits.MAX_NAME_LENGTH} characters")
    if license_id not in limits.LICENSES:
        raise ModelError(f"the licence must be one of {', '.join(limits.LICENSES)}")
    author = (author or "").strip() or None
    if author is not None and len(author) > 80:
        raise ModelError("the author must be at most 80 characters")
    if author is None and license_id not in limits.LICENSES_WITHOUT_AUTHOR:
        raise ModelError(f"the licence {license_id} needs the name of the author")
    return name, author


class ImportModel:
    def __init__(
        self,
        repo: ModelRepository,
        store: ModelStore,
        new_id: Callable[[], str],
        clock: Callable[[], datetime],
        converter: ModelConverter | None = None,
        allow_scripts: bool = False,
    ) -> None:
        self._repo, self._store, self._new_id, self._clock = repo, store, new_id, clock
        self._converter, self._allow_scripts = converter, allow_scripts

    async def execute(self, command: ImportCommand) -> Imported:
        name, author = check_metadata(command.name, command.license, command.author)
        mine = await self._repo.list_for_owner(command.owner_id)
        if len(mine) >= limits.MAX_MODELS_PER_USER:
            raise ModelQuotaError(f"at most {limits.MAX_MODELS_PER_USER} models per account: delete one first")
        data = command.data
        fmt = detect_format(data, command.filename)
        if fmt is None:
            raise ModelUnsupportedError(
                "the file must be a .glb, .fbx (binary), .obj, .usd, .blend or .py (Blender script) model"
            )
        if fmt is ModelFormat.PY and not self._allow_scripts:
            raise ModelUnsupportedError("Blender scripts (.py) are disabled on this server: export a .glb or .blend")
        if fmt in CONVERTED:
            if self._converter is None:
                raise ModelUnsupportedError(
                    f"{fmt.value.upper()} files cannot be converted on this server: export a .glb"
                )
            data = await self._converter.convert(data, fmt)  # a candidate: validated like an upload below
        parsed = read_glb(data)
        optimised, report = optimise(parsed)
        stored = write_glb(optimised)
        if sum(a.size_bytes for a in mine) + len(stored) > limits.MAX_BYTES_PER_USER:
            raise ModelQuotaError("the models of this account would take more than 20 MiB: delete one first")
        asset = ModelAsset(
            id=f"a_{self._new_id()}",
            owner_id=command.owner_id,
            name=name,
            license=command.license,
            author=author,
            size_bytes=len(stored),
            triangles=optimised.triangles,
            sha256=hashlib.sha256(stored).hexdigest(),
            created_at=self._clock(),
        )
        await self._store.put_bytes(asset.key, stored, _CONTENT_TYPE)
        await self._repo.add(asset)
        return Imported(asset, report)


class ListModels:
    def __init__(self, repo: ModelRepository) -> None:
        self._repo = repo

    async def execute(self, owner_id: str) -> list[ModelAsset]:
        return await self._repo.list_for_owner(owner_id)


class GetModelFile:
    """The stored GLB of a model; public (a published template references it), immutable."""

    def __init__(self, repo: ModelRepository, store: ModelStore) -> None:
        self._repo, self._store = repo, store

    async def execute(self, asset_id: str) -> tuple[ModelAsset, bytes]:
        if not _ID.match(asset_id):
            raise ModelNotFoundError(f"model {asset_id} not found")
        asset = await self._repo.get(asset_id)
        data = await self._store.get_bytes(asset.key) if asset else None
        if asset is None or data is None:
            raise ModelNotFoundError(f"model {asset_id} not found")
        return asset, data


class DeleteModel:
    def __init__(self, repo: ModelRepository) -> None:
        self._repo = repo

    async def execute(self, asset_id: str, owner_id: str) -> None:
        if not _ID.match(asset_id) or not await self._repo.delete(asset_id, owner_id):
            raise ModelNotFoundError(f"model {asset_id} not found")

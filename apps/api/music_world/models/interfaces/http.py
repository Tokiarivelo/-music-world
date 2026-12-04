"""`/api/models`: import, list, serve and delete imported 3D models (docs/decisions/003-model-import.md)."""

from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Path, Request, Response, UploadFile, status

from music_world.models.application.use_cases import ImportCommand
from music_world.models.domain import limits
from music_world.models.domain.errors import ModelTooLargeError
from music_world.models.domain.model import ModelAsset
from music_world.schemas.base import ContractModel
from music_world.shared.auth import SignedInCaller
from music_world.shared.container import ModelServices
from music_world.shared.errors import RateLimitedError
from music_world.shared.http import ERROR_RESPONSES

router = APIRouter(prefix="/api/models", tags=["models"])
_CHUNK = 64 * 1024


def _services(request: Request) -> ModelServices:
    services: ModelServices = request.app.state.container.models
    return services


Services = Annotated[ModelServices, Depends(_services)]


class ModelAssetOut(ContractModel):
    id: str
    name: str
    license: str
    author: str | None
    size_bytes: int
    triangles: int
    created_at: datetime
    url: str


class OptimiseReportOut(ContractModel):
    triangles_before: int
    triangles_after: int
    vertices_before: int
    vertices_after: int
    bytes_after: int
    simplified: bool


class ImportedModelOut(ContractModel):
    model: ModelAssetOut
    report: OptimiseReportOut


def _out(asset: ModelAsset) -> ModelAssetOut:
    return ModelAssetOut(
        id=asset.id,
        name=asset.name,
        license=asset.license,
        author=asset.author,
        size_bytes=asset.size_bytes,
        triangles=asset.triangles,
        created_at=asset.created_at,
        url=f"/api/models/{asset.id}.glb",
    )


_AUTH: dict[int | str, dict[str, Any]] = {c: ERROR_RESPONSES[c] for c in (401, 403)}


async def _read_limited(upload: UploadFile) -> bytes:
    data = bytearray()
    while chunk := await upload.read(_CHUNK):
        data.extend(chunk)
        if len(data) > limits.MAX_FILE_BYTES:
            raise ModelTooLargeError(f"the file is over {limits.MAX_FILE_BYTES // 1024 // 1024} MiB")
    return bytes(data)


@router.post(
    "",
    response_model=ImportedModelOut,
    status_code=status.HTTP_201_CREATED,
    summary="Import a GLB: validated, optimised to the triangle budget and stored; returns the before / after report",
    responses={**_AUTH, 409: ERROR_RESPONSES[409], 413: ERROR_RESPONSES[413], 415: ERROR_RESPONSES[415]}
    | {422: ERROR_RESPONSES[422], 429: ERROR_RESPONSES[429]},
)
async def import_model(
    services: Services,
    caller: SignedInCaller,
    file: Annotated[
        UploadFile,
        File(
            description=(
                "A .glb, or an .fbx (binary), .obj, .usd, .blend or .py (Blender script, when enabled) "
                "the server can convert; at most 2 MiB"
            )
        ),
    ],
    name: Annotated[str, Form(max_length=80)],
    license: Annotated[str, Form(max_length=16)],  # noqa: A002 - the wire name
    author: Annotated[str | None, Form(max_length=120)] = None,
) -> ImportedModelOut:
    if not await services.limiter.allow(caller.rate_key):
        raise RateLimitedError("too many imports, try again later")
    data = await _read_limited(file)
    done = await services.import_model.execute(
        ImportCommand(
            owner_id=caller.user_id or "",
            data=data,
            name=name,
            license=license,
            author=author,
            filename=file.filename or "",
        )
    )
    r = done.report
    return ImportedModelOut(
        model=_out(done.asset),
        report=OptimiseReportOut(
            triangles_before=r.triangles_before,
            triangles_after=r.triangles_after,
            vertices_before=r.vertices_before,
            vertices_after=r.vertices_after,
            bytes_after=r.bytes_after,
            simplified=r.simplified,
        ),
    )


@router.get(
    "", response_model=list[ModelAssetOut], summary="The caller's imported models, newest first", responses=_AUTH
)
async def list_models(services: Services, caller: SignedInCaller) -> list[ModelAssetOut]:
    return [_out(a) for a in await services.list_models.execute(caller.user_id or "")]


@router.get(
    "/{asset_file}",
    summary="The stored GLB of a model (public: a published template references it); immutable",
    response_class=Response,
    responses={404: ERROR_RESPONSES[404], 200: {"content": {"model/gltf-binary": {}}}},
)
async def get_model_file(services: Services, asset_file: Annotated[str, Path(max_length=40)]) -> Response:
    asset_id = asset_file.removesuffix(".glb")
    _, data = await services.get_file.execute(asset_id)
    return Response(
        content=data,
        media_type="model/gltf-binary",
        headers={"Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"},
    )


@router.delete(
    "/{asset_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete one of the caller's models (404 for anyone else's)",
    responses={**_AUTH, 404: ERROR_RESPONSES[404]},
)
async def delete_model(
    services: Services, caller: SignedInCaller, asset_id: Annotated[str, Path(max_length=40)]
) -> Response:
    await services.delete.execute(asset_id, caller.user_id or "")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

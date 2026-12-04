"""The public song catalog (`GET /api/songs`): the seeded songs that may be shown to everybody (`is_public`)."""

from fastapi import APIRouter, Request

from music_world.projects.infrastructure.sqlalchemy_song_repository import Song
from music_world.schemas.base import ContractModel

router = APIRouter(prefix="/api/songs", tags=["songs"])


class CatalogSong(ContractModel):
    """One catalog song: what the library shows and the project that holds its analysis (`/play/<projectId>`)."""

    slug: str
    title: str
    artist: str
    license: str
    source_url: str | None
    project_id: str
    duration_sec: float
    key: str | None
    tempo_bpm: float | None


def _to_contract(song: Song) -> CatalogSong | None:
    if song.project_id is None:  # not analysed yet: nothing to play
        return None
    return CatalogSong(
        slug=song.slug,
        title=song.title,
        artist=song.artist,
        license=song.license,
        source_url=song.source_url,
        project_id=song.project_id,
        duration_sec=song.duration_sec,
        key=song.musical_key,
        tempo_bpm=song.tempo_bpm,
    )


@router.get("", response_model=list[CatalogSong], response_model_by_alias=True)
async def list_songs(request: Request) -> list[CatalogSong]:
    repo = request.app.state.container.songs
    if repo is None:
        return []
    songs = [_to_contract(s) for s in await repo.list_public()]
    return [s for s in songs if s is not None]

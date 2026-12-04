from datetime import UTC, datetime

from music_world.projects.infrastructure.sqlalchemy_song_repository import Song
from music_world.projects.interfaces.songs_http import _to_contract


def _song(project_id: str | None) -> Song:
    return Song(
        id="s1", slug="a-song", title="A Song", artist="An Artist", license="Public domain", source_url=None,
        is_public=True, audio_hash="sha256:x", audio_key="k", audio_format="mp3", duration_sec=12.5,
        project_id=project_id, musical_key="C major", tempo_bpm=100.0, note_count=10, pipeline_version="v",
        created_at=datetime(2026, 1, 1, tzinfo=UTC),
    )  # fmt: skip


def test_an_analysed_song_is_listed_with_its_project() -> None:
    contract = _to_contract(_song("p1"))
    assert contract is not None
    assert contract.model_dump(by_alias=True)["projectId"] == "p1"


def test_a_song_without_a_project_is_not_listed() -> None:
    assert _to_contract(_song(None)) is None

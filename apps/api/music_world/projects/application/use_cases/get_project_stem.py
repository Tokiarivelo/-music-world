from dataclasses import dataclass

from music_world.projects.application.ports import AudioStore, ProjectRepository
from music_world.projects.domain.errors import ProjectNotFoundError

# The separated stems the analysis keeps in object storage (`stems/<hex>/<stem>.flac`, written by the analysis stage).
STEM_NAMES = ("drums", "bass", "vocals", "other")
STEM_CONTENT_TYPE = "audio/flac"


@dataclass(frozen=True)
class ProjectStemFile:
    data: bytes
    content_type: str


class GetProjectStem:
    """One separated stem of a project, so the player can mute a part of the song (drums, bass, voice, other)."""

    def __init__(self, repo: ProjectRepository, store: AudioStore) -> None:
        self._repo, self._store = repo, store

    async def execute(self, project_id: str, stem: str) -> ProjectStemFile:
        project = await self._repo.get(project_id)
        if project is None or stem not in STEM_NAMES:
            raise ProjectNotFoundError(f"project {project_id} has no stem {stem}")
        key = f"stems/{project.audio_hash.removeprefix('sha256:')}/{stem}.flac"
        data = await self._store.get_bytes(key)
        if data is None:
            raise ProjectNotFoundError(f"project {project_id} has no stem {stem}")
        return ProjectStemFile(data, STEM_CONTENT_TYPE)

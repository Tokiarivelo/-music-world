import asyncio
import hashlib
import json
import tempfile
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from pathlib import Path

from music_world.projects.application.ports import (
    AnalysisLoad,
    AnalysisLookup,
    AudioProbe,
    AudioStore,
    Clock,
    IdGenerator,
    ProjectRepository,
)
from music_world.projects.application.use_cases.enqueue_job import EnqueueJob
from music_world.projects.domain.errors import QueueFullError, TooManyActiveJobsError
from music_world.projects.domain.job import Job
from music_world.projects.domain.job_kinds import ANALYZE_PROJECT_JOB_KIND
from music_world.projects.domain.project import (
    CONTENT_TYPES,
    SNIFF_BYTES,
    Project,
    check_audio_duration,
    check_audio_size,
    decode_lrc,
    sniff_audio_format,
)

_HASH_CHUNK = 1024 * 1024
IN_FLIGHT_WINDOW = timedelta(minutes=45)  # 3 tries x the 15 minute job timeout


@dataclass(frozen=True)
class CreatedProject:
    project: Project
    job: Job | None  # None when the analysis was already cached (requirement 1.4)


def _read_header_and_hash(path: Path) -> tuple[bytes, str, int]:
    digest, size = hashlib.sha256(), 0
    with path.open("rb") as f:
        header = f.read(SNIFF_BYTES)
        digest.update(header)
        size += len(header)
        while chunk := f.read(_HASH_CHUNK):
            digest.update(chunk)
            size += len(chunk)
    return header, f"sha256:{digest.hexdigest()}", size


class CreateProject:
    """Upload → checks (content sniffing, size, duration) → store audio → reuse the cached analysis or enqueue one."""

    def __init__(
        self,
        repo: ProjectRepository,
        store: AudioStore,
        probe: AudioProbe,
        analyses: AnalysisLookup,
        enqueue_job: EnqueueJob,
        new_id: IdGenerator,
        clock: Clock,
        *,
        load: AnalysisLoad | None = None,
        max_active_per_user: int = 0,
        max_queue_depth: int = 0,
    ) -> None:
        self._repo, self._store, self._probe, self._analyses = repo, store, probe, analyses
        self._enqueue_job, self._new_id, self._clock = enqueue_job, new_id, clock
        self._load, self._max_active_per_user = load, max_active_per_user  # 0 = no per-user cap
        self._max_queue_depth = max_queue_depth  # 0 = unbounded queue

    async def execute(
        self, audio_path: Path, lrc: bytes | None = None, owner_id: str | None = None, file_name: str | None = None
    ) -> CreatedProject:
        header, audio_hash, size = await asyncio.to_thread(_read_header_and_hash, audio_path)
        check_audio_size(size)
        audio_format = sniff_audio_format(header)
        lrc_text = decode_lrc(lrc) if lrc is not None else None
        duration = await self._probe.duration(audio_path)
        check_audio_duration(duration)

        # Content-addressed key: not guessable without the file, and the same song is stored once.
        audio_key = f"audio/{audio_hash.removeprefix('sha256:')}.{audio_format}"
        await self._store.put_file(audio_key, audio_path, CONTENT_TYPES[audio_format])

        if file_name:
            await self._save_name_hint(audio_hash, file_name)
        project = Project(
            id=self._new_id(),
            audio_hash=audio_hash,
            audio_key=audio_key,
            audio_format=audio_format,
            duration_sec=duration,
            lrc_text=lrc_text,
            job_id=None,
            created_at=self._clock(),
            owner_id=owner_id,
        )
        if await self._analyses.exists(audio_hash):
            await self._repo.add(project)
            return CreatedProject(project, None)
        since = self._clock() - IN_FLIGHT_WINDOW
        shared = await self._load.in_flight_for_audio(audio_hash, since) if self._load else None
        if shared is not None:  # the same song is already being analysed: wait for that run, do not start another
            project = replace(project, job_id=shared.id)
            await self._repo.add(project)
            return CreatedProject(project, shared)
        await self._check_load(owner_id, since)
        await self._repo.add(project)  # persisted before the job is enqueued, so the worker always finds it
        job = await self._enqueue_job.execute(ANALYZE_PROJECT_JOB_KIND, subject_id=project.id)
        project = replace(project, job_id=job.id)
        await self._repo.save(project)
        return CreatedProject(project, job)

    async def _check_load(self, owner_id: str | None, since: datetime) -> None:
        if self._load is None:
            return
        if self._max_queue_depth and await self._load.queue_depth(since) >= self._max_queue_depth:
            raise QueueFullError("the analysis queue is full, try again in a few minutes")
        if (
            self._max_active_per_user
            and owner_id is not None
            and await self._load.active_for_owner(owner_id, since) >= self._max_active_per_user
        ):
            raise TooManyActiveJobsError("too many songs are being analysed, wait for one to finish")

    async def _save_name_hint(self, audio_hash: str, file_name: str) -> None:
        """The uploaded file's name, kept next to the work files: the lyrics lookup guesses artist and title from it
        when the file has no tags (key format shared with the analysis context's `work/<hash>/` folder)."""
        key = f"work/{audio_hash.removeprefix('sha256:')}/name-hint.json"
        with tempfile.TemporaryDirectory(prefix="mw-name-") as tmp:
            path = Path(tmp) / "name-hint.json"
            path.write_text(json.dumps({"name": file_name[:300]}), encoding="utf-8")
            await self._store.put_file(key, path, "application/json")

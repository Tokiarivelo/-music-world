"""In-memory fakes of the ports, shared by tests."""

import io
import math
import struct
import wave
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

from music_world.accounts.domain.model import Session, User
from music_world.models.domain.model import ModelAsset
from music_world.projects.domain.job import Job
from music_world.projects.domain.job_kinds import ANALYZE_PROJECT_JOB_KIND
from music_world.projects.domain.project import Project
from music_world.schemas.analysis import AnalysisResult
from music_world.system.application.ports import CheckStatus
from music_world.templates.domain.model import (
    HiddenTemplate,
    ModerationAction,
    PageCursor,
    StoreTemplate,
    TemplateReport,
    TemplateStatus,
)


class FakeClock:
    def __init__(self) -> None:
        self.now = datetime(2026, 11, 23, 10, 0, tzinfo=UTC)

    def __call__(self) -> datetime:
        self.now += timedelta(seconds=1)
        return self.now


class SequentialIds:
    def __init__(self) -> None:
        self.n = 0

    def __call__(self) -> str:
        self.n += 1
        return f"00000000-0000-7000-8000-{self.n:012d}"


class InMemoryJobRepository:
    def __init__(self) -> None:
        self.jobs: dict[str, Job] = {}
        self.saves = 0

    async def add(self, job: Job) -> None:
        self.jobs[job.id] = replace(job)

    async def get(self, job_id: str) -> Job | None:
        job = self.jobs.get(job_id)
        return replace(job) if job else None

    async def save(self, job: Job) -> None:
        self.saves += 1
        self.jobs[job.id] = replace(job)


class RecordingQueue:
    def __init__(self) -> None:
        self.enqueued: list[str] = []
        self.light: list[str] = []

    async def enqueue(self, job_id: str, *, light: bool = False) -> None:
        self.enqueued.append(job_id)
        if light:
            self.light.append(job_id)


class StaticProbe:
    def __init__(self, result: CheckStatus | Exception) -> None:
        self.result = result

    async def check(self) -> CheckStatus:
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class InMemoryProjectRepository:
    def __init__(self) -> None:
        self.projects: dict[str, Project] = {}

    async def add(self, project: Project) -> None:
        self.projects[project.id] = project

    async def get(self, project_id: str) -> Project | None:
        return self.projects.get(project_id)

    async def save(self, project: Project) -> None:
        self.projects[project.id] = project


class FakeAudioProbe:
    def __init__(self, duration: float | Exception = 10.0) -> None:
        self.result = duration

    async def duration(self, path: Path) -> float:
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class InMemoryObjectStore:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}

    async def put_file(self, key: str, path: Path, content_type: str) -> None:
        self.objects[key] = path.read_bytes()

    async def put_bytes(self, key: str, data: bytes, content_type: str) -> None:
        self.objects[key] = data

    async def get_bytes(self, key: str) -> bytes | None:
        return self.objects.get(key)

    async def get_file(self, key: str, dest: Path) -> bool:
        if key not in self.objects:
            return False
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(self.objects[key])
        return True

    async def exists(self, key: str) -> bool:
        return key in self.objects


class InMemoryAnalysisRepository:
    def __init__(self) -> None:
        self.results: dict[str, AnalysisResult] = {}

    async def exists(self, audio_hash: str) -> bool:
        return audio_hash in self.results

    async def get(self, audio_hash: str) -> AnalysisResult | None:
        return self.results.get(audio_hash)

    async def save(self, result: AnalysisResult) -> None:
        self.results[result.audio_hash] = result


def wav_bytes(seconds: float = 0.5, sample_rate: int = 8000, freq: float = 440.0) -> bytes:
    """A tiny mono 16-bit sine WAV (synthesized, so royalty-free)."""
    frames = int(seconds * sample_rate)
    samples = (int(12000 * math.sin(2 * math.pi * freq * i / sample_rate)) for i in range(frames))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        w.writeframes(b"".join(struct.pack("<h", s) for s in samples))
    return buf.getvalue()


class InMemoryUserRepository:
    def __init__(self) -> None:
        self.users: dict[str, User] = {}

    async def get(self, user_id: str) -> User | None:
        return self.users.get(user_id)

    async def get_by_email(self, email: str) -> User | None:
        return next((u for u in self.users.values() if u.email == email), None)

    async def add(self, user: User) -> None:
        self.users[user.id] = user

    async def rename(self, user_id: str, display_name: str) -> None:
        if user_id in self.users:
            self.users[user_id] = replace(self.users[user_id], display_name=display_name)


class InMemorySessionRepository:
    def __init__(self) -> None:
        self.sessions: dict[str, Session] = {}

    async def add(self, session: Session) -> None:
        self.sessions[session.token_hash] = session

    async def get(self, token_hash: str) -> Session | None:
        return self.sessions.get(token_hash)

    async def delete(self, token_hash: str) -> None:
        self.sessions.pop(token_hash, None)


class InMemoryStoreTemplateRepository:
    def __init__(self) -> None:
        self.templates: dict[str, StoreTemplate] = {}
        self.last_reported: dict[str, datetime] = {}

    async def add(self, template: StoreTemplate) -> None:
        self.templates[template.id] = template

    async def get(self, template_id: str) -> StoreTemplate | None:
        return self.templates.get(template_id)

    async def save(self, template: StoreTemplate) -> None:
        self.templates[template.id] = template

    async def delete(self, template_id: str) -> None:
        self.templates.pop(template_id, None)

    async def list_published(self, after: PageCursor | None, limit: int) -> list[StoreTemplate]:
        rows = sorted(
            (t for t in self.templates.values() if t.status is TemplateStatus.PUBLISHED and t.published_at),
            key=lambda t: (t.published_at, t.id),
            reverse=True,
        )
        if after is not None:
            rows = [t for t in rows if (t.published_at, t.id) < (after.published_at, after.id)]
        return rows[:limit]

    async def list_by_owner(self, owner_id: str, limit: int) -> list[StoreTemplate]:
        rows = [t for t in self.templates.values() if t.owner_id == owner_id]
        return sorted(rows, key=lambda t: t.created_at, reverse=True)[:limit]

    async def list_hidden(self, after: PageCursor | None, limit: int) -> list[HiddenTemplate]:
        rows = [
            HiddenTemplate(t, self.last_reported.get(t.id, t.created_at))
            for t in self.templates.values()
            if t.status is TemplateStatus.HIDDEN
        ]
        rows.sort(key=lambda h: (h.last_reported_at, h.template.id), reverse=True)
        if after is not None:
            rows = [h for h in rows if (h.last_reported_at, h.template.id) < (after.published_at, after.id)]
        return rows[:limit]


class InMemoryReportRepository:
    def __init__(self) -> None:
        self.reports: dict[tuple[str, str], TemplateReport] = {}

    async def add(self, report: TemplateReport) -> bool:
        key = (report.template_id, report.user_id)
        if key in self.reports:
            return False
        self.reports[key] = report
        return True

    async def count(self, template_id: str, since: datetime | None = None) -> int:
        return sum(
            1 for (t, _), r in self.reports.items() if t == template_id and (since is None or r.created_at >= since)
        )

    async def reasons(self, template_id: str) -> list[str]:
        rows = sorted((r for (t, _), r in self.reports.items() if t == template_id), key=lambda r: r.created_at)
        return [r.reason for r in reversed(rows)]

    async def delete_for(self, template_id: str) -> None:
        for key in [k for k in self.reports if k[0] == template_id]:
            del self.reports[key]


class InMemoryModerationAudit:
    def __init__(self) -> None:
        self.actions: list[ModerationAction] = []

    async def record(self, action: ModerationAction) -> None:
        self.actions.append(action)


class InMemoryModelRepository:
    def __init__(self) -> None:
        self.items: dict[str, ModelAsset] = {}

    async def add(self, asset: ModelAsset) -> None:
        self.items[asset.id] = asset

    async def get(self, asset_id: str) -> ModelAsset | None:
        return self.items.get(asset_id)

    async def list_for_owner(self, owner_id: str) -> list[ModelAsset]:
        return sorted(
            (a for a in self.items.values() if a.owner_id == owner_id), key=lambda a: a.created_at, reverse=True
        )

    async def delete(self, asset_id: str, owner_id: str) -> bool:
        asset = self.items.get(asset_id)
        if asset is None or asset.owner_id != owner_id:
            return False
        del self.items[asset_id]
        return True


class InMemoryAnalysisLoad:
    """Same contract as `SqlAlchemyAnalysisLoad`, computed from the in-memory repositories."""

    def __init__(self, projects: InMemoryProjectRepository, jobs: InMemoryJobRepository) -> None:
        self._projects, self._jobs = projects, jobs

    def _unfinished(self, since: datetime) -> list[tuple[Project, Job]]:
        pairs = [(p, self._jobs.jobs.get(p.job_id or "")) for p in self._projects.projects.values()]
        return [
            (p, j)
            for p, j in pairs
            if j is not None and not j.is_finished and j.kind == ANALYZE_PROJECT_JOB_KIND and j.updated_at >= since
        ]

    async def in_flight_for_audio(self, audio_hash: str, since: datetime) -> Job | None:
        found = [j for p, j in self._unfinished(since) if p.audio_hash == audio_hash]
        return replace(min(found, key=lambda j: j.created_at)) if found else None

    async def queue_depth(self, since: datetime) -> int:
        return len({j.id for _, j in self._unfinished(since)})

    async def jobs_ahead(self, job: Job, since: datetime) -> int:
        return len({j.id for _, j in self._unfinished(since) if j.created_at < job.created_at})

    async def active_for_owner(self, owner_id: str, since: datetime) -> int:
        return len({j.id for p, j in self._unfinished(since) if p.owner_id == owner_id})

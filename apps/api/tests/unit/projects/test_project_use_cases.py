import hashlib
from pathlib import Path

import pytest

from music_world.projects.application.use_cases.create_project import CreateProject
from music_world.projects.application.use_cases.enqueue_job import EnqueueJob
from music_world.projects.application.use_cases.get_project import GetProject
from music_world.projects.domain.errors import (
    AudioFormatUnsupportedError,
    AudioTooLongError,
    AudioUnreadableError,
    ProjectNotFoundError,
    QueueFullError,
    TooManyActiveJobsError,
)
from music_world.projects.domain.job_kinds import ANALYZE_PROJECT_JOB_KIND
from music_world.projects.domain.project import ProjectStatus
from tests.fakes import (
    FakeAudioProbe,
    FakeClock,
    InMemoryAnalysisLoad,
    InMemoryAnalysisRepository,
    InMemoryJobRepository,
    InMemoryObjectStore,
    InMemoryProjectRepository,
    RecordingQueue,
    SequentialIds,
    wav_bytes,
)
from tests.unit.test_analysis_schema import _base


class World:
    def __init__(
        self, probe: FakeAudioProbe | None = None, max_active_per_user: int = 0, max_queue_depth: int = 0
    ) -> None:
        self.jobs, self.queue, self.projects = InMemoryJobRepository(), RecordingQueue(), InMemoryProjectRepository()
        self.store, self.analyses, clock, ids = (
            InMemoryObjectStore(),
            InMemoryAnalysisRepository(),
            FakeClock(),
            SequentialIds(),
        )
        enqueue = EnqueueJob(self.jobs, self.queue, {ANALYZE_PROJECT_JOB_KIND}, ids, clock)
        self.create = CreateProject(
            self.projects,
            self.store,
            probe or FakeAudioProbe(),
            self.analyses,
            enqueue,
            ids,
            clock,
            load=InMemoryAnalysisLoad(self.projects, self.jobs),
            max_active_per_user=max_active_per_user,
            max_queue_depth=max_queue_depth,
        )
        self.get = GetProject(self.projects, self.jobs, self.analyses)


@pytest.fixture
def song(tmp_path: Path) -> Path:
    path = tmp_path / "song"
    path.write_bytes(wav_bytes())
    return path


async def test_new_audio_is_stored_and_an_analysis_job_is_enqueued(song: Path) -> None:
    w = World()
    created = await w.create.execute(song, b"[00:01.00]hi")
    digest = hashlib.sha256(song.read_bytes()).hexdigest()
    p = created.project
    assert p.audio_hash == f"sha256:{digest}" and p.audio_key == f"audio/{digest}.wav"
    assert w.store.objects[p.audio_key] == song.read_bytes()
    assert created.job is not None and created.job.kind == ANALYZE_PROJECT_JOB_KIND
    assert created.job.subject_id == p.id and p.job_id == created.job.id
    assert w.queue.enqueued == [created.job.id]
    assert w.projects.projects[p.id] == p and p.lrc_text == "[00:01.00]hi"
    view = await w.get.execute(p.id)
    assert view.status is ProjectStatus.ANALYZING and view.job == created.job


async def test_same_audio_hash_reuses_the_cached_analysis(song: Path) -> None:
    w = World()
    digest = hashlib.sha256(song.read_bytes()).hexdigest()
    from music_world.schemas.analysis import AnalysisResult

    await w.analyses.save(AnalysisResult.model_validate({**_base(), "audioHash": f"sha256:{digest}"}))
    created = await w.create.execute(song)
    assert created.job is None and w.queue.enqueued == []
    assert (await w.get.execute(created.project.id)).status is ProjectStatus.READY


async def test_failed_job_makes_the_project_failed(song: Path) -> None:
    w = World()
    created = await w.create.execute(song)
    assert created.job is not None
    job = await w.jobs.get(created.job.id)
    assert job is not None
    job.fail("STAGE_FAILED", job.created_at)
    await w.jobs.save(job)
    assert (await w.get.execute(created.project.id)).status is ProjectStatus.FAILED


@pytest.mark.parametrize(
    ("content", "probe", "error"),
    [
        (b"OggS" + b"\x00" * 100, FakeAudioProbe(), AudioFormatUnsupportedError),
        (wav_bytes(), FakeAudioProbe(1801.0), AudioTooLongError),
        (wav_bytes(), FakeAudioProbe(AudioUnreadableError("bad")), AudioUnreadableError),
    ],
)
async def test_rejected_uploads_store_nothing(
    tmp_path: Path, content: bytes, probe: FakeAudioProbe, error: type[Exception]
) -> None:
    w = World(probe)
    path = tmp_path / "upload"
    path.write_bytes(content)
    with pytest.raises(error):
        await w.create.execute(path)
    assert w.store.objects == {} and w.projects.projects == {} and w.queue.enqueued == []


async def test_unknown_project_is_not_found() -> None:
    with pytest.raises(ProjectNotFoundError):
        await World().get.execute("00000000-0000-7000-8000-000000000999")


async def test_same_song_uploaded_while_being_analysed_joins_the_running_job(song: Path) -> None:
    w = World()
    first = await w.create.execute(song, owner_id="u1")
    second = await w.create.execute(song, owner_id="u2")
    assert first.job is not None and second.job is not None
    assert second.job.id == first.job.id and second.project.job_id == first.job.id
    assert second.project.id != first.project.id and w.queue.enqueued == [first.job.id]


async def test_a_finished_or_failed_job_is_not_joined(song: Path) -> None:
    w = World()
    first = await w.create.execute(song)
    assert first.job is not None
    job = await w.jobs.get(first.job.id)
    assert job is not None
    job.fail("STAGE_FAILED", job.created_at)
    await w.jobs.save(job)
    second = await w.create.execute(song)
    assert second.job is not None and second.job.id != first.job.id


async def test_a_user_cannot_hold_more_active_analyses_than_the_cap(tmp_path: Path) -> None:
    w = World(max_active_per_user=2)
    songs = []
    for freq in (330.0, 440.0, 550.0):
        path = tmp_path / f"song-{int(freq)}"
        path.write_bytes(wav_bytes(freq=freq))
        songs.append(path)
    await w.create.execute(songs[0], owner_id="u1")
    await w.create.execute(songs[1], owner_id="u1")
    with pytest.raises(TooManyActiveJobsError):
        await w.create.execute(songs[2], owner_id="u1")
    other = await w.create.execute(songs[2], owner_id="u2")  # another user is not affected
    joined = await w.create.execute(songs[0], owner_id="u1")  # joining a running analysis adds no load
    assert other.job is not None and joined.job is not None


async def test_the_cap_does_not_apply_to_anonymous_uploads_or_when_disabled(song: Path, tmp_path: Path) -> None:
    w = World(max_active_per_user=1)
    other = tmp_path / "other"
    other.write_bytes(wav_bytes(freq=660.0))
    await w.create.execute(song)
    assert (await w.create.execute(other)).job is not None


async def test_a_queued_job_reports_how_many_analyses_are_ahead(tmp_path: Path) -> None:
    w = World()
    clock = FakeClock()
    get = GetProject(w.projects, w.jobs, w.analyses, InMemoryAnalysisLoad(w.projects, w.jobs), clock)
    created = []
    for freq in (330.0, 440.0, 550.0):
        path = tmp_path / f"s{int(freq)}"
        path.write_bytes(wav_bytes(freq=freq))
        created.append(await w.create.execute(path))
    positions = [(await get.execute(c.project.id)).job for c in created]
    assert [j.queue_position for j in positions if j] == [0, 1, 2]
    job = await w.jobs.get(created[2].job.id) if created[2].job else None
    assert job is not None
    job.start(job.created_at)
    await w.jobs.save(job)
    running = (await get.execute(created[2].project.id)).job
    assert running is not None and running.queue_position is None


async def test_a_full_queue_refuses_new_songs_but_not_cached_or_shared_ones(tmp_path: Path) -> None:
    w = World(max_queue_depth=2)
    paths = []
    for freq in (330.0, 440.0, 550.0):
        path = tmp_path / f"q{int(freq)}"
        path.write_bytes(wav_bytes(freq=freq))
        paths.append(path)
    await w.create.execute(paths[0], owner_id="u1")
    await w.create.execute(paths[1], owner_id="u2")
    with pytest.raises(QueueFullError):
        await w.create.execute(paths[2], owner_id="u3")
    shared = await w.create.execute(paths[0], owner_id="u3")  # joins the running analysis: no extra load
    assert shared.job is not None

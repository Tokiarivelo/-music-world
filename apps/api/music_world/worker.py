"""arq worker. Run: `arq music_world.worker.WorkerSettings`."""

import os
from typing import Any, ClassVar

from arq import cron
from arq.connections import RedisSettings

from music_world.analysis.infrastructure.demucs_separator import unload_idle_model
from music_world.projects.interfaces.jobs import run_job
from music_world.shared.container import build_container
from music_world.shared.logging import configure_logging
from music_world.shared.settings import get_settings

JOB_TIMEOUT_SECONDS = 15 * 60


async def startup(ctx: dict[str, Any]) -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    ctx["container"] = build_container(settings, with_analysis=True)


async def startup_light(ctx: dict[str, Any]) -> None:
    settings = get_settings()
    configure_logging(settings.log_level)
    ctx["container"] = build_container(settings, with_analysis=True, light_only=True)


async def release_idle_memory(ctx: dict[str, Any]) -> None:
    """Every minute: unload the Demucs model of an idle worker (~1 GB back to the server)."""
    unload_idle_model()


async def shutdown(ctx: dict[str, Any]) -> None:
    await ctx["container"].close()


class WorkerSettings:
    functions: ClassVar[list[Any]] = [run_job]
    cron_jobs: ClassVar[list[Any]] = [cron(release_idle_memory, second=0, run_at_startup=False)]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().redis_url)
    job_timeout = JOB_TIMEOUT_SECONDS
    # Demucs and Basic Pitch already use every core (torch / onnxruntime threads) and ~2 GB RAM per job:
    # one analysis job per 4 cores.
    max_jobs = max(1, (os.cpu_count() or 1) // 4)
    max_tries = 3


class LightWorkerSettings:
    """Short jobs (lyrics search) on their own queue: `arq music_world.worker.LightWorkerSettings`.
    Needs `LIGHT_QUEUE_NAME` on the api and on this worker; loads no torch model."""

    functions: ClassVar[list[Any]] = [run_job]
    on_startup = startup_light
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(get_settings().redis_url)
    queue_name = get_settings().light_queue_name or "arq:queue"
    job_timeout = JOB_TIMEOUT_SECONDS
    max_jobs = 2
    max_tries = 3

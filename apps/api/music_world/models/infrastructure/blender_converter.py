"""Converts FBX, OBJ, USD, .blend files and Blender scripts to GLB with headless Blender, in a sandbox.

See docs/decisions/003-model-import.md and 005-blend-and-script-import.md.

Blender stays an external tool (GPL, never linked or shipped): the API only runs the binary. The run is jailed with
bubblewrap (no network, no host files but a read-only system and one scratch directory), limited in memory, CPU time and
output size, and killed after a timeout. If the sandbox is not available nothing is run. The GLB that comes
back is only a candidate: the caller validates and rebuilds it like any uploaded GLB.
"""

import asyncio
import contextlib
import resource
import shutil
import tempfile
from pathlib import Path

from music_world.models.domain.errors import ModelError, ModelUnsupportedError
from music_world.models.domain.formats import ModelFormat

SCRIPT = Path(__file__).with_name("blender_convert.py")
MAX_OUTPUT_BYTES = 32 * 1024 * 1024
MEMORY_LIMIT = 3 * 1024**3
MAX_FILE_WRITE = 128 * 1024 * 1024
_SYSTEM_LINKS = (("usr/lib", "/lib"), ("usr/lib64", "/lib64"), ("usr/bin", "/bin"), ("usr/sbin", "/sbin"))


def _limits(cpu_seconds: int) -> None:
    resource.setrlimit(resource.RLIMIT_CPU, (cpu_seconds, cpu_seconds))
    resource.setrlimit(resource.RLIMIT_AS, (MEMORY_LIMIT, MEMORY_LIMIT))
    resource.setrlimit(
        resource.RLIMIT_FSIZE, (MAX_FILE_WRITE, MAX_FILE_WRITE)
    )  # Blender itself writes ~40 MiB of scratch


class BlenderConverter:
    def __init__(self, blender_bin: str, timeout_seconds: float = 60.0, bwrap_bin: str | None = None) -> None:
        self._blender = blender_bin
        self._timeout = timeout_seconds
        self._bwrap = bwrap_bin or shutil.which("bwrap")

    @property
    def available(self) -> bool:
        return self._bwrap is not None and shutil.which(self._blender) is not None

    def _command(self, work: Path, name: str) -> list[str]:
        assert self._bwrap is not None
        command = [
            self._bwrap, "--unshare-all", "--die-with-parent", "--new-session",
            "--ro-bind", "/usr", "/usr", "--ro-bind", "/etc", "/etc",
        ]  # fmt: skip
        for target, link in _SYSTEM_LINKS:
            if Path("/", target).exists() and Path(link).is_symlink():
                command += ["--symlink", target, link]
        command += [
            "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
            "--bind", str(work), "/work", "--ro-bind", str(SCRIPT), "/convert.py",
            "--chdir", "/work", "--setenv", "HOME", "/work", "--clearenv", "--setenv", "PATH", "/usr/bin:/bin",
            self._blender if self._blender.startswith("/") else shutil.which(self._blender) or self._blender,
            "-b", "--factory-startup", "--disable-autoexec", "--python", "/convert.py",
            "--", f"/work/{name}", "/work/out.glb",
        ]  # fmt: skip
        return command

    async def convert(self, data: bytes, fmt: ModelFormat) -> bytes:
        if not self.available:
            raise ModelUnsupportedError("converting this format is not available on this server")
        with tempfile.TemporaryDirectory(prefix="mw-convert-") as tmp:
            work = Path(tmp)
            name = f"input.{fmt.value}"
            (work / name).write_bytes(data)
            process = await asyncio.create_subprocess_exec(
                *self._command(work, name),
                stdin=asyncio.subprocess.DEVNULL,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
                preexec_fn=lambda: _limits(int(self._timeout) + 5),  # noqa: PLW1509
            )
            try:
                await asyncio.wait_for(process.wait(), timeout=self._timeout)
            except TimeoutError:
                with contextlib.suppress(ProcessLookupError):
                    process.kill()
                await process.wait()
                raise ModelError("the conversion took too long") from None
            out = work / "out.glb"
            if process.returncode != 0 or not out.is_file():
                raise ModelError("the file could not be converted: check that it is a valid model")
            if out.stat().st_size > MAX_OUTPUT_BYTES:
                raise ModelError("the converted model is too large")
            return out.read_bytes()

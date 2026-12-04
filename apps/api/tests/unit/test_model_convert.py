import shutil
import struct
from pathlib import Path

import pytest

from music_world.models.application.use_cases import ImportCommand, ImportModel
from music_world.models.domain.errors import ModelError, ModelUnsupportedError
from music_world.models.domain.formats import CONVERTED, ModelFormat, detect_format
from music_world.models.domain.glb_writer import write_glb
from music_world.models.infrastructure.blender_converter import BlenderConverter
from tests.fakes import InMemoryModelRepository, InMemoryObjectStore
from tests.unit.test_glb_import import cube

OBJ = b"v -1 0 -1\nv 1 0 -1\nv 1 0 1\nv -1 0 1\nv 0 2 0\nf 1 2 3 4\nf 1 2 5\nf 2 3 5\nf 3 4 5\nf 4 1 5\n"
FBX = b"Kaydara FBX Binary  \x00\x1a\x00" + b"\0" * 64


def test_detect_format_uses_the_bytes_then_the_extension() -> None:
    assert detect_format(write_glb(cube()), "x.bin") is ModelFormat.GLB
    assert detect_format(FBX, "x.fbx") is ModelFormat.FBX
    assert detect_format(OBJ, "Tree.OBJ") is ModelFormat.OBJ
    assert detect_format(b"PXR-USDC" + b"\0" * 20, "a.usdc") is ModelFormat.USD
    assert detect_format(b"#usda 1.0\n", "a.usda") is ModelFormat.USD


def test_blend_and_script_formats_are_detected() -> None:
    assert detect_format(b"BLENDER-v405REND" + b"\0" * 20, "x.blend") is ModelFormat.BLEND
    assert detect_format(b"BLENDER17-01v0305", "noext") is ModelFormat.BLEND
    assert detect_format(b"\x28\xb5\x2f\xfd" + b"\0" * 20, "Scene.BLEND") is ModelFormat.BLEND  # zstd
    assert detect_format(b"\x1f\x8b\x08" + b"\0" * 20, "old.blend") is ModelFormat.BLEND  # gzip
    assert detect_format(b"\x1f\x8b\x08" + b"\0" * 20, "old.zip") is None  # compressed, not a .blend
    assert detect_format(b"import bpy\nbpy.ops.mesh.primitive_cube_add()\n", "make.py") is ModelFormat.PY
    assert detect_format("# é\nimport bpy\n".encode(), "make.py") is ModelFormat.PY
    assert detect_format(b"import bpy\n", "make.txt") is None
    assert detect_format(b"\xff\xfe\x00bad", "make.py") is None
    assert detect_format(b"x = 1\n" + b" " * (256 * 1024), "big.py") is None
    assert {ModelFormat.BLEND, ModelFormat.PY} <= CONVERTED


@pytest.mark.parametrize(
    ("data", "name"),
    [
        (b"<script>alert(1)</script>", "a.obj"),  # html is not an obj
        (b"v 1 2 3\n", "a.txt"),  # right content, wrong extension
        (b"Kaydara FBX ASCII", "a.fbx"),  # ascii fbx is refused
        (b"PK\x03\x04" + b"\0" * 30, "a.usdz"),  # archives are refused
        (b"\x00\x01\x02", "a.obj"),
        (b"", "a.glb"),
    ],
)
def test_other_files_are_refused(data: bytes, name: str) -> None:
    assert detect_format(data, name) is None


class _FakeConverter:
    def __init__(self, result: bytes) -> None:
        self.result, self.calls = result, []

    async def convert(self, data: bytes, fmt: ModelFormat) -> bytes:
        self.calls.append(fmt)
        return self.result


def _use_case(converter: _FakeConverter | None) -> ImportModel:
    from datetime import UTC, datetime

    return ImportModel(
        InMemoryModelRepository(), InMemoryObjectStore(), lambda: "0" * 32, lambda: datetime.now(UTC), converter
    )


def _command(data: bytes, filename: str) -> ImportCommand:
    return ImportCommand("u1", data, "Thing", "CC0-1.0", None, filename)


async def test_a_converted_file_goes_through_the_same_validator() -> None:
    converter = _FakeConverter(write_glb(cube()))
    done = await _use_case(converter).execute(_command(OBJ, "a.obj"))
    assert converter.calls == [ModelFormat.OBJ] and done.asset.triangles == 12
    hostile = _FakeConverter(struct.pack("<III", 0x46546C67, 2, 12) + b"junk")
    with pytest.raises(ModelError):
        await _use_case(hostile).execute(_command(OBJ, "a.obj"))


async def test_without_a_converter_only_glb_is_taken() -> None:
    with pytest.raises(ModelUnsupportedError, match="cannot be converted"):
        await _use_case(None).execute(_command(OBJ, "a.obj"))
    with pytest.raises(ModelUnsupportedError):
        await _use_case(None).execute(_command(b"hello", "a.txt"))


_REAL = shutil.which("blender") is not None and shutil.which("bwrap") is not None


@pytest.mark.skipif(not _REAL, reason="needs blender and bubblewrap")
async def test_real_blender_converts_an_obj_in_the_sandbox() -> None:
    glb = await BlenderConverter("blender", 90).convert(OBJ, ModelFormat.OBJ)
    done = await _use_case(_FakeConverter(glb)).execute(_command(OBJ, "pyramid.obj"))
    assert 4 <= done.asset.triangles <= 8


@pytest.mark.skipif(not _REAL, reason="needs blender and bubblewrap")
async def test_a_garbage_file_and_a_timeout_are_refused() -> None:
    with pytest.raises(ModelError):
        await BlenderConverter("blender", 90).convert(b"v 1 2\nf 9 9 9\n\x00\xff", ModelFormat.OBJ)
    with pytest.raises(ModelError, match="too long"):
        await BlenderConverter("blender", 0.2).convert(OBJ, ModelFormat.OBJ)


async def test_without_the_sandbox_nothing_runs() -> None:
    converter = BlenderConverter("blender", 5, bwrap_bin="/nonexistent/bwrap")
    converter._bwrap = None
    assert not converter.available
    with pytest.raises(ModelUnsupportedError):
        await converter.convert(OBJ, ModelFormat.OBJ)


def test_the_jail_command_never_runs_embedded_scripts() -> None:
    converter = BlenderConverter("/opt/blender/blender", 5, bwrap_bin="/usr/bin/bwrap")
    for name in ("input.blend", "input.py"):
        command = converter._command(Path("/tmp/work"), name)
        assert "--disable-autoexec" in command
        assert command.index("--disable-autoexec") < command.index("--python")
        assert "--unshare-all" in command and f"/work/{name}" in command


async def test_scripts_run_only_when_the_server_allows_them() -> None:
    from datetime import UTC, datetime

    script = b"import bpy\nbpy.ops.mesh.primitive_cube_add()\n"
    converter = _FakeConverter(write_glb(cube()))

    def use_case(allow: bool) -> ImportModel:
        return ImportModel(
            InMemoryModelRepository(),
            InMemoryObjectStore(),
            lambda: "0" * 32,
            lambda: datetime.now(UTC),
            converter,
            allow_scripts=allow,
        )

    with pytest.raises(ModelUnsupportedError, match="disabled"):
        await use_case(False).execute(_command(script, "make.py"))
    assert converter.calls == []  # the script never reached Blender
    done = await use_case(True).execute(_command(script, "make.py"))
    assert converter.calls == [ModelFormat.PY] and done.asset.triangles == 12  # output validated like any upload
    blend = b"BLENDER-v405" + b"\0" * 32
    await use_case(False).execute(_command(blend, "scene.blend"))  # a .blend needs no opt-in
    assert converter.calls[-1] is ModelFormat.BLEND
    with pytest.raises(ModelUnsupportedError, match=r"\.blend"):
        await use_case(True).execute(_command(b"nope", "x.txt"))

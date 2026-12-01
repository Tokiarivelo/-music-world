import contextlib
import json
import struct

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from music_world.models.domain import limits
from music_world.models.domain.errors import ModelError, ModelTooLargeError, ModelUnsupportedError
from music_world.models.domain.glb import (
    CHUNK_BIN,
    CHUNK_JSON,
    GLB_MAGIC,
    Material,
    MeshData,
    NodeData,
    ParsedModel,
    read_glb,
)
from music_world.models.domain.glb_writer import write_glb


def cube() -> ParsedModel:
    p = np.array([[x, y, z] for x in (-0.5, 0.5) for y in (0, 1) for z in (-0.5, 0.5)], dtype=np.float32)
    faces = np.array(
        [
            [0, 1, 3],
            [0, 3, 2],
            [4, 6, 7],
            [4, 7, 5],
            [0, 4, 5],
            [0, 5, 1],
            [2, 3, 7],
            [2, 7, 6],
            [0, 2, 6],
            [0, 6, 4],
            [1, 5, 7],
            [1, 7, 3],
        ],
        dtype=np.uint32,
    )
    mesh = MeshData("body", p, faces, 0, None, {"gros": np.zeros_like(p) + 0.1})
    return ParsedModel([mesh], [Material("mw:primary", (1, 0, 0, 1), (0, 0, 0))], [NodeData("body", 0)], [0])


def glb(document: dict, binary: bytes = b"") -> bytes:
    body = json.dumps(document).encode()
    body += b" " * (-len(body) % 4)
    binary += b"\0" * (-len(binary) % 4)
    chunks = struct.pack("<II", len(body), CHUNK_JSON) + body
    if binary:
        chunks += struct.pack("<II", len(binary), CHUNK_BIN) + binary
    return struct.pack("<III", GLB_MAGIC, 2, 12 + len(chunks)) + chunks


def test_round_trip_keeps_parts_materials_and_morphs() -> None:
    back = read_glb(write_glb(cube()))
    assert back.triangles == 12 and back.vertices == 8
    assert back.meshes[0].name == "body" and "gros" in back.meshes[0].morphs
    assert back.materials[0].name == "mw:primary" and back.materials[0].base_color[0] == 1.0
    assert np.allclose(back.meshes[0].positions, cube().meshes[0].positions)


@pytest.mark.parametrize(
    "data,error",
    [
        (b"", ModelError),
        (b"not a glb at all, just text", ModelUnsupportedError),
        (struct.pack("<III", GLB_MAGIC, 1, 12) + b"\0" * 8, ModelUnsupportedError),
        (b"\0" * (limits.MAX_FILE_BYTES + 1), ModelTooLargeError),
        (
            glb({"asset": {"version": "2.0"}, "buffers": [{"uri": "http://evil.example/x.bin", "byteLength": 4}]}),
            ModelError,
        ),
        (
            glb(
                {
                    "asset": {"version": "2.0"},
                    "buffers": [{"uri": "data:application/octet-stream;base64,AAAA", "byteLength": 3}],
                }
            ),
            ModelError,
        ),
        (glb({"asset": {"version": "2.0"}, "images": [{"uri": "x.png"}]}), ModelError),
        (
            glb({"asset": {"version": "2.0"}, "extensionsRequired": ["KHR_draco_mesh_compression"]}),
            ModelUnsupportedError,
        ),
        (glb({"asset": {"version": "2.0"}, "nodes": [{}] * (limits.MAX_NODES + 1)}), ModelError),
        (glb({"asset": {"version": "2.0"}, "meshes": [{"primitives": []}]}), ModelError),
        (glb({"asset": {"version": "1.0"}}), ModelUnsupportedError),
    ],
)
def test_hostile_or_unsupported_files_are_refused(data: bytes, error: type[ModelError]) -> None:
    with pytest.raises(error):
        read_glb(data)


def test_accessor_reading_outside_the_buffer_is_refused() -> None:
    document = {
        "asset": {"version": "2.0"},
        "buffers": [{"byteLength": 12}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 12}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 100, "type": "VEC3"}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
    }
    with pytest.raises(ModelError):
        read_glb(glb(document, b"\0" * 12))


def test_non_finite_numbers_and_oversize_models_are_refused() -> None:
    bad = cube()
    bad.meshes[0].positions[0, 0] = np.nan
    with pytest.raises(ModelError):
        read_glb(write_glb(bad))
    huge = cube()
    huge.meshes[0].positions *= 500
    with pytest.raises(ModelError):
        read_glb(write_glb(huge))


def test_a_node_cycle_is_refused() -> None:
    model = cube()
    model.nodes = [NodeData("a", 0, children=[1]), NodeData("b", None, children=[0])]
    model.roots = [0]
    with pytest.raises(ModelError):
        read_glb(write_glb(model))


@settings(max_examples=60, deadline=None)
@given(st.binary(max_size=400))
def test_random_bytes_never_crash_the_reader(blob: bytes) -> None:
    for data in (blob, struct.pack("<III", GLB_MAGIC, 2, 12 + len(blob)) + blob):
        with contextlib.suppress(ModelError):
            read_glb(data)


@settings(max_examples=60, deadline=None)
@given(st.integers(min_value=0, max_value=800), st.integers(min_value=0, max_value=255))
def test_a_corrupted_valid_file_is_refused_or_read_but_never_crashes(position: int, value: int) -> None:
    data = bytearray(write_glb(cube()))
    data[position % len(data)] = value
    with contextlib.suppress(ModelError):
        read_glb(bytes(data))

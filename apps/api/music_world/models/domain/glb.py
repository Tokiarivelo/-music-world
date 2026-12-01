"""Reading a binary glTF (GLB) as data (docs/decisions/003-model-import.md).

The uploaded bytes are never served: this module parses them into plain arrays, refusing anything outside the limits,
and `glb_writer` builds a new file from those arrays. Nothing here executes or fetches anything.
"""

import json
import struct
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from music_world.models.domain import limits
from music_world.models.domain.errors import ModelError, ModelTooLargeError, ModelUnsupportedError

GLB_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942
_DTYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
_WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


@dataclass
class Material:
    name: str
    base_color: tuple[float, float, float, float] = (0.8, 0.8, 0.8, 1.0)
    emissive: tuple[float, float, float] = (0.0, 0.0, 0.0)


@dataclass
class MeshData:
    name: str
    positions: np.ndarray  # (n, 3) float32
    indices: np.ndarray  # (m, 3) uint32
    material: int = 0
    normals: np.ndarray | None = None  # (n, 3) float32
    morphs: dict[str, np.ndarray] = field(default_factory=dict)  # name -> (n, 3) float32 position offsets


@dataclass
class NodeData:
    name: str
    mesh: int | None = None
    translation: tuple[float, float, float] = (0.0, 0.0, 0.0)
    rotation: tuple[float, float, float, float] = (0.0, 0.0, 0.0, 1.0)
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0)
    children: list[int] = field(default_factory=list)


@dataclass
class ParsedModel:
    meshes: list[MeshData]
    materials: list[Material]
    nodes: list[NodeData]
    roots: list[int]

    @property
    def triangles(self) -> int:
        return sum(len(m.indices) for m in self.meshes)

    @property
    def vertices(self) -> int:
        return sum(len(m.positions) for m in self.meshes)


def _clean_name(value: Any, fallback: str) -> str:
    if not isinstance(value, str) or not value.strip():
        return fallback
    return "".join(c for c in value.strip() if c.isprintable())[: limits.MAX_NAME_LENGTH] or fallback


def _chunks(data: bytes) -> tuple[dict[str, Any], bytes]:
    if len(data) > limits.MAX_FILE_BYTES:
        raise ModelTooLargeError(f"the file is over {limits.MAX_FILE_BYTES // 1024 // 1024} MiB")
    if len(data) < 20:
        raise ModelError("the file is too short to be a GLB")
    magic, version, length = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        raise ModelUnsupportedError("not a binary glTF (GLB) file")
    if version != 2:
        raise ModelUnsupportedError("only glTF 2.0 is supported")
    if length != len(data):
        raise ModelError("the GLB length does not match the file")
    offset = 12
    document: dict[str, Any] | None = None
    binary = b""
    while offset + 8 <= len(data):
        size, kind = struct.unpack_from("<II", data, offset)
        body = data[offset + 8 : offset + 8 + size]
        if len(body) != size:
            raise ModelError("a GLB chunk runs past the end of the file")
        if kind == CHUNK_JSON and document is None:
            try:
                parsed = json.loads(body.decode("utf-8"))
            except (UnicodeDecodeError, ValueError) as error:
                raise ModelError("the GLB JSON chunk is not valid JSON") from error
            if not isinstance(parsed, dict):
                raise ModelError("the GLB JSON chunk is not an object")
            document = parsed
        elif kind == CHUNK_BIN and not binary:
            binary = body
        elif kind not in (CHUNK_JSON, CHUNK_BIN):
            pass  # an unknown chunk is ignored by the spec
        else:
            raise ModelError("the GLB has a repeated chunk")
        offset += 8 + size + (-size % 4)
    if document is None:
        raise ModelError("the GLB has no JSON chunk")
    return document, binary


def _accessor(doc: dict[str, Any], binary: bytes, index: Any, *, kinds: tuple[str, ...], max_count: int) -> np.ndarray:
    accessors = doc.get("accessors", [])
    if not isinstance(index, int) or not 0 <= index < len(accessors):
        raise ModelError("an accessor index is out of range")
    acc = accessors[index]
    if acc.get("sparse") is not None:
        raise ModelUnsupportedError("sparse accessors are not supported")
    dtype = _DTYPES.get(acc.get("componentType"))
    width = _WIDTH.get(acc.get("type"))
    count = acc.get("count")
    if (
        dtype is None
        or width is None
        or acc.get("type") not in kinds
        or not isinstance(count, int)
        or not 0 < count <= max_count
    ):
        raise ModelError("an accessor has an unsupported type or a count out of bounds")
    views = doc.get("bufferViews", [])
    view_index = acc.get("bufferView")
    if not isinstance(view_index, int) or not 0 <= view_index < len(views):
        raise ModelError("an accessor has no buffer view")
    view = views[view_index]
    if view.get("buffer", 0) != 0:
        raise ModelError("only the embedded buffer is supported")
    element = np.dtype(dtype).itemsize * width
    stride = view.get("byteStride") or element
    start = int(view.get("byteOffset", 0)) + int(acc.get("byteOffset", 0))
    end = start + stride * (count - 1) + element
    view_end = int(view.get("byteOffset", 0)) + int(view.get("byteLength", 0))
    if stride < element or start < 0 or end > view_end or end > len(binary):
        raise ModelError("an accessor reads outside its buffer")
    raw = np.frombuffer(binary, dtype=np.uint8, count=end - start, offset=start)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(count, element), strides=(stride, 1)).copy()
    out = rows.view(dtype).reshape(count, width)
    if out.dtype.kind == "f" and not np.isfinite(out).all():
        raise ModelError("an accessor holds a value that is not a finite number")
    return out


def _check_container(doc: dict[str, Any]) -> None:
    required = set(doc.get("extensionsRequired") or [])
    if required - limits.ALLOWED_EXTENSIONS:
        raise ModelUnsupportedError(
            f"unsupported required extension: {sorted(required - limits.ALLOWED_EXTENSIONS)[0]}"
        )
    buffers = doc.get("buffers", [])
    if len(buffers) > 1 or any("uri" in b for b in buffers):
        raise ModelError("external or extra buffers are not allowed: embed the data in the GLB")
    for image in doc.get("images", []):
        if "uri" in image:
            raise ModelError("an image with a URI is not allowed")
    for name, cap in (("nodes", limits.MAX_NODES), ("meshes", limits.MAX_MESHES), ("materials", limits.MAX_MATERIALS)):
        if len(doc.get(name, [])) > cap:
            raise ModelError(f"the model has more than {cap} {name}")


def _materials(doc: dict[str, Any]) -> list[Material]:
    out: list[Material] = []
    for i, raw in enumerate(doc.get("materials", [])):
        pbr = raw.get("pbrMetallicRoughness") or {}
        base = pbr.get("baseColorFactor") or [0.8, 0.8, 0.8, 1.0]
        glow = raw.get("emissiveFactor") or [0.0, 0.0, 0.0]
        strength = ((raw.get("extensions") or {}).get("KHR_materials_emissive_strength") or {}).get(
            "emissiveStrength", 1.0
        )
        try:
            colour = [min(1.0, max(0.0, float(v))) for v in base[:4]]
            emissive = [min(8.0, max(0.0, float(v) * float(strength))) for v in glow[:3]]
        except (TypeError, ValueError) as error:
            raise ModelError("a material has a colour that is not a number") from error
        colour += [1.0] * (4 - len(colour))
        emissive += [0.0] * (3 - len(emissive))
        out.append(
            Material(
                _clean_name(raw.get("name"), f"material_{i}"),
                (colour[0], colour[1], colour[2], colour[3]),
                (emissive[0], emissive[1], emissive[2]),
            )
        )
    return out or [Material("default")]


def _mesh(doc: dict[str, Any], binary: bytes, raw: dict[str, Any], index: int, materials: int) -> MeshData | None:
    primitives = raw.get("primitives") or []
    target_names = (raw.get("extras") or {}).get("targetNames") or []
    positions: list[np.ndarray] = []
    triangles: list[np.ndarray] = []
    normals: list[np.ndarray] = []
    morphs: dict[str, list[np.ndarray]] = {}
    material = 0
    base = 0
    for prim in primitives:
        if prim.get("mode", 4) != 4:
            raise ModelUnsupportedError("only triangle meshes are supported")
        attributes = prim.get("attributes") or {}
        if "POSITION" not in attributes:
            raise ModelError("a primitive has no positions")
        pos = _accessor(
            doc, binary, attributes["POSITION"], kinds=("VEC3",), max_count=limits.MAX_INPUT_VERTICES
        ).astype(np.float32)
        if "indices" in prim:
            idx = (
                _accessor(doc, binary, prim["indices"], kinds=("SCALAR",), max_count=limits.MAX_INPUT_TRIANGLES * 3)
                .reshape(-1)
                .astype(np.int64)
            )
        else:
            idx = np.arange(len(pos), dtype=np.int64)
        if len(idx) % 3 != 0 or len(idx) == 0:
            raise ModelError("a primitive does not hold whole triangles")
        if idx.max() >= len(pos):
            raise ModelError("an index points outside the vertices")
        if "NORMAL" in attributes:
            normals.append(
                _accessor(doc, binary, attributes["NORMAL"], kinds=("VEC3",), max_count=len(pos)).astype(np.float32)[
                    : len(pos)
                ]
            )
        elif normals:
            normals.append(np.zeros_like(pos))
        for k, target in enumerate(prim.get("targets") or []):
            if k >= limits.MAX_MORPH_TARGETS:
                raise ModelError(f"a mesh has more than {limits.MAX_MORPH_TARGETS} morph targets")
            name = _clean_name(target_names[k] if k < len(target_names) else None, f"morph_{k}")
            offset = (
                _accessor(doc, binary, target["POSITION"], kinds=("VEC3",), max_count=len(pos)).astype(np.float32)
                if "POSITION" in target
                else np.zeros_like(pos)
            )
            morphs.setdefault(name, []).append(offset)
        triangles.append((idx + base).reshape(-1, 3))
        positions.append(pos)
        base += len(pos)
        material = int(prim.get("material", 0)) if isinstance(prim.get("material", 0), int) else 0
    if not positions:
        return None
    total = sum(len(p) for p in positions)
    merged = {name: np.concatenate(parts) for name, parts in morphs.items() if len(parts) == len(positions)}
    return MeshData(
        name=_clean_name(raw.get("name"), f"mesh_{index}"),
        positions=np.concatenate(positions),
        indices=np.concatenate(triangles).astype(np.uint32),
        material=min(max(material, 0), materials - 1),
        normals=np.concatenate(normals) if len(normals) == len(positions) else None,
        morphs={k: v for k, v in merged.items() if len(v) == total},
    )


def _nodes(doc: dict[str, Any], mesh_map: dict[int, int]) -> tuple[list[NodeData], list[int]]:
    raw_nodes = doc.get("nodes", [])
    out: list[NodeData] = []
    for i, raw in enumerate(raw_nodes):
        if raw.get("matrix") is not None:
            raise ModelUnsupportedError("node matrices are not supported: use translation, rotation and scale")
        mesh = raw.get("mesh")
        out.append(
            NodeData(
                name=_clean_name(raw.get("name"), f"node_{i}"),
                mesh=mesh_map.get(mesh) if isinstance(mesh, int) else None,
                translation=tuple(float(v) for v in (raw.get("translation") or [0, 0, 0])[:3]),  # type: ignore[arg-type]
                rotation=tuple(float(v) for v in (raw.get("rotation") or [0, 0, 0, 1])[:4]),  # type: ignore[arg-type]
                scale=tuple(float(v) for v in (raw.get("scale") or [1, 1, 1])[:3]),  # type: ignore[arg-type]
                children=[c for c in (raw.get("children") or []) if isinstance(c, int) and 0 <= c < len(raw_nodes)],
            )
        )
    parents: dict[int, int] = {}
    for i, node in enumerate(out):
        for c in node.children:
            if c in parents or c == i:
                raise ModelError("the node tree is not a tree")
            parents[c] = i
    for i in range(len(out)):
        depth, at, seen = 0, i, {i}
        while at in parents:
            at = parents[at]
            depth += 1
            if at in seen:
                raise ModelError("the node tree has a cycle")
            seen.add(at)
            if depth > limits.MAX_NODE_DEPTH:
                raise ModelError(f"the node tree is deeper than {limits.MAX_NODE_DEPTH} levels")
    scenes = doc.get("scenes") or []
    roots = [
        n
        for n in (
            scenes[doc.get("scene", 0)].get("nodes") or [] if scenes and 0 <= doc.get("scene", 0) < len(scenes) else []
        )
        if isinstance(n, int) and 0 <= n < len(out)
    ]
    return out, roots or [i for i in range(len(out)) if i not in parents]


def read_glb(data: bytes) -> ParsedModel:
    """Parses and bounds a GLB; raises a `ModelError` for anything outside the limits."""
    doc, binary = _chunks(data)
    if str((doc.get("asset") or {}).get("version")) != "2.0":
        raise ModelUnsupportedError("only glTF 2.0 is supported")
    _check_container(doc)
    materials = _materials(doc)
    meshes: list[MeshData] = []
    mesh_map: dict[int, int] = {}
    for i, raw in enumerate(doc.get("meshes", [])):
        mesh = _mesh(doc, binary, raw, i, len(materials))
        if mesh is not None:
            mesh_map[i] = len(meshes)
            meshes.append(mesh)
    if not meshes:
        raise ModelError("the model has no triangle mesh")
    if sum(len(m.indices) for m in meshes) > limits.MAX_INPUT_TRIANGLES:
        raise ModelTooLargeError(f"the model has more than {limits.MAX_INPUT_TRIANGLES} triangles")
    names = {n for m in meshes for n in m.morphs}
    if len(names) > limits.MAX_MORPH_NAMES:
        raise ModelError(f"the model has more than {limits.MAX_MORPH_NAMES} distinct morph targets")
    box_min = np.min([m.positions.min(axis=0) for m in meshes], axis=0)
    box_max = np.max([m.positions.max(axis=0) for m in meshes], axis=0)
    if float((box_max - box_min).max()) > limits.MAX_EXTENT_M:
        raise ModelError(f"the model is larger than {limits.MAX_EXTENT_M:.0f} m")
    nodes, roots = _nodes(doc, mesh_map)
    if not nodes:
        nodes = [NodeData(name=m.name, mesh=i) for i, m in enumerate(meshes)]
        roots = list(range(len(nodes)))
    return ParsedModel(meshes=meshes, materials=materials, nodes=nodes, roots=roots)

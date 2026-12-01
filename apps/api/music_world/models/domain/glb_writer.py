"""Writing a `ParsedModel` as a fresh GLB: the stored file is built from validated arrays, never the uploaded bytes."""

import json
import struct

import numpy as np

from music_world.models.domain.glb import CHUNK_BIN, CHUNK_JSON, GLB_MAGIC, ParsedModel

_FLOAT, _UINT = 5126, 5125


def _pad(data: bytes, byte: bytes) -> bytes:
    return data + byte * (-len(data) % 4)


def write_glb(model: ParsedModel) -> bytes:
    blob = bytearray()
    views: list[dict[str, int]] = []
    accessors: list[dict[str, object]] = []

    def add(array: np.ndarray, component: int, kind: str, *, bounds: bool = False, target: int | None = None) -> int:
        raw = np.ascontiguousarray(array).tobytes()
        offset = len(blob)
        blob.extend(raw)
        blob.extend(b"\0" * (-len(raw) % 4))
        view: dict[str, int] = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
        if target is not None:
            view["target"] = target
        views.append(view)
        acc: dict[str, object] = {
            "bufferView": len(views) - 1,
            "componentType": component,
            "count": len(array),
            "type": kind,
        }
        if bounds:
            acc["min"] = [float(v) for v in array.min(axis=0)]
            acc["max"] = [float(v) for v in array.max(axis=0)]
        accessors.append(acc)
        return len(accessors) - 1

    meshes = []
    for mesh in model.meshes:
        attributes = {"POSITION": add(mesh.positions.astype("<f4"), _FLOAT, "VEC3", bounds=True, target=34962)}
        if mesh.normals is not None:
            attributes["NORMAL"] = add(mesh.normals.astype("<f4"), _FLOAT, "VEC3", target=34962)
        primitive: dict[str, object] = {
            "attributes": attributes,
            "indices": add(mesh.indices.reshape(-1).astype("<u4"), _UINT, "SCALAR", target=34963),
            "material": mesh.material,
            "mode": 4,
        }
        names = list(mesh.morphs)
        if names:
            primitive["targets"] = [
                {"POSITION": add(mesh.morphs[n].astype("<f4"), _FLOAT, "VEC3", bounds=True)} for n in names
            ]
        entry: dict[str, object] = {"name": mesh.name, "primitives": [primitive]}
        if names:
            entry["extras"] = {"targetNames": names}
        meshes.append(entry)

    nodes = []
    for node in model.nodes:
        raw: dict[str, object] = {"name": node.name}
        if node.mesh is not None:
            raw["mesh"] = node.mesh
        if node.translation != (0.0, 0.0, 0.0):
            raw["translation"] = list(node.translation)
        if node.rotation != (0.0, 0.0, 0.0, 1.0):
            raw["rotation"] = list(node.rotation)
        if node.scale != (1.0, 1.0, 1.0):
            raw["scale"] = list(node.scale)
        if node.children:
            raw["children"] = node.children
        nodes.append(raw)

    materials = []
    for m in model.materials:
        raw_material: dict[str, object] = {
            "name": m.name,
            "pbrMetallicRoughness": {
                "baseColorFactor": list(m.base_color),
                "metallicFactor": 0.0,
                "roughnessFactor": 1.0,
            },
        }
        if any(m.emissive):
            peak = max(1.0, max(m.emissive))
            raw_material["emissiveFactor"] = [v / peak for v in m.emissive]
            if peak > 1.0:
                raw_material["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": peak}}
        materials.append(raw_material)

    uses_strength = any("extensions" in m for m in materials)
    document: dict[str, object] = {
        "asset": {"version": "2.0", "generator": "music-world"},
        "scene": 0,
        "scenes": [{"nodes": model.roots}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    if uses_strength:
        document["extensionsUsed"] = ["KHR_materials_emissive_strength"]
    body = _pad(json.dumps(document, separators=(",", ":")).encode("utf-8"), b" ")
    binary = bytes(blob)
    total = 12 + 8 + len(body) + 8 + len(binary)
    return (
        struct.pack("<III", GLB_MAGIC, 2, total)
        + struct.pack("<II", len(body), CHUNK_JSON)
        + body
        + struct.pack("<II", len(binary), CHUNK_BIN)
        + binary
    )

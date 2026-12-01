"""Optimiser of an imported model (docs/decisions/003-model-import.md): weld, drop the unused, simplify to the budget.

Pure numpy, deterministic. Simplification is vertex clustering: vertices that fall in the same cell of a grid become one
(positions, normals and morph offsets are averaged), and triangles that collapse are dropped. The grid is refined until
the model fits the triangle budget, so the result is always at or under it (or the call says it could not).
"""

from dataclasses import dataclass, replace

import numpy as np

from music_world.models.domain import limits
from music_world.models.domain.glb import MeshData, ParsedModel
from music_world.models.domain.glb_writer import write_glb

WELD_DECIMALS = 5


@dataclass(frozen=True)
class OptimiseReport:
    """Before / after figures returned to the editor."""

    triangles_before: int
    triangles_after: int
    vertices_before: int
    vertices_after: int
    bytes_after: int
    simplified: bool

    def as_dict(self) -> dict[str, int | bool]:
        return {
            "trianglesBefore": self.triangles_before,
            "trianglesAfter": self.triangles_after,
            "verticesBefore": self.vertices_before,
            "verticesAfter": self.vertices_after,
            "bytesAfter": self.bytes_after,
            "simplified": self.simplified,
        }


def _compact(mesh: MeshData, keep_vertex: np.ndarray, remap: np.ndarray, faces: np.ndarray) -> MeshData:
    """The mesh with `faces` (indices into the old vertices through `remap`) and only the vertices in `keep_vertex`."""
    return replace(
        mesh,
        positions=mesh.positions[keep_vertex],
        normals=mesh.normals[keep_vertex] if mesh.normals is not None else None,
        morphs={k: v[keep_vertex] for k, v in mesh.morphs.items()},
        indices=remap[faces].astype(np.uint32),
    )


def _drop_degenerate(mesh: MeshData) -> MeshData:
    f = mesh.indices
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    faces = f[ok]
    used = np.unique(faces)
    remap = np.zeros(len(mesh.positions), dtype=np.int64)
    remap[used] = np.arange(len(used))
    return _compact(mesh, used, remap, faces)


def weld(mesh: MeshData) -> MeshData:
    """Merges vertices with the same point, normal and morph offsets; drops the unused ones."""
    columns = [np.round(mesh.positions, WELD_DECIMALS)]
    if mesh.normals is not None:
        columns.append(np.round(mesh.normals, 3))
    columns.extend(np.round(v, WELD_DECIMALS) for v in mesh.morphs.values())
    keys = np.concatenate(columns, axis=1)
    _, first, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    inverse = inverse.reshape(-1)
    order = np.argsort(first)  # keep the order of first appearance: stable and cache friendly
    rank = np.empty_like(order)
    rank[order] = np.arange(len(order))
    remap = rank[inverse]
    keep = first[order]
    return _drop_degenerate(_compact(mesh, keep, remap, mesh.indices))


def _cluster(mesh: MeshData, cell: float, origin: np.ndarray) -> MeshData:
    cells = np.floor((mesh.positions - origin) / cell).astype(np.int64)
    _, inverse, counts = np.unique(cells, axis=0, return_inverse=True, return_counts=True)
    inverse = inverse.reshape(-1)
    n = len(counts)

    def mean(values: np.ndarray) -> np.ndarray:
        total = np.zeros((n, 3), dtype=np.float64)
        np.add.at(total, inverse, values.astype(np.float64))
        return (total / counts[:, None]).astype(np.float32)

    normals = None
    if mesh.normals is not None:
        raw = mean(mesh.normals)
        length = np.linalg.norm(raw, axis=1, keepdims=True)
        normals = (raw / np.where(length > 1e-9, length, 1.0)).astype(np.float32)
    merged = replace(
        mesh,
        positions=mean(mesh.positions),
        normals=normals,
        morphs={k: mean(v) for k, v in mesh.morphs.items()},
        indices=inverse[mesh.indices].astype(np.uint32),
    )
    return _drop_degenerate(merged)


def _simplify(mesh: MeshData, budget: int, origin: np.ndarray, extent: float) -> MeshData:
    """The finest clustering of `mesh` that fits `budget` triangles (a bisection on the cell size)."""
    if len(mesh.indices) <= budget:
        return mesh
    low, high = extent / 4096, extent
    best = _cluster(mesh, high, origin)  # the coarsest grid: what is left when nothing finer fits
    for _ in range(14):
        mid = (low + high) / 2
        trial = _cluster(mesh, mid, origin)
        if len(trial.indices) <= budget:
            best, high = trial, mid  # it fits: try a finer grid
            if len(trial.indices) >= budget * 0.9:
                break
        else:
            low = mid  # too many triangles: coarser
    return best


def optimise(model: ParsedModel, max_triangles: int = limits.MAX_TRIANGLES) -> tuple[ParsedModel, OptimiseReport]:
    """Welds every mesh, then simplifies the whole model to `max_triangles` (shared between meshes by their size)."""
    before_t, before_v = model.triangles, model.vertices
    welded = [weld(m) for m in model.meshes]
    total = sum(len(m.indices) for m in welded)
    simplified = total > max_triangles
    if simplified:
        filled = [m for m in welded if len(m.positions) > 0]
        low = np.min([m.positions.min(axis=0) for m in filled], axis=0)
        high = np.max([m.positions.max(axis=0) for m in filled], axis=0)
        extent = float((high - low).max()) or 1.0
        welded = [
            _simplify(m, max(4, int(max_triangles * len(m.indices) / total)), low, extent) if len(m.indices) else m
            for m in welded
        ]
    # a mesh that lost every triangle goes; the nodes that used it keep their place without a mesh
    new_index: dict[int, int] = {}
    meshes: list[MeshData] = []
    for old, mesh in enumerate(welded):
        if len(mesh.indices) > 0:
            new_index[old] = len(meshes)
            meshes.append(mesh)
    nodes = [replace(n, mesh=new_index.get(n.mesh) if n.mesh is not None else None) for n in model.nodes]
    result = replace(model, meshes=meshes, nodes=nodes)
    report = OptimiseReport(before_t, result.triangles, before_v, result.vertices, len(write_glb(result)), simplified)
    return result, report

import numpy as np

from music_world.models.domain import limits
from music_world.models.domain.glb import Material, MeshData, NodeData, ParsedModel, read_glb
from music_world.models.domain.glb_writer import write_glb
from music_world.models.domain.optimise import optimise, weld


def grid(n: int, name: str = "ground") -> MeshData:
    """A flat n x n grid of quads, every triangle with its own three vertices (a soup, like an exported file)."""
    tris = []
    for i in range(n):
        for j in range(n):
            a, b, c, d = (i, 0, j), (i + 1, 0, j), (i + 1, 0, j + 1), (i, 0, j + 1)
            tris += [a, b, c, a, c, d]
    p = np.array(tris, dtype=np.float32) / n
    return MeshData(
        name,
        p,
        np.arange(len(p), dtype=np.uint32).reshape(-1, 3),
        0,
        None,
        {"up": np.tile([0, 0.1, 0], (len(p), 1)).astype(np.float32)},
    )


def model(*meshes: MeshData) -> ParsedModel:
    return ParsedModel(
        list(meshes), [Material("m")], [NodeData(m.name, i) for i, m in enumerate(meshes)], list(range(len(meshes)))
    )


def test_weld_merges_equal_vertices_and_keeps_the_surface() -> None:
    soup = grid(8)
    welded = weld(soup)
    assert len(soup.positions) == 8 * 8 * 6
    assert len(welded.positions) == 9 * 9  # the lattice points
    assert len(welded.indices) == len(soup.indices)
    assert set(welded.morphs) == {"up"} and len(welded.morphs["up"]) == len(welded.positions)


def test_a_model_under_the_budget_is_only_welded() -> None:
    out, report = optimise(model(grid(8)))
    assert not report.simplified
    assert report.triangles_before == report.triangles_after == 128
    assert report.vertices_after < report.vertices_before


def test_a_heavy_model_is_simplified_to_the_budget_and_stays_readable() -> None:
    heavy = model(grid(60))  # 7200 triangles
    out, report = optimise(heavy, limits.MAX_TRIANGLES)
    assert report.simplified and report.triangles_before == 7200
    assert 0 < report.triangles_after <= limits.MAX_TRIANGLES
    back = read_glb(write_glb(out))
    assert back.triangles == report.triangles_after
    assert report.bytes_after == len(write_glb(out))
    # the footprint is kept: clustering moves points inside their cells only
    assert np.allclose(back.meshes[0].positions.min(axis=0), 0, atol=0.05)
    assert np.allclose(back.meshes[0].positions.max(axis=0)[[0, 2]], 1, atol=0.05)


def test_the_budget_is_shared_by_size_and_nodes_keep_their_mesh() -> None:
    out, report = optimise(model(grid(50, "big"), grid(4, "small")), 1000)
    assert report.triangles_after <= 1000
    assert [m.name for m in out.meshes] == ["big", "small"]
    assert [n.mesh for n in out.nodes] == [0, 1]


def test_a_mesh_that_collapses_is_dropped_and_the_nodes_follow() -> None:
    tiny = MeshData("speck", (grid(2).positions * 1e-7), grid(2).indices, 0, None, {})
    out, _ = optimise(model(tiny, grid(10, "body")), 50)
    assert [m.name for m in out.meshes] == ["body"]
    assert out.nodes[0].mesh is None and out.nodes[1].mesh == 0


def test_optimising_is_deterministic() -> None:
    a, _ = optimise(model(grid(40)), 500)
    b, _ = optimise(model(grid(40)), 500)
    assert write_glb(a) == write_glb(b)

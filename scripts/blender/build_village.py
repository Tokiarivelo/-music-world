"""Build realistic village models headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_village.py [--out apps/web/public/models] [--only village_cottage]

Modelled from real architectural references (`assets/references/village/`): ashlar stone plinths, diagonal
half-timbered X-braces, stepped roof tile courses, shuttered mullioned windows, corner-pinnacle chapel tower,
lattice windmill sails with fantail, and cobblestone well.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
from build_ocean import ell, lin, mix  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Euler, Matrix  # noqa: E402

PI = math.pi
BUDGET = {
    "village_cottage": 3800,
    "village_tavern": 4000,
    "village_chapel": 3800,
    "village_windmill": 3200,
    "village_well": 1800,
}


def rbox(b: Builder, center, size, color, rot=(0.0, 0.0, 0.0), bevel=0.0):
    """Box with full XYZ Euler rotation."""
    m = (
        Matrix.Translation(center)
        @ Euler(rot, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((size[0] / 2, size[1] / 2, size[2] / 2, 1.0))
    )
    verts = b._add(bmesh.ops.create_cube, m, color, size=2.0)
    if bevel > 0:
        edges = {e for v in verts for e in v.link_edges}
        res = bmesh.ops.bevel(b.bm, geom=list(edges) + verts, offset=bevel, segments=2, affect="EDGES", profile=0.6)
        b._paint(res["faces"], color)
    return verts


def tiled_roof(
    b: Builder,
    center_x: float,
    center_y: float,
    base_z: float,
    length_x: float,
    width_y: float,
    height_z: float,
    color,
    overhang: float = 0.11,
    courses: int = 5,
    gable_color=None,
):
    """Stepped tiled gable roof with overhanging eaves, tile courses, and ridge cap."""
    lx = length_x + overhang * 2
    wy = width_y + overhang * 2
    half_y = wy / 2
    slope_len = math.hypot(half_y, height_z)
    angle = math.atan2(height_z, half_y)
    # Main roof deck
    for side in (-1, 1):
        rbox(
            b,
            (center_x, center_y + side * half_y * 0.5, base_z + height_z * 0.5),
            (lx, slope_len, 0.045),
            shade(color, 0.96 if side == 1 else 0.88),
            rot=(-side * angle, 0.0, 0.0),
            bevel=0.004,
        )
        # Stepped overlapping tile courses along the slope
        for c in range(courses):
            t = (c + 0.5) / courses
            cy = center_y + side * half_y * (1.0 - t)
            cz = base_z + height_z * t + 0.018
            tile_col = shade(color, 0.90 + 0.16 * ((c % 2) * 0.6 + (side == 1) * 0.4))
            rbox(
                b,
                (center_x, cy, cz),
                (lx + 0.01, slope_len / courses * 1.05, 0.028),
                tile_col,
                rot=(-side * angle, 0.0, 0.0),
            )
    # Gable end infills at the two ends only
    gcol = gable_color or lin("#e8dcc4")
    steps = 5
    for end_x in (center_x - length_x * 0.47, center_x + length_x * 0.47):
        for i in range(steps):
            t = (i + 0.5) / steps
            w = width_y * (1.0 - t) * 0.94
            h = (height_z * 0.90) / steps
            if w > 0.05:
                b.box((end_x, center_y, base_z + t * height_z * 0.90), (0.05, w, h * 1.05), gcol)
    # Ridge cap
    b.cylinder(
        (center_x - lx * 0.5, center_y, base_z + height_z + 0.025),
        (center_x + lx * 0.5, center_y, base_z + height_z + 0.025),
        0.036,
        0.036,
        shade(color, 0.72),
        seg=6,
    )


def mullion_window(b: Builder, p, size=(0.04, 0.24, 0.28), rot_z=0.0, shutters=False, flower_box=False):
    """Recessed warm-lit paned window with cross-mullions, sill, optional shutters and flower box."""
    frame = lin("#3b2618")
    mullion = lin("#efe6d5")
    glow = lin("#ffd984")
    parted, back = bool(b.parts), b.current  # an editable model: frame, glass (`mw:glow`) and the shutters are their own parts
    if parted:
        b.part("window_frame")
    b.box(p, size, frame, bevel=0.004, rot_z=rot_z)
    dx = math.cos(rot_z) * 0.012
    dy = math.sin(rot_z) * 0.012
    if parted:
        b.part("window_glass", "glow")
    b.box((p[0] + dx, p[1] + dy, p[2]), (size[0], size[1] * 0.76, size[2] * 0.78), glow, rot_z=rot_z)
    if parted:
        b.part("window_frame")
    # Cross mullions
    b.box((p[0] + dx * 1.4, p[1] + dy * 1.4, p[2]), (size[0] * 0.5, 0.022, size[2] * 0.78), mullion, rot_z=rot_z)
    b.box((p[0] + dx * 1.4, p[1] + dy * 1.4, p[2]), (size[0] * 0.5, size[1] * 0.76, 0.022), mullion, rot_z=rot_z)
    # Wooden sill
    b.box((p[0] + dx * 1.6, p[1] + dy * 1.6, p[2] - size[2] * 0.52), (0.06, size[1] * 1.15, 0.035), frame, rot_z=rot_z)
    if shutters:
        sx = -math.sin(rot_z)
        sy = math.cos(rot_z)
        off = size[1] * 0.72
        for side in (-1, 1):
            b.box(
                (p[0] + dx + sx * side * off, p[1] + dy + sy * side * off, p[2]),
                (0.03, size[1] * 0.42, size[2] * 0.92),
                lin("#4c6345"),
                rot_z=rot_z,
            )
    if parted:
        b.current = back
    if flower_box:
        bx = p[0] + math.cos(rot_z) * 0.05
        by = p[1] + math.sin(rot_z) * 0.05
        bz = p[2] - size[2] * 0.60
        b.box((bx, by, bz), (0.07, size[1] * 1.08, 0.065), lin("#593a24"), bevel=0.004, rot_z=rot_z)
        ell(b, (bx, by, bz + 0.045), (0.04, size[1] * 0.42, 0.04), lin("#4a8239"), seg=6, rings=3)
        ell(b, (bx + dx, by + dy, bz + 0.06), (0.025, 0.025, 0.025), lin("#e85545"), seg=5, rings=3)


def timber_x_brace(b: Builder, center, width_u: float, height_z: float, color, along_x: bool = True):
    """Diagonal St. Andrew's cross timber bracing inside a wall bay."""
    diag = math.hypot(width_u, height_z) * 0.92
    ang = math.atan2(height_z, width_u)
    for sign in (-1, 1):
        if along_x:
            rbox(b, center, (diag, 0.035, 0.038), color, rot=(0.0, sign * ang, 0.0))
        else:
            rbox(b, center, (0.035, diag, 0.038), color, rot=(sign * ang, 0.0, 0.0))


def village_cottage() -> bpy.types.Object:
    """Half-timbered European cottage: ashlar stone plinth, oak X-braces, tiled roof, dormer, chimney, shutters."""
    b = Builder()
    stone = lin("#82786e")
    plaster = lin("#ede3ce")
    oak = lin("#452d1d")
    roof = lin("#a84c2e")

    # Editable parts (spec 13-authored-models): plinth, walls, timber, roof, dormer, chimney, door, windows (glass = `mw:glow`)
    b.part("plinth")
    # Stepped ashlar stone foundation plinth
    b.box((0, 0, 0.11), (1.20, 0.96, 0.22), stone, bevel=0.012)
    for i, sx in enumerate((-0.45, -0.15, 0.15, 0.45)):
        b.box((sx, 0, 0.11), (0.26, 0.98, 0.20), shade(stone, 0.90 + 0.14 * (i % 2)), bevel=0.006)
    # Main lime-plaster body
    b.part("walls")
    b.box((0, 0, 0.52), (1.12, 0.88, 0.62), plaster, bevel=0.006)

    # Exposed oak timber frame: corner posts, mid/top wall plates, studs, and diagonal X-braces
    b.part("timber")
    for sx in (-0.55, 0.55):
        for sy in (-0.43, 0.43):
            b.box((sx, sy, 0.52), (0.06, 0.06, 0.64), oak)
    for sz in (0.23, 0.81):
        b.box((0, 0, sz), (1.15, 0.91, 0.055), oak)
    for sy in (-0.44, 0.44):
        for sx in (-0.18, 0.18):
            b.box((sx, sy, 0.52), (0.045, 0.03, 0.60), oak)
        timber_x_brace(b, (-0.36, sy, 0.52), 0.34, 0.54, oak, along_x=True)
        timber_x_brace(b, (0.36, sy, 0.52), 0.34, 0.54, oak, along_x=True)

    # Steep terracotta tiled roof
    b.part("roof")
    tiled_roof(b, 0, 0, 0.82, 1.14, 0.90, 0.54, roof, overhang=0.11, courses=5)

    # Front dormer on +Y slope
    b.part("dormer")
    b.box((0.12, 0.24, 1.06), (0.28, 0.24, 0.24), plaster)
    tiled_roof(b, 0.12, 0.24, 1.17, 0.28, 0.24, 0.14, roof, overhang=0.04, courses=2)
    mullion_window(b, (0.12, 0.36, 1.07), size=(0.16, 0.04, 0.16), rot_z=PI * 0.5)

    # Brick/stone chimney with twin clay pots
    b.part("chimney")
    b.box((-0.44, -0.14, 0.88), (0.21, 0.21, 1.25), shade(stone, 0.86), bevel=0.008)
    b.box((-0.44, -0.14, 1.52), (0.25, 0.25, 0.06), shade(stone, 0.70), bevel=0.006)
    for py in (-0.18, -0.10):
        b.cylinder((-0.44, py, 1.55), (-0.44, py, 1.65), 0.035, 0.028, roof, seg=6)

    # Front oak door (+X) with stone steps and timber canopy
    b.part("door")
    b.box((0.62, 0, 0.04), (0.18, 0.32, 0.08), shade(stone, 0.82), bevel=0.006)
    b.box((0.565, 0, 0.35), (0.05, 0.24, 0.44), lin("#5c3a21"), bevel=0.005)
    rbox(b, (0.63, 0, 0.62), (0.18, 0.36, 0.04), roof, rot=(0.0, 0.25, 0.0))

    # Shuttered mullioned windows with flower boxes
    b.part("windows")
    mullion_window(b, (0.565, -0.26, 0.52), shutters=True, flower_box=True)
    mullion_window(b, (0.565, 0.26, 0.52), shutters=True, flower_box=True)
    mullion_window(b, (0, 0.445, 0.52), size=(0.24, 0.04, 0.26), rot_z=PI * 0.5, shutters=True, flower_box=True)
    mullion_window(b, (0, -0.445, 0.52), size=(0.24, 0.04, 0.26), rot_z=-PI * 0.5, shutters=True)

    b.morph("haut", (1.0, 1.0, 1.3))
    b.morph("large", (1.0, 1.3, 1.0))
    b.anchor("door", (0.6, 0.0, 0.3))
    b.anchor("chimney_top", (-0.44, -0.14, 1.68))
    return b.finish("village_cottage", BUDGET["village_cottage"], 0.36)


def village_tavern() -> bpy.types.Object:
    """Two-story stone-and-timber inn with jettied upper floor, Tudor X-braces, dormers, sign, and barrels."""
    b = Builder()
    stone = lin("#756e66")
    plaster = lin("#efe6d4")
    oak = lin("#3f291a")
    roof = lin("#404857")

    # Ground floor ashlar stone masonry
    b.box((0, 0, 0.27), (1.30, 0.98, 0.54), stone, bevel=0.012)
    # Jettied upper story
    b.box((0, 0, 0.82), (1.40, 1.08, 0.56), plaster, bevel=0.008)

    # Timber framing + diagonal braces on upper story
    for sx in (-0.69, 0.69):
        for sy in (-0.53, 0.53):
            b.box((sx, sy, 0.82), (0.06, 0.06, 0.58), oak)
    for sz in (0.56, 1.08):
        b.box((0, 0, sz), (1.42, 1.10, 0.06), oak)
    for sy in (-0.54, 0.54):
        b.box((0, sy, 0.82), (0.05, 0.03, 0.54), oak)
        timber_x_brace(b, (-0.34, sy, 0.82), 0.60, 0.48, oak, along_x=True)
        timber_x_brace(b, (0.34, sy, 0.82), 0.60, 0.48, oak, along_x=True)

    # Steep tiled slate roof + twin dormers
    tiled_roof(b, 0, 0, 1.10, 1.40, 1.08, 0.58, roof, overhang=0.11, courses=5)
    for dx in (-0.34, 0.34):
        b.box((dx, 0.30, 1.32), (0.24, 0.22, 0.22), plaster)
        tiled_roof(b, dx, 0.30, 1.42, 0.24, 0.22, 0.13, roof, overhang=0.03, courses=2)
        mullion_window(b, (dx, 0.41, 1.33), size=(0.14, 0.04, 0.15), rot_z=PI * 0.5)

    # Chimney stack
    b.box((-0.52, -0.22, 1.16), (0.21, 0.21, 1.25), shade(stone, 0.84), bevel=0.008)
    b.box((-0.52, -0.22, 1.80), (0.25, 0.25, 0.06), shade(stone, 0.70))

    # Entrance steps, oak door, hanging tavern sign, and barrels
    b.box((0.70, 0, 0.04), (0.22, 0.38, 0.08), shade(stone, 0.8))
    b.box((0.655, 0, 0.29), (0.05, 0.28, 0.44), lin("#59361f"))
    b.box((0.78, -0.36, 0.80), (0.22, 0.03, 0.03), lin("#2c2c34"))
    b.box((0.82, -0.36, 0.68), (0.16, 0.03, 0.16), lin("#cc8b3d"), bevel=0.004)
    for by in (0.28, 0.42):
        b.cylinder((0.73, by, 0.02), (0.73, by, 0.25), 0.075, 0.07, lin("#6e472b"), seg=8)
        b.cylinder((0.73, by, 0.18), (0.73, by, 0.20), 0.08, 0.08, lin("#2c2c34"), seg=8)

    # Windows
    mullion_window(b, (0.655, -0.28, 0.29))
    mullion_window(b, (0.705, -0.28, 0.82), shutters=True, flower_box=True)
    mullion_window(b, (0.705, 0.28, 0.82), shutters=True, flower_box=True)
    mullion_window(b, (-0.28, 0.545, 0.82), rot_z=PI * 0.5, shutters=True)
    mullion_window(b, (0.28, 0.545, 0.82), rot_z=PI * 0.5, shutters=True)

    return b.finish("village_tavern", BUDGET["village_tavern"], 0.36)


def village_chapel() -> bpy.types.Object:
    """Limestone village church with stepped buttresses, 4 tower corner pinnacles, spire, and timber lych-gate."""
    b = Builder()
    stone = lin("#b8b0a1")
    stone_d = lin("#8c8477")
    slate = lin("#3b4352")
    oak = lin("#4f311d")

    # Nave body + tiled slate roof
    b.box((-0.14, 0, 0.44), (1.10, 0.80, 0.88), stone, bevel=0.012)
    tiled_roof(b, -0.14, 0, 0.88, 1.10, 0.80, 0.46, slate, overhang=0.08, courses=4, gable_color=stone)

    # Stepped buttresses
    for bx in (-0.52, -0.14, 0.24):
        for sy in (-0.43, 0.43):
            b.box((bx, sy, 0.34), (0.12, 0.10, 0.68), stone_d, bevel=0.006)

    # 3-stage square bell tower at +X with string-course bands
    b.box((0.50, 0, 0.72), (0.48, 0.48, 1.44), stone, bevel=0.012)
    for bz in (0.55, 1.02, 1.46):
        b.box((0.50, 0, bz), (0.53, 0.53, 0.06), stone_d, bevel=0.006)
    # 4 corner stone pinnacles (like real English/European parish towers)
    for px in (0.30, 0.70):
        for py in (-0.20, 0.20):
            b.cylinder((px, py, 1.48), (px, py, 1.76), 0.055, 0.015, stone_d, seg=6)
    # Central tall octagonal spire + cross
    b.cylinder((0.50, 0, 1.49), (0.50, 0, 2.38), 0.24, 0.015, slate, seg=8)
    b.box((0.50, 0, 2.46), (0.03, 0.03, 0.18), lin("#d9b45b"))
    b.box((0.50, 0, 2.49), (0.03, 0.12, 0.03), lin("#d9b45b"))

    # Timber entrance porch (lych-gate style) + oak doors
    b.box((0.75, 0, 0.28), (0.05, 0.26, 0.46), oak, bevel=0.005)
    for py in (-0.16, 0.16):
        b.box((0.88, py, 0.22), (0.045, 0.045, 0.44), oak)
    tiled_roof(b, 0.82, 0, 0.44, 0.22, 0.38, 0.14, slate, overhang=0.03, courses=2, gable_color=oak)

    # Belfry openings & lancet windows
    for sy in (-0.245, 0.245):
        b.box((0.50, sy, 1.24), (0.14, 0.03, 0.22), lin("#26222c"))
    for bx in (-0.42, -0.14, 0.14):
        mullion_window(b, (bx, 0.405, 0.52), size=(0.14, 0.03, 0.32), rot_z=PI * 0.5)
        mullion_window(b, (bx, -0.405, 0.52), size=(0.14, 0.03, 0.32), rot_z=-PI * 0.5)

    return b.finish("village_chapel", BUDGET["village_chapel"], 0.35)


def village_windmill() -> bpy.types.Object:
    """Octagonal thatched/stone windmill with gallery, boat cap, fantail, and 4 lattice-rung sails."""
    b = Builder()
    thatch = lin("#968c7d")
    stone_d = lin("#706960")
    timber = lin("#4c3423")
    trim = lin("#4a6b48")
    canvas = lin("#f0c654")

    # Octagonal stone base & tapered body
    b.cylinder((0, 0, 0), (0, 0, 0.16), 0.56, 0.54, stone_d, seg=10)
    b.cylinder((0, 0, 0.16), (0, 0, 1.54), 0.51, 0.33, thatch, seg=10)
    # Gallery balcony
    b.cylinder((0, 0, 0.68), (0, 0, 0.74), 0.58, 0.58, timber, seg=10)
    for k in range(8):
        a = k * PI / 4
        b.box((math.cos(a) * 0.55, math.sin(a) * 0.55, 0.84), (0.04, 0.04, 0.20), trim)

    # Conical cap + rear fantail rudder (-X)
    b.cylinder((0, 0, 1.54), (0, 0, 1.98), 0.40, 0.02, shade(trim, 0.85), seg=10)
    b.cylinder((-0.26, 0, 1.72), (-0.58, 0, 1.88), 0.025, 0.018, timber, seg=5)
    for k in range(6):
        a = k * PI / 3
        b.box((-0.58, math.cos(a) * 0.11, 1.88 + math.sin(a) * 0.11), (0.015, 0.14, 0.07), canvas, rot_z=a)

    # Windshaft & 4 lattice sails with individual wooden rungs + shuttered canvas slats
    b.cylinder((0.28, 0, 1.44), (0.50, 0, 1.44), 0.07, 0.06, timber, seg=8)
    for k in range(4):
        a = k * PI / 2 + 0.35
        dy = math.cos(a)
        dz = math.sin(a)
        b.cylinder((0.46, 0, 1.44), (0.46, dy * 0.98, 1.44 + dz * 0.98), 0.032, 0.022, trim, seg=6)
        # 5 cross-rungs + canvas strip
        for r in range(5):
            dist = 0.25 + r * 0.16
            rbox(
                b,
                (0.47, dy * dist, 1.44 + dz * dist),
                (0.02, 0.024, 0.22),
                timber,
                rot=(a, 0.0, 0.0),
            )
        rbox(
            b,
            (0.48, dy * 0.58, 1.44 + dz * 0.58),
            (0.018, 0.68, 0.14),
            mix(canvas, lin("#e8dec8"), 0.3),
            rot=(a, 0.0, 0.12),
        )

    b.box((0.50, 0, 0.22), (0.06, 0.22, 0.36), shade(timber, 0.85))
    mullion_window(b, (0.41, 0, 1.12), size=(0.04, 0.16, 0.20))

    return b.finish("village_windmill", BUDGET["village_windmill"], 0.34)


def village_well() -> bpy.types.Object:
    """Cobblestone village well (ring of stones), water, oak A-frame, shingled roof, windlass & bucket."""
    b = Builder()
    stone = lin("#857e75")
    timber = lin("#523724")
    shingle = lin("#78452a")
    water = lin("#2a5061")

    # Ring of individual cobblestones
    for k in range(10):
        a = k * 2 * PI / 10
        for row, z in enumerate((0.09, 0.25)):
            ang = a + row * (PI / 10)
            b.box(
                (math.cos(ang) * 0.31, math.sin(ang) * 0.31, z),
                (0.14, 0.18, 0.16),
                shade(stone, 0.86 + 0.18 * ((k + row) % 2)),
                bevel=0.015,
                rot_z=ang,
            )
    b.cylinder((0, 0, 0.34), (0, 0, 0.39), 0.41, 0.41, shade(stone, 0.82), seg=12)
    b.cylinder((0, 0, 0.24), (0, 0, 0.26), 0.28, 0.28, water, seg=10)

    # Oak posts + windlass + hanging bucket
    for sy in (-0.34, 0.34):
        b.box((0, sy, 0.68), (0.07, 0.07, 0.72), timber)
    b.cylinder((0, -0.36, 0.78), (0, 0.36, 0.78), 0.03, 0.03, shade(timber, 0.85), seg=6)
    b.cylinder((0, 0, 0.56), (0, 0, 0.78), 0.012, 0.012, lin("#b5a489"), seg=4)
    b.cylinder((0, 0, 0.42), (0, 0, 0.56), 0.07, 0.09, shade(timber, 1.15), seg=8)

    tiled_roof(b, 0, 0, 1.02, 0.62, 0.76, 0.30, shingle, overhang=0.06, courses=3, gable_color=timber)

    return b.finish("village_well", BUDGET["village_well"], 0.35)


VILLAGE = {
    "village_cottage": village_cottage,
    "village_tavern": village_tavern,
    "village_chapel": village_chapel,
    "village_windmill": village_windmill,
    "village_well": village_well,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(VILLAGE)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = VILLAGE[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:16s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

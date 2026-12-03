"""Build realistic village models headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_village.py [--out apps/web/public/models] [--only village_cottage]

Reference photographs (Wikimedia Commons, `docs/reference/village/<model>/`, git-ignored; sources in `sources.json`):
black-and-white half-timbered houses of Sussex and Hesse (dark oak posts, studs and X-braces on cream lime plaster, a
red-brown clay-tile roof with mottled tiles, a rubble-stone plinth), a Tudor inn with close studding and a jettied upper
floor, a grey stone parish church with a battlemented tower, slate roof and lancet windows, a Dutch tower windmill (brick
base, dark tarred boards, a domed cap, lattice sails) and a village well (rubble ring, timber frame, shingle roof).

Every building is closed solids (`realistic_parts`): a gable body, a thick tiled roof whose cells are tinted one by one, and
timber members on top. Windows and bricks are painted as tones per cell, never as one flat colour. Length along +X, the
front (door, gable) toward +X, base on z = 0, one mesh (the cottage is parted, see `village_cottage`), raw vertex colours.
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
from realistic_parts import extrude_x, gable_roof, gable_wall, hv, lathe, masonry, rbox, stone_fn, vary, yawed  # noqa: E402

PI = math.pi
BUDGET = {
    "village_cottage": 3500,
    "village_tavern": 3500,
    "village_chapel": 3800,
    "village_windmill": 1500,
    "village_well": 1800,
}


def plaster_fn(base, damp=None, seed=0, patch=6.0):
    """Lime plaster: faint patches, rising damp near the ground."""
    damp = damp or lin("#a89b80")

    def fn(p, n):
        if n.z > 0.7 or n.z < -0.7:
            return shade(base, 0.8)
        u = p.x if abs(n.x) < 0.7 else p.y
        c = vary(base, 0.05, math.floor(u * patch), math.floor(p.z * patch), seed, warm=0.03)
        d = max(0.0, (0.5 - p.z) / 0.3)
        return mix(c, damp, 0.4 * min(1.0, d))

    return fn


def timber(b: Builder, center, size, color, idx, rot=(0.0, 0.0, 0.0)):
    """One oak member: a plain box (12 triangles) in its own tone."""
    return rbox(b, center, size, vary(color, 0.16, idx, 17, warm=0.04), rot)


def x_brace(b: Builder, center, width_u, height_z, color, idx, along_x=True):
    """Diagonal St Andrew's cross inside a wall bay (a pair of diagonal members)."""
    diag = math.hypot(width_u, height_z) * 0.96
    ang = math.atan2(height_z, width_u)
    for k, sign in enumerate((-1, 1)):
        if along_x:
            timber(b, center, (diag, 0.04, 0.036), color, idx + k, rot=(0.0, sign * ang, 0.0))
        else:
            timber(b, center, (0.04, diag, 0.036), color, idx + k, rot=(-sign * ang, 0.0, 0.0))


def mullion_window(b: Builder, p, size=(0.04, 0.24, 0.28), rot_z=0.0, shutters=False, flower_box=False, shutter=None, paint=None, detail=1):
    """Recessed lit window: dark frame, glowing glass, a leaded cross of white mullions, a lintel and sill, optional shutters
    and flower box. In a parted model the glass is the part `window_glass` (`mw:glow`)."""
    frame = lin("#3a2617")
    mullion = paint or lin("#ebe2cf")
    glow = lin("#ffd984")
    parted, back = bool(b.parts), b.current
    if parted:
        b.part("window_frame")
    b.box(p, size, frame, rot_z=rot_z)
    dx, dy = math.cos(rot_z) * 0.012, math.sin(rot_z) * 0.012
    sx, sy = -math.sin(rot_z), math.cos(rot_z)
    if parted:
        b.part("window_glass", "glow")
    b.box((p[0] + dx, p[1] + dy, p[2]), (size[0], size[1] * 0.78, size[2] * 0.8), glow, rot_z=rot_z)
    if parted:
        b.part("window_frame")
    q = (p[0] + dx * 1.4, p[1] + dy * 1.4, p[2])
    b.box(q, (size[0] * 0.5, 0.02, size[2] * 0.8), mullion, rot_z=rot_z)
    b.box(q, (size[0] * 0.5, size[1] * 0.78, 0.02), mullion, rot_z=rot_z)
    b.box((p[0] + dx * 1.7, p[1] + dy * 1.7, p[2] - size[2] * 0.54), (0.07, size[1] * 1.2, 0.034), shade(frame, 1.25), rot_z=rot_z)  # sill
    if detail:
        b.box((p[0] + dx * 1.7, p[1] + dy * 1.7, p[2] + size[2] * 0.54), (0.06, size[1] * 1.14, 0.03), shade(frame, 1.1), rot_z=rot_z)  # lintel
    if shutters:
        col = shutter or lin("#4c6a47")
        off = size[1] * 0.5 + 0.03
        for side in (-1, 1):
            c = vary(col, 0.1, int(p[0] * 50), int(p[1] * 50), side)
            b.box((p[0] + dx * 1.5 + sx * side * off, p[1] + dy * 1.5 + sy * side * off, p[2]), (0.026, size[1] * 0.34, size[2] * 0.94), c, rot_z=rot_z)
            for slat in (0.0,):  # horizontal ledges across the shutter boards
                b.box((p[0] + dx * 2.0 + sx * side * off, p[1] + dy * 2.0 + sy * side * off, p[2] + slat * size[2]), (0.03, size[1] * 0.34, 0.02), shade(c, 0.78), rot_z=rot_z)
    if parted:
        b.current = back
    if flower_box:
        bx, by, bz = p[0] + math.cos(rot_z) * 0.05, p[1] + math.sin(rot_z) * 0.05, p[2] - size[2] * 0.6
        b.box((bx, by, bz), (0.07, size[1] * 1.1, 0.06), lin("#5b3b25"), rot_z=rot_z)
        ell(b, (bx, by, bz + 0.04), (0.04, size[1] * 0.46, 0.035), lin("#4a8239"), seg=6, rings=3, amp=0.2, seed=2)
        for k, col in enumerate(("#e85545", "#f3d24a", "#f1f0ea", "#d6407a")):
            o = (k - 1.5) * size[1] * 0.26
            ell(b, (bx + dx + sx * o, by + dy + sy * o, bz + 0.065), (0.022, 0.022, 0.02), lin(col), seg=5, rings=3)


def stack(b: Builder, x0, x1, y0, y1, z0, z1, brick, seed):
    """A chimney stack: brick cells, a corbelled stone cap and two clay pots."""
    masonry(b, x0, x1, y0, y1, z0, z1, brick, seed=seed, cell=0.105, course=0.075, amount=0.2, warm=0.08, top=shade(brick, 0.7))
    cap = lin("#9a9286")
    b.box(((x0 + x1) / 2, (y0 + y1) / 2, z1 + 0.02), (x1 - x0 + 0.05, y1 - y0 + 0.05, 0.045), cap)
    b.box(((x0 + x1) / 2, (y0 + y1) / 2, z1 - 0.04), (x1 - x0 + 0.025, y1 - y0 + 0.025, 0.03), shade(cap, 0.9))
    for k, py in enumerate((y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.7)):
        pot = vary(lin("#b4572f"), 0.12, k, seed)
        b.cylinder(((x0 + x1) / 2, py, z1 + 0.04), ((x0 + x1) / 2, py, z1 + 0.15 + 0.02 * k), 0.034, 0.028, pot, seg=7)
        b.cylinder(((x0 + x1) / 2, py, z1 + 0.15 + 0.02 * k), ((x0 + x1) / 2, py, z1 + 0.17 + 0.02 * k), 0.038, 0.038, shade(pot, 0.8), seg=7)


def dormer(b: Builder, x, side, roof_slope_y0, y_front, wall_z, eave_z, apex_z, hw, tile, plaster, win_z, seed, window_size=(0.04, 0.15, 0.17)):
    """A gabled dormer on the +y (side=1) or -y (side=-1) slope, centred at world x, front face at |y| = y_front."""
    yaw = PI / 2 if side > 0 else -PI / 2
    depth = (roof_slope_y0, y_front)

    def body():
        gable_wall(b, depth[0], depth[1], hw, wall_z, eave_z, apex_z, plaster, cols=3, rows=2)

    yawed(b, (0.0, 0.0), yaw, body, shift=(x, 0.0))
    slope = (apex_z - eave_z) / hw
    ov = 0.035
    hy = hw + ov
    drop = 0.04 * math.hypot(hy, slope * hy) / hy
    base_z = eave_z - slope * ov + drop
    yawed(b, (0.0, 0.0), yaw, lambda: gable_roof(b, (depth[0] + depth[1]) / 2 + 0.02, 0.0, base_z, depth[1] - depth[0] + 0.0, 2 * hw, slope * hy, tile, overhang=ov, courses=3, seed=seed, thick=0.04, cell=0.07), shift=(x, 0.0))
    mullion_window(b, (x, side * (y_front + 0.002), win_z), size=window_size, rot_z=side * PI / 2)


def village_cottage() -> bpy.types.Object:
    """Half-timbered gable-front cottage of Sussex and Hesse: rubble-stone plinth, cream lime plaster in patches, dark oak
    posts, sill and plate, St Andrew's crosses in the long bays and a king-post gable, a thick red-brown tile roof (each
    tile cell its own tone, moss in places), a brick chimney with two pots, a gabled dormer, a planked oak door under a
    little canopy and shuttered, leaded, flower-boxed windows (1.36 long x 1.12 wide x 1.65 high).
    Editable parts (spec 13-authored-models): plinth, walls, timber, roof, dormer, chimney, door, windows (glass = `mw:glow`);
    shape keys `haut`, `large`; anchors `door`, `chimney_top`."""
    b = Builder()
    stone = lin("#857a6b")
    plaster = lin("#ece1c8")
    oak = lin("#3b2717")
    tile = lin("#b0553a")
    brick = lin("#a05a40")

    b.part("plinth")
    masonry(b, -0.60, 0.60, -0.48, 0.48, 0.0, 0.22, stone, seed=1, cell=0.15, course=0.075, amount=0.13, warm=0.06, moss=lin("#62784a"), moss_below=0.08)

    b.part("walls")
    gable_wall(b, -0.56, 0.56, 0.44, 0.20, 0.886, 1.30, plaster_fn(plaster, seed=3), cols=8, rows=4)

    b.part("timber")
    sx = (-0.55, -0.19, 0.19, 0.55)
    for si, sy in enumerate((-0.445, 0.445)):  # the two long sides
        for i, px in enumerate(sx):
            timber(b, (px, sy, 0.54), (0.055, 0.045, 0.68), oak, si * 10 + i)
        timber(b, (0, sy, 0.235), (1.14, 0.045, 0.05), oak, si * 10 + 5)
        timber(b, (0, sy, 0.87), (1.14, 0.045, 0.05), oak, si * 10 + 6)
        x_brace(b, (-0.37, sy, 0.55), 0.30, 0.56, oak, si * 10 + 7)
        x_brace(b, (0.37, sy, 0.55), 0.30, 0.56, oak, si * 10 + 8)
        timber(b, (0, sy, 0.55), (0.30, 0.04, 0.04), oak, si * 10 + 9)
    for ei, ex in enumerate((-0.565, 0.565)):  # front and rear gables
        for i, py in enumerate((-0.445, -0.145, 0.145, 0.445) if ex > 0 else (-0.445, 0.0, 0.445)):
            timber(b, (ex, py, 0.54), (0.045, 0.055, 0.68), oak, 40 + ei * 8 + i)
        timber(b, (ex, 0, 0.235), (0.045, 0.94, 0.05), oak, 60 + ei)
        timber(b, (ex, 0, 0.87), (0.05, 0.94, 0.055), oak, 62 + ei)  # tie beam
        timber(b, (ex, 0, 1.03), (0.045, 0.60, 0.04), oak, 64 + ei)  # collar
        timber(b, (ex, 0, 1.08), (0.045, 0.045, 0.43), oak, 66 + ei)  # king post
        for sgn in (-1, 1):
            ang = math.atan2(1.30 - 0.886, 0.44)
            timber(b, (ex, sgn * 0.22, 1.09), (0.045, 0.52, 0.04), oak, 68 + ei + (sgn > 0), rot=(-sgn * ang, 0.0, 0.0))
        if ex < 0:
            x_brace(b, (ex, -0.22, 0.55), 0.28, 0.56, oak, 80, along_x=False)
            x_brace(b, (ex, 0.22, 0.55), 0.28, 0.56, oak, 82, along_x=False)

    b.part("roof")
    gable_roof(b, 0, 0, 0.82, 1.12, 0.90, 0.54, tile, overhang=0.11, courses=6, gable_color=lin("#8a4a34"), seed=5, moss=lin("#6d7f45"))

    b.part("dormer")
    dormer(b, 0.12, 1, 0.12, 0.40, 0.97, 1.12, 1.24, 0.13, tile, plaster_fn(plaster, seed=4), 1.06, 9)

    b.part("chimney")
    stack(b, -0.545, -0.335, -0.245, -0.035, 0.9, 1.50, brick, 7)

    b.part("door")
    b.box((0.64, 0, 0.035), (0.20, 0.34, 0.07), shade(stone, 0.85))
    b.box((0.60, 0, 0.09), (0.12, 0.30, 0.04), shade(stone, 0.95))
    for k in range(4):  # planks
        b.box((0.568, -0.09 + k * 0.06, 0.37), (0.04, 0.056, 0.46), vary(lin("#6a4426"), 0.14, k, 3))
    for z in (0.22, 0.5):  # iron strap hinges
        b.box((0.592, 0, z), (0.01, 0.2, 0.025), lin("#25252a"))
    b.cylinder((0.595, 0.07, 0.36), (0.595, 0.07, 0.36), 0.02, 0.02, lin("#25252a"), seg=6)
    ell(b, (0.595, 0.075, 0.36), (0.012, 0.012, 0.012), lin("#2c2a2a"), seg=5, rings=3)
    rbox(b, (0.63, 0, 0.64), (0.18, 0.34, 0.035), tile, rot=(0.0, 0.3, 0.0))
    for py in (-0.15, 0.15):  # canopy brackets
        rbox(b, (0.60, py, 0.58), (0.03, 0.03, 0.12), oak, rot=(0.0, -0.5, 0.0))

    b.part("windows")
    mullion_window(b, (0.565, -0.28, 0.52), size=(0.04, 0.17, 0.26), shutters=True, flower_box=True, shutter=lin("#4c6a47"))
    mullion_window(b, (0.565, 0.28, 0.52), size=(0.04, 0.17, 0.26), shutters=True, flower_box=True, shutter=lin("#4c6a47"))
    mullion_window(b, (0, 0.445, 0.50), size=(0.24, 0.04, 0.24), rot_z=PI * 0.5, shutters=True, flower_box=True, shutter=lin("#6a4f3a"))
    mullion_window(b, (0, -0.445, 0.50), size=(0.24, 0.04, 0.24), rot_z=-PI * 0.5, shutters=True, shutter=lin("#6a4f3a"))
    mullion_window(b, (0.565, 0, 1.0), size=(0.04, 0.10, 0.13))  # attic light in the front gable

    b.morph("haut", (1.0, 1.0, 1.3))
    b.morph("large", (1.0, 1.3, 1.0))
    b.anchor("door", (0.6, 0.0, 0.3))
    b.anchor("chimney_top", (-0.44, -0.14, 1.68))
    return b.finish("village_cottage", BUDGET["village_cottage"], 0.36)


def village_tavern() -> bpy.types.Object:
    """Tudor inn after the black-and-white inns of England (1.40 x 1.12 x 1.9): a rubble-stone ground floor, a jettied upper
    floor of close-studded oak on cream plaster resting on a bressummer and brackets, a blue-slate roof with two dormers,
    a chimney, an oak door in a stone step, a hanging painted sign on an iron bracket, two barrels and leaded windows."""
    b = Builder()
    stone = lin("#8a7f6c")
    plaster = lin("#efe5cf")
    oak = lin("#2f2016")
    slate = lin("#4a5262")
    brick = lin("#94533c")

    masonry(b, -0.62, 0.62, -0.47, 0.47, 0.0, 0.54, stone, seed=11, cell=0.15, course=0.09, amount=0.12, warm=0.06, moss=lin("#5f7545"), moss_below=0.12)
    gable_wall(b, -0.70, 0.70, 0.55, 0.52, 1.135, 1.62, plaster_fn(plaster, seed=12, patch=5), cols=8, rows=4)
    # the jetty: a bressummer on the front and sides, resting on brackets
    timber(b, (0.70, 0, 0.56), (0.06, 1.16, 0.075), oak, 1)
    timber(b, (0, 0.55, 0.56), (1.46, 0.06, 0.075), oak, 2)
    timber(b, (0, -0.55, 0.56), (1.46, 0.06, 0.075), oak, 3)
    for k, py in enumerate((-0.4, -0.2, 0.0, 0.2, 0.4)):
        rbox(b, (0.655, py, 0.485), (0.04, 0.04, 0.1), vary(oak, 0.1, k, 4), rot=(0.0, 0.5, 0.0))
    # upper floor: close studding on the long sides, and a plate
    for si, sy in enumerate((-0.555, 0.555)):
        for i in range(8):
            timber(b, (-0.62 + i * 0.178, sy, 0.84), (0.045, 0.04, 0.54), oak, si * 20 + i)
        timber(b, (0, sy, 1.12), (1.42, 0.045, 0.05), oak, 50 + si)
        timber(b, (0, sy, 0.84), (1.42, 0.04, 0.04), oak, 52 + si)
        for k, px in enumerate((-0.38, 0.38)):
            rbox(b, (px, sy, 0.84), (0.04, 0.04, 0.52), oak, rot=(0.0, 0.6 * (1 if k else -1), 0.0))
    for ei, ex in enumerate((-0.705, 0.705)):  # gable ends: studs, tie beam, king post, braces
        for i, py in enumerate((-0.55, -0.33, -0.11, 0.11, 0.33, 0.55)):
            timber(b, (ex, py, 0.84), (0.045, 0.045, 0.54), oak, 60 + ei * 8 + i)
        timber(b, (ex, 0, 1.12), (0.05, 1.14, 0.055), oak, 70 + ei)
        timber(b, (ex, 0, 1.25), (0.045, 0.7, 0.04), oak, 72 + ei)
        timber(b, (ex, 0, 1.38), (0.045, 0.045, 0.5), oak, 74 + ei)
        for sgn in (-1, 1):
            ang = math.atan2(1.62 - 1.135, 0.55)
            timber(b, (ex, sgn * 0.28, 1.30), (0.045, 0.6, 0.04), oak, 76 + ei + (sgn > 0), rot=(-sgn * ang, 0.0, 0.0))
    gable_roof(b, 0, 0, 1.10, 1.40, 1.10, 0.58, slate, overhang=0.11, courses=5, gable_color=lin("#33394a"), seed=13, cell=0.12)
    for k, dx in enumerate((-0.34, 0.34)):
        dormer(b, dx, 1, 0.22, 0.52, 1.15, 1.33, 1.46, 0.13, slate, plaster_fn(plaster, seed=14 + k), 1.28, 20 + k, window_size=(0.04, 0.16, 0.18))
    stack(b, -0.63, -0.41, -0.33, -0.11, 1.0, 1.84, brick, 15)
    # entrance: stone step, planked oak door with a stone lintel, a lantern
    b.box((0.69, 0, 0.04), (0.22, 0.4, 0.08), shade(stone, 0.85))
    for k in range(5):
        b.box((0.625, -0.1 + k * 0.05, 0.3), (0.045, 0.048, 0.46), vary(lin("#5a3820"), 0.14, k, 6))
    b.box((0.64, 0, 0.55), (0.07, 0.3, 0.05), lin("#9a9283"))
    b.box((0.64, -0.18, 0.28), (0.05, 0.05, 0.56), lin("#9a9283"))
    b.box((0.64, 0.18, 0.28), (0.05, 0.05, 0.56), lin("#9a9283"))
    for z in (0.18, 0.4):
        b.box((0.65, 0, z), (0.012, 0.22, 0.025), lin("#25252a"))
    # the hanging sign
    b.box((0.76, -0.40, 0.84), (0.2, 0.03, 0.03), lin("#2c2c34"))
    rbox(b, (0.70, -0.40, 0.76), (0.18, 0.025, 0.04), lin("#2c2c34"), rot=(0.0, -0.7, 0.0))
    b.box((0.84, -0.40, 0.72), (0.02, 0.012, 0.06), lin("#2c2c34"))
    b.box((0.84, -0.40, 0.62), (0.025, 0.2, 0.2), lin("#c0843a"))
    ell(b, (0.855, -0.40, 0.62), (0.008, 0.07, 0.07), lin("#b02f2a"), seg=8, rings=4)
    ell(b, (0.862, -0.40, 0.62), (0.008, 0.04, 0.04), lin("#f1dfa0"), seg=7, rings=3)
    for k, by in enumerate((0.3, 0.44)):  # barrels with hoops
        b.cylinder((0.78, by, 0.0), (0.78, by, 0.09), 0.068, 0.082, vary(lin("#6e472b"), 0.1, k, 8), seg=9, cap=False)
        b.cylinder((0.78, by, 0.09), (0.78, by, 0.2), 0.082, 0.066, vary(lin("#6e472b"), 0.1, k, 9), seg=9)
        for z in (0.04, 0.16):
            ring_r = 0.07 + 0.012 * (1 - abs(z - 0.1) / 0.1)
            b.cylinder((0.78, by, z), (0.78, by, z + 0.014), ring_r + 0.003, ring_r + 0.003, lin("#2c2c34"), seg=9, cap=False)
    # windows
    mullion_window(b, (0.625, -0.31, 0.30), size=(0.04, 0.2, 0.22), paint=lin("#8e887c"))
    mullion_window(b, (0.625, 0.31, 0.30), size=(0.04, 0.2, 0.22), paint=lin("#8e887c"))
    mullion_window(b, (0.725, -0.27, 0.86), size=(0.04, 0.22, 0.26), shutters=True, flower_box=True, shutter=lin("#3f5b3d"), paint=lin("#2f2016"))
    mullion_window(b, (0.725, 0.27, 0.86), size=(0.04, 0.22, 0.26), shutters=True, flower_box=True, shutter=lin("#3f5b3d"), paint=lin("#2f2016"))
    for k, px in enumerate((-0.38, 0.0, 0.38)):
        mullion_window(b, (px, 0.575, 0.86), size=(0.22, 0.04, 0.24), rot_z=PI * 0.5, paint=lin("#2f2016"), detail=0)
        mullion_window(b, (px, -0.575, 0.86), size=(0.22, 0.04, 0.24), rot_z=-PI * 0.5, paint=lin("#2f2016"), detail=0)
    mullion_window(b, (0.725, 0, 1.4), size=(0.04, 0.12, 0.14), paint=lin("#2f2016"), detail=0)
    return b.finish("village_tavern", BUDGET["village_tavern"], 0.36)


def pointed_window(b: Builder, cx, cy, z0, w, h, axis, glass, surround):
    """A lancet window in a wall: a dark pane with a pointed top, a stone surround. `axis` is 'y' for the +/-y walls
    (the pane faces +/-y), 'x' for the end walls."""
    sign = 1 if cy >= 0 else -1
    if axis == "y":
        t = (0.03, w, h)
        b.box((cx, cy + sign * 0.006, z0 + h / 2), (w * 1.5, 0.03, h), surround)
        b.box((cx, cy + sign * 0.014, z0 + h / 2), (w, 0.03, h), glass)
        rbox(b, (cx, cy + sign * 0.014, z0 + h), (w * 0.72, 0.03, w * 0.72), glass, rot=(0.0, PI / 4, 0.0))
        rbox(b, (cx, cy + sign * 0.006, z0 + h + 0.01), (w * 1.07, 0.03, w * 1.07), surround, rot=(0.0, PI / 4, 0.0))
    else:
        b.box((cx + sign * 0.006, cy, z0 + h / 2), (0.03, w * 1.5, h), surround)
        b.box((cx + sign * 0.014, cy, z0 + h / 2), (0.03, w, h), glass)
        rbox(b, (cx + sign * 0.014, cy, z0 + h), (0.03, w * 0.72, w * 0.72), glass, rot=(PI / 4, 0.0, 0.0))
        rbox(b, (cx + sign * 0.006, cy, z0 + h + 0.01), (0.03, w * 1.07, w * 1.07), surround, rot=(PI / 4, 0.0, 0.0))


def village_chapel() -> bpy.types.Object:
    """Grey limestone parish church (1.7 long x 0.8 wide x 2.5 high): a nave under a blue-slate roof, a lower chancel to
    the rear, stepped buttresses, lancet windows with stone surrounds, a battlemented west tower with belfry louvres and
    corner pinnacles carrying an octagonal slate spire with a gilded cross, and a timber porch with an oak door. Stone is
    cut into cells of weathered tones, with lichen near the ground."""
    b = Builder()
    stone = lin("#b0a58e")
    stone_d = lin("#8c8576")
    trim = lin("#c3bba8")
    slate = lin("#454e5f")
    oak = lin("#4a2f1c")
    glass = lin("#2b3345")
    lichen = lin("#85905a")

    # nave and chancel (x < 0.3)
    gable_wall(b, -0.55, 0.30, 0.40, 0.0, 0.88, 1.20, stone_fn(stone, 21, 0.12, 0.085, 0.1, 0.05, lichen, 0.18), cols=7, rows=8)
    gable_roof(b, -0.125, 0, 0.88, 0.85, 0.80, 0.32, slate, overhang=0.08, courses=6, gable_color=stone, seed=22)
    masonry(b, -0.80, -0.50, -0.27, 0.27, 0.0, 0.66, stone, seed=23, cell=0.12, course=0.085, amount=0.1, moss=lichen, moss_below=0.15)
    gable_roof(b, -0.65, 0, 0.66, 0.30, 0.54, 0.22, slate, overhang=0.06, courses=4, gable_color=stone, seed=24)
    # buttresses, two steps each
    for bx in (-0.45, -0.17, 0.11):
        for sy in (-0.425, 0.425):
            b.box((bx, sy, 0.3), (0.1, 0.07, 0.6), stone_d)
            b.box((bx, sy * 1.07, 0.2), (0.1, 0.05, 0.4), shade(stone_d, 0.94))
            rbox(b, (bx, sy * 0.99, 0.62), (0.1, 0.075, 0.08), shade(stone_d, 1.1), rot=(sy * -0.8, 0.0, 0.0))
    # lancet windows
    for bx in (-0.31, -0.03):
        for sy in (-0.4, 0.4):
            pointed_window(b, bx, sy, 0.3, 0.1, 0.34, "y", glass, trim)
    pointed_window(b, -0.805, 0.0, 0.2, 0.1, 0.28, "x", glass, trim)

    # the tower (x 0.26 .. 0.74)
    masonry(b, 0.26, 0.74, -0.24, 0.24, 0.0, 1.44, stone, seed=25, cell=0.12, course=0.085, amount=0.1, warm=0.06, moss=lichen, moss_below=0.2)
    for bz in (0.55, 1.0):
        b.box((0.50, 0, bz), (0.53, 0.53, 0.04), stone_d)
    # battlements
    b.box((0.50, 0, 1.46), (0.54, 0.54, 0.06), trim)
    for k in range(12):
        a = k
        side = k // 3
        o = -0.19 + (k % 3) * 0.19
        px, py = [(0.50 + o, -0.25), (0.75, o), (0.50 - o, 0.25), (0.25, -o)][side]
        b.box((px, py, 1.53), (0.09, 0.09, 0.09), vary(stone_d, 0.08, k, 3))
    for px in (0.30, 0.70):
        for py in (-0.20, 0.20):
            b.cylinder((px, py, 1.5), (px, py, 1.74), 0.05, 0.012, stone_d, seg=6)
    # octagonal spire, belfry louvres, cross
    _spire(b, [(0.0, 2.34), (0.04, 2.2), (0.085, 2.0), (0.135, 1.8), (0.18, 1.62), (0.215, 1.5), (0.0, 1.5)], slate)
    b.box((0.50, 0, 2.43), (0.025, 0.025, 0.2), lin("#d9b45b"))
    b.box((0.50, 0, 2.47), (0.025, 0.1, 0.025), lin("#d9b45b"))
    for sy in (-1, 1):
        b.box((0.50, sy * 0.246, 1.2), (0.13, 0.03, 0.24), lin("#26222c"))
        for k in range(4):
            b.box((0.50, sy * 0.256, 1.1 + k * 0.06), (0.11, 0.02, 0.025), shade(stone_d, 0.8))
    for sx in (-1, 1):
        b.box((0.50 + sx * 0.246, 0, 1.2), (0.03, 0.13, 0.24), lin("#26222c"))
    b.box((0.50, 0.236, 0.9), (0.1, 0.028, 0.3), trim)
    b.box((0.50, 0.246, 0.9), (0.06, 0.03, 0.26), glass)

    # porch on the front of the tower
    gable_roof(b, 0.83, 0, 0.44, 0.2, 0.36, 0.16, slate, overhang=0.04, courses=3, gable_color=oak, seed=27)
    b.box((0.75, 0, 0.26), (0.04, 0.24, 0.46), lin("#3b2417"))
    for k in range(4):
        b.box((0.77, -0.09 + k * 0.06, 0.24), (0.03, 0.054, 0.42), vary(oak, 0.16, k, 28))
    rbox(b, (0.77, 0, 0.5), (0.03, 0.17, 0.17), vary(oak, 0.1, 1, 29), rot=(PI / 4, 0.0, 0.0))
    for py in (-0.17, 0.17):
        b.box((0.89, py, 0.22), (0.045, 0.045, 0.44), oak)
        b.box((0.89, py * 0.9, 0.06), (0.1, 0.08, 0.04), stone_d)
    b.box((0.83, 0, 0.0), (0.22, 0.4, 0.03), shade(stone_d, 0.85))
    return b.finish("village_chapel", BUDGET["village_chapel"], 0.35)


def _spire(b: Builder, profile, slate) -> None:
    """The tower spire: an octagonal pyramid in banded slate (turned about the tower axis x=0.5, y=0)."""

    def fn(p, n):
        ang = math.floor((math.atan2(p.y, p.x) + PI) * 8 / (2 * PI))
        return vary(slate, 0.09, int(p.z * 10), ang, 26)

    before = set(b.bm.verts)
    lathe(b, profile, 8, fn, phase=PI / 8)
    new = [v for v in b.bm.verts if v not in before]
    import bmesh as _bm

    _bm.ops.translate(b.bm, verts=new, vec=(0.5, 0.0, 0.0))


def village_windmill() -> bpy.types.Object:
    """Dutch tower windmill (photos: a brick-based tower with dark tarred boards and a lattice-sailed cap): a brick base,
    an octagonal tapering body of dark tarred boards, a low gallery, a domed cap with a tail pole and fantail, and four
    lattice sails on a windshaft at (0.46, 0, 1.44). The sails are the vertices the app's `spin` mode turns: they stay in
    front of x = 0.46 and nothing else of the model does (the gallery is below the spin height).
    Sail radius 0.98, tower radius 0.56 at the foot."""
    b = Builder()
    brick = lin("#8c4d39")
    board = lin("#5d4838")
    cap_col = lin("#3d4a3c")
    timber_c = lin("#4a3322")
    canvas = lin("#eadfc6")

    def tower(p, n):
        if p.z < 0.52:
            c = vary(brick, 0.2, int(math.atan2(p.y, p.x) * 6), int(p.z * 20), 31, warm=0.08)
            return mix(c, lin("#657a47"), 0.4 * max(0.0, hv(int(math.atan2(p.y, p.x) * 6), 3)) * max(0.0, (0.16 - p.z) / 0.16))
        k = int(math.floor(math.atan2(p.y, p.x) * 8 / PI))
        c = vary(board, 0.16, k, int(p.z * 4), 32, warm=0.05)
        return c

    prof = [(0.0, 0.0), (0.57, 0.0), (0.56, 0.16), (0.52, 0.52), (0.5, 0.54), (0.47, 0.56)]
    for z in range(1, 6):
        t = z / 5
        prof.append((0.47 - 0.15 * t, 0.56 + 0.98 * t))
    prof += [(0.33, 1.54), (0.0, 1.54)]
    lathe(b, prof, 12, tower, phase=PI / 12)
    # gallery: a floor ring, a handrail on posts, all below the spin height (z < 0.49)
    lathe(b, [(0.62, 0.27), (0.62, 0.31), (0.5, 0.31), (0.5, 0.27)], 12, lambda p, n: vary(timber_c, 0.12, int(p.x * 9), int(p.y * 9), 33), closed=True, phase=PI / 12)
    for k in range(8):
        a = k * 2 * PI / 8 + PI / 12
        b.box((math.cos(a) * 0.6, math.sin(a) * 0.6, 0.38), (0.03, 0.03, 0.14), vary(timber_c, 0.12, k, 34))
    lathe(b, [(0.615, 0.44), (0.615, 0.46), (0.585, 0.46), (0.585, 0.44)], 12, lambda p, n: shade(timber_c, 1.15), closed=True, phase=PI / 12)
    # a cap: low dome with a rim, banded like lead/thatch
    capfn = lambda p, n: vary(cap_col, 0.14, int(p.z * 14), int(math.atan2(p.y, p.x) * 6), 35)  # noqa: E731
    lathe(b, [(0.0, 1.54), (0.41, 1.54), (0.42, 1.6), (0.38, 1.72), (0.29, 1.84), (0.16, 1.93), (0.0, 1.98)], 12, capfn, phase=PI / 12)
    # tail pole and fantail (a small wheel in the x-z plane, inside x >= -0.58)
    rbox(b, (-0.36, 0, 1.76), (0.42, 0.03, 0.03), timber_c, rot=(0.0, 0.25, 0.0))
    for k in range(6):
        a = k * PI / 3 + 0.3
        rbox(b, (-0.47 + math.cos(a) * 0.075, 0.0, 1.84 + math.sin(a) * 0.075), (0.05, 0.016, 0.15), shade(canvas, 0.9), rot=(0.0, -a + PI / 2, 0.0))
    ell(b, (-0.47, 0, 1.84), (0.02, 0.025, 0.02), timber_c, seg=5, rings=3)
    # windshaft and four lattice sails
    b.cylinder((0.26, 0, 1.44), (0.50, 0, 1.44), 0.075, 0.06, timber_c, seg=8)
    ell(b, (0.48, 0, 1.44), (0.05, 0.065, 0.065), shade(timber_c, 0.8), seg=8, rings=5)
    for k in range(4):
        a = k * PI / 2 + 0.35
        dy, dz = math.cos(a), math.sin(a)
        uy, uz = -math.sin(a), math.cos(a)
        b.cylinder((0.48, 0, 1.44), (0.48, dy * 0.98, 1.44 + dz * 0.98), 0.034, 0.022, timber_c, seg=6)  # the stock
        for r in range(5):  # cross bars of the lattice, trailing frame
            dist = 0.26 + r * 0.15
            rbox(b, (0.495, dy * dist + uy * 0.1, 1.44 + dz * dist + uz * 0.1), (0.016, 0.022, 0.22), vary(timber_c, 0.15, k, r), rot=(a, 0.0, 0.0))
        for off in (0.0, 0.2):  # leading and trailing rails
            rbox(b, (0.50, dy * 0.6 + uy * off, 1.44 + dz * 0.6 + uz * off), (0.018, 0.72, 0.02), timber_c, rot=(a, 0.0, 0.0))
        for r in (1, 3):  # canvas patches stretched on the lattice
            dist = 0.26 + r * 0.125 + 0.06
            rbox(b, (0.505, dy * dist + uy * 0.1, 1.44 + dz * dist + uz * 0.1), (0.008, 0.11, 0.24), vary(canvas, 0.08, k, r, 40), rot=(a, 0.0, 0.0))
    # door and a window
    b.box((0.52, 0, 0.14), (0.08, 0.2, 0.28), lin("#3a2619"))
    b.box((0.5, 0, 0.3), (0.06, 0.26, 0.04), lin("#3a2619"))
    mullion_window(b, (0.41, 0, 1.12), size=(0.04, 0.14, 0.18), paint=lin("#d9cdb4"), detail=0)
    return b.finish("village_windmill", BUDGET["village_windmill"], 0.34)


def village_well() -> bpy.types.Object:
    """Village well (photos: a rubble-stone ring with an oak frame under a shingle roof): a ring of rough stone in
    tones of grey and ochre with moss at the foot, a flat coping, dark inner wall and still water, two oak posts with a
    windlass, a crank handle, a rope and a bucket, under a shingled gable roof."""
    b = Builder()
    stone = lin("#857e72")
    timber_c = lin("#523724")
    shingle = lin("#7d4a2e")
    moss = lin("#62784a")

    def ring(p, n):
        if n.z > 0.7:
            return vary(shade(stone, 1.1), 0.1, int(p.x * 20), int(p.y * 20), 41)
        a = math.atan2(p.y, p.x)
        if math.hypot(p.x, p.y) < 0.3:
            return shade(stone, 0.4)
        c = vary(stone, 0.22, int(a * 9), int(p.z * 16), 42, warm=0.08)
        if p.z < 0.12:
            c = mix(c, moss, 0.5 * max(0.0, hv(int(a * 9), 5)) + 0.15)
        return c

    prof = [(0.28, 0.0), (0.4, 0.0), (0.405, 0.1), (0.4, 0.2), (0.41, 0.3), (0.42, 0.37), (0.42, 0.4), (0.3, 0.4), (0.29, 0.3), (0.28, 0.2)]
    lathe(b, prof, 18, ring, closed=True, phase=PI / 18)
    for k in range(10):  # coping stones
        a = k * 2 * PI / 10
        b.box((math.cos(a) * 0.355, math.sin(a) * 0.355, 0.41), (0.15, 0.13, 0.04), vary(shade(stone, 1.12), 0.14, k, 43), rot_z=a + PI / 2)
    b.cylinder((0, 0, 0.17), (0, 0, 0.19), 0.285, 0.285, lin("#2d4f5f"), seg=14)  # the water
    for sy in (-1, 1):
        b.box((0, sy * 0.33, 0.7), (0.07, 0.07, 0.62), vary(timber_c, 0.14, sy, 44))
        b.box((0, sy * 0.33, 0.395), (0.12, 0.12, 0.03), shade(stone, 0.8))
    b.cylinder((0, -0.4, 0.78), (0, 0.4, 0.78), 0.032, 0.032, shade(timber_c, 0.85), seg=7)
    b.cylinder((0, 0.4, 0.78), (0, 0.46, 0.78), 0.012, 0.012, lin("#2c2c30"), seg=5)
    b.box((0, 0.46, 0.72), (0.02, 0.02, 0.12), lin("#2c2c30"))
    b.cylinder((0, 0.0, 0.52), (0, 0.0, 0.76), 0.008, 0.008, lin("#b5a489"), seg=4)  # the rope
    b.cylinder((0, 0.0, 0.43), (0, 0.0, 0.52), 0.055, 0.07, vary(timber_c, 0.1, 1, 45), seg=8)  # the bucket
    b.cylinder((0, 0.0, 0.5), (0, 0.0, 0.512), 0.072, 0.072, lin("#2c2c30"), seg=8)
    gable_roof(b, 0, 0, 1.02, 0.62, 0.76, 0.30, shingle, overhang=0.06, courses=5, gable_color=timber_c, seed=46, cell=0.06)
    for sy in (-1, 1):  # braces between posts and roof
        rbox(b, (0, sy * 0.33, 0.93), (0.04, 0.04, 0.2), timber_c, rot=(0.0, 0.0, 0.0))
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

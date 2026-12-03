"""Build the fantasy models of Music World headlessly with Blender (I40, "Enchanted Realm").

    python -I scripts/blender/build_fantasy.py [--out apps/web/public/models] [--only castle,dragon]

Same pipeline and licence as `build_models.py` / `build_ocean.py` (modelled from primitives, no third-party asset, MIT):
one bmesh per model, a vertex colour per part, seeded noise on organic parts, baked ambient occlusion, decimation to a
budget, one-mesh GLB. Length along +X, front toward +X, base at z = 0 (`forward: 'x'` in `model-catalog.ts`).
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade, tint  # noqa: E402
from build_ocean import chain, ell, lin, loft, mix  # noqa: E402
from family_shapes import box_rings, catmull, decal, extrude, finish_shared, interp, lathe, sheet, superlathe, tube, vary, vn, xform  # noqa: E402
from mathutils import Matrix, Quaternion, Vector  # noqa: E402

PI = math.pi
BUDGET = {
    "castle": 4200, "wizard_tower": 2600, "mushroom_house": 2200, "giant_mushroom": 2200, "crystal_cluster": 1800,
    "magic_tree": 3000, "dragon": 4200, "glow_flower": 1800,
}


def cone(b: Builder, base, height: float, r: float, color, seg=10, tip_r=0.012):
    b.cylinder(base, (base[0], base[1], base[2] + height), r, tip_r, color, seg=seg, cap=True)


def window(b: Builder, p, size=(0.09, 0.03, 0.15), color=None, rot_z=0.0):
    b.box(p, size, color or lin("#ffd27a"), bevel=0.004, rot_z=rot_z)


def round_tower(b: Builder, x, y, r, h, stone, roof, roof_h, flag=None, seg=12):
    b.cylinder((x, y, 0), (x, y, h), r, r * 0.92, stone, seg=seg)
    b.cylinder((x, y, h), (x, y, h + 0.07), r * 1.22, r * 1.18, shade(stone, 0.8), seg=seg)  # corbel ring
    cone(b, (x, y, h + 0.07), roof_h, r * 1.3, roof, seg=seg)
    for k in range(4):
        a = k * PI / 2 + 0.4
        window(b, (x + math.cos(a) * r * 0.93, y + math.sin(a) * r * 0.93, h * 0.62), rot_z=a)
    if flag:
        top = h + 0.07 + roof_h
        b.cylinder((x, y, top), (x, y, top + 0.28), 0.012, 0.01, lin("#3a3a48"), seg=5)
        b.box((x + 0.1, y, top + 0.22), (0.2, 0.012, 0.11), flag)


def _pine(b, x, y, z, h, seed):
    for k in range(3):
        r = 0.2 * h * (1 - k * 0.25)
        b.cylinder((x, y, z + h * (0.1 + 0.28 * k)), (x, y, z + h * (0.1 + 0.28 * k) + h * 0.5), r, 0.0, vary(lin("#2f5a35"), (x, y, k), seed + k, 3.0, 0.2), seg=7)
    b.cylinder((x, y, z), (x, y, z + h * 0.2), 0.02 * h, 0.02 * h, lin("#4a3a2c"), seg=4)


def _cone_tower(b, x, y, r, z0, z1, roof_h, wall, roof, seed, gold=False):
    """A round tower: slightly flared base, corbel ring, steep conical roof with a flared eave, finial."""
    lathe(b, [(r * 1.12, z0), (r * 1.04, z0 + 0.12), (r, z0 + 0.3), (r * 0.98, z1 - 0.1), (r * 1.18, z1 - 0.07), (r * 1.18, z1)], 12, wall, centre=(x, y),
          mod=lambda rr, z, a, t: (rr * (1 + 0.012 * vn((math.cos(a) * 2, math.sin(a) * 2, z), seed)), z), cap0=False)
    lathe(b, [(r * 1.32, z1), (r * 1.25, z1 + 0.03), (r * 0.95, z1 + roof_h * 0.25), (r * 0.6, z1 + roof_h * 0.6), (r * 0.28, z1 + roof_h * 0.85), (0.012, z1 + roof_h)], 12, roof, centre=(x, y),
          mod=lambda rr, z, a, t: (rr, z), cap0=True)
    tube(b, [(x, y, z1 + roof_h - 0.02), (x, y, z1 + roof_h + 0.2)], [0.012, 0.008], seg=4, sub=1, color=lin("#ffcf4d") if gold else lin("#3a3a48"))
    for k in range(3):  # arrow slits
        a = k * 2.1 + seed
        b.box((x + math.cos(a) * r * 0.99, y + math.sin(a) * r * 0.99, z0 + (z1 - z0) * (0.45 + 0.1 * (k % 2))), (0.03, 0.03, 0.14), lin("#2a2833"), rot_z=a)


def castle() -> bpy.types.Object:
    """A hilltop Bavarian fairy-tale castle (photo: Neuschwanstein, white limestone walls, steep slate roofs, slender round
    towers with tall conical spires, a tall central tower, on a rocky crag with pines): a rough rock crag with a grassy top,
    a long palace hall with a steep gabled slate roof, three small cross-gables and rows of lit windows, a tall round
    tower at the corner and three slimmer turrets with spires (slate, two with weathered copper), a battlemented front
    wall with a gate tower and arched door, golden finials and a pennant, pines on the crag. 4.7 across, 4.8 tall."""
    b = Builder()
    white, slate, copper, rock = lin("#e4e0d4"), lin("#4a5262"), lin("#5b9086"), lin("#8b8374")
    top = 0.52

    def rock_col(c, t, u):
        col = mix(lin("#5e584e"), rock, min(1.0, c.z / 0.4))
        col = vary(col, c, 1.0, 5.0, 0.2)
        return mix(col, vary(lin("#5d7a3c"), c, 2.0, 7.0, 0.2), max(0.0, min(1.0, (c.z - 0.42) * 12))) if math.hypot(c.x, c.y) > 0.3 or c.z > 0.4 else col

    lathe(b, [(2.45, 0.0), (2.35, 0.18), (2.12, 0.38), (1.95, top), (1.2, top + 0.02), (0.0, top + 0.02)], 26, rock_col,
          mod=lambda r, z, a, t: (r * (1 + 0.1 * vn((math.cos(a) * 1.5, math.sin(a) * 1.5, 0), 3.0) + 0.04 * vn((a * 4, z * 6, 0), 5.0)), z + (0.05 * vn((r * 2, a, 0), 6.0) if z > 0.3 else 0.0)))

    def wall(c, t, u):
        col = vary(white, c, 3.0, 5.0, 0.05)
        s = vn((c.x * 2, c.y * 2, c.z * 1.2), 4.0)
        col = mix(col, lin("#8d8a80"), max(0.0, s - 0.15) * 0.7)
        return mix(col, lin("#9b9484"), max(0.0, (top + 0.35 - c.z)) * 0.8)

    def roof(c, t, u):
        return vary(slate, c, 5.0, 8.0, 0.14, 0.05)

    def roof_cu(c, t, u):
        return vary(mix(copper, lin("#7ab0a0"), 0.5 * t), c, 6.0, 8.0, 0.1)

    py = 0.2
    box_rings(b, [(top, 1.25, 0.55), (1.1, 1.25, 0.55), (1.7, 1.25, 0.55)], wall, 10, 4, cx=0.0, cy=py)
    roof_poly = [(-1.35, py - 0.64, 1.66), (-1.35, py + 0.64, 1.66), (-1.35, py, 2.78)]
    extrude(b, roof_poly, (2.7, 0, 0), roof, cap=False)
    for x0 in (-1.3, 1.26):
        extrude(b, [(x0, py - 0.58, 1.66), (x0, py + 0.58, 1.66), (x0, py, 2.62)], (0.04, 0, 0), wall)
    for x in (-0.75, 0.0, 0.75):  # cross-gables on the front
        extrude(b, [(x - 0.2, py - 0.52, 1.9), (x + 0.2, py - 0.52, 1.9), (x, py - 0.52, 2.45)], (0, 0.5, 0), roof, cap=False)
        extrude(b, [(x - 0.2, py - 0.56, 1.9), (x + 0.2, py - 0.56, 1.9), (x, py - 0.56, 2.45)], (0, 0.05, 0), wall)
        b.box((x, py - 0.58, 2.08), (0.1, 0.03, 0.17), lin("#ffd27a"))
    # lit windows on the front wall
    yf = py - 0.55
    surf = lambda u, v, lift: Vector((u, yf - lift, v))
    amber, frame = lin("#ffd27a"), lin("#6b6558")
    for row, z in enumerate((0.9, 1.4)):
        for i in range(6):
            x = -1.0 + i * 0.4
            lit = (i + row * 2) % 3 != 1
            w = 0.05
            decal(b, [(x - w, z - 0.1), (x + w, z - 0.1), (x + w, z + 0.1), (x - w, z + 0.1)], surf, amber if lit else lin("#3b3d4d"), rim=frame, rim_grow=1.35, lift=0.004, sub=1)
    # towers
    _cone_tower(b, 0.95, 0.62, 0.4, top, 3.2, 1.55, wall, roof, 1.0, gold=True)
    tube(b, [(0.95, 0.62, 4.75), (0.95, 0.62, 5.0)], [0.012, 0.01], seg=4, sub=1, color=lin("#3a3a48"))
    sheet(b, [(0.95, 0.62, 4.98), (1.3, 0.62, 4.92), (1.2, 0.62, 4.82), (0.95, 0.62, 4.84)], 0.01, lambda c, t, u: lin("#3b6fb6") if t < 0.6 else lin("#e8e8f0"), sag=0.03)
    _cone_tower(b, -1.2, -0.25, 0.27, top, 2.55, 0.95, wall, roof_cu, 2.0)
    _cone_tower(b, -0.35, 0.78, 0.22, top, 2.3, 0.8, wall, roof, 3.0)
    _cone_tower(b, 1.32, -0.28, 0.24, top, 2.3, 0.85, wall, roof_cu, 4.0)
    # battlemented front wall and gate tower
    yw = -1.25
    box_rings(b, [(top, 1.9, 0.12), (0.95, 1.9, 0.12), (1.1, 1.95, 0.15)], wall, 12, 2, cx=0.0, cy=yw)
    for i in range(10):
        x = -1.75 + i * 0.39
        if abs(x) < 0.45:
            continue
        b.box((x, yw, 1.2), (0.2, 0.2, 0.2), vary(white, (x, 0, 1), 7.0, 4.0, 0.08))
    box_rings(b, [(top, 0.42, 0.3), (1.3, 0.42, 0.3), (1.85, 0.42, 0.3)], wall, 4, 3, cx=0.0, cy=yw)
    box_rings(b, [(1.85, 0.5, 0.38), (1.9, 0.5, 0.38), (2.0, 0.46, 0.34), (2.55, 0.015, 0.015)], roof, 4, 3, cx=0.0, cy=yw)
    decal(b, [(-0.14, top), (0.14, top), (0.14, 0.9), (0.07, 1.02), (-0.07, 1.02), (-0.14, 0.9)], lambda u, v, lift: Vector((u, yw - 0.3 - lift, v)), lin("#2c2118"), rim=frame, rim_grow=1.2, lift=0.004, sub=1)
    for x, y, h, sd in ((-1.8, -0.7, 0.8, 1.0), (1.75, -0.95, 0.7, 2.0), (-1.75, 0.85, 0.75, 3.0), (1.9, 0.75, 0.65, 4.0), (-1.0, -1.7, 0.6, 5.0)):
        _pine(b, x, y, top - 0.02 if math.hypot(x, y) < 1.9 else 0.2, h, sd)
    return finish_shared(b, "castle", 3400, 0.3)


def _ellip(w: float, h: float):
    """`tube` modifier: an ellipse (half width w along the first frame axis, half height h) of radius 1."""
    return lambda t, a: 1.0 / math.sqrt((math.cos(a) / w) ** 2 + (math.sin(a) / h) ** 2)


def wizard_tower() -> bpy.types.Object:
    """A leaning wizard's tower (photos: round red-brick towers with tall tiled cones and a weathervane): a tapering shaft
    of brick and pale stone blocks, 1.2 wide at the foot over a rubble footing, an outside stair winding up it, ivy
    patches, arched door, lit windows in a spiral, a corbelled top room wider than the shaft with a railed balcony,
    a tall blue slate hat roof with a gold band and a bent tip, a glowing orb and motes above. 1.3 wide, 6.2 tall."""
    b = Builder()
    brick, stone, roof_c = lin("#9a5a45"), lin("#b7ae9c"), lin("#46408f")
    P = [(0.64, 0.0), (0.6, 0.15), (0.56, 0.5), (0.52, 0.9), (0.49, 1.4), (0.47, 1.9), (0.45, 2.4), (0.43, 2.9), (0.42, 3.15), (0.52, 3.25), (0.64, 3.4), (0.66, 3.55),
         (0.61, 3.62), (0.59, 4.0), (0.58, 4.3)]

    def wall(c, t, u):
        n = vn((c.x * 5, c.y * 5, c.z * 4), 1.0)
        col = mix(brick, stone, 0.5 + 0.7 * n)
        col = vary(col, c, 2.0, 7.0, 0.1)
        return mix(col, lin("#7a7466"), max(0.0, 0.5 - c.z) * 0.6)

    lathe(b, P, 14, wall, mod=lambda r, z, a, t: (r * (1 + 0.02 * vn((math.cos(a) * 2, math.sin(a) * 2, z), 3.0)), z), cap1=False)
    hat = [(0.78, 4.3), (0.76, 4.4), (0.6, 4.65), (0.46, 5.0), (0.34, 5.35), (0.24, 5.6)]
    lathe(b, hat, 14, lambda c, t, u: vary(mix(roof_c, lin("#6a5fd0"), 0.4 * (1 - t) + (0.2 if int(c.z * 11) % 2 else 0)), c, 4.0, 9.0, 0.1), cap1=False)
    lathe(b, [(0.775, 4.31), (0.8, 4.34), (0.77, 4.4), (0.74, 4.37)], 14, lin("#ffcf4d"), cap0=False, cap1=False)
    tube(b, [(0, 0, 5.55), (0.04, 0, 5.8), (0.16, 0.02, 6.02), (0.34, 0.03, 6.1)], [0.25, 0.14, 0.075, 0.0], seg=10, sub=2,
         color=lambda c, t, u: vary(mix(roof_c, lin("#6a5fd0"), 0.3), c, 5.0, 8.0, 0.1))
    # footing rubble
    for k in range(7):
        a = k * 0.9 + 0.3
        ell(b, (0.66 * math.cos(a), 0.66 * math.sin(a), 0.07), (0.17 + 0.03 * (k % 3), 0.14, 0.1), vary(lin("#7e786c"), (a, 0, 0), k, 3.0, 0.2), seg=7, rings=4, amp=0.18, seed=k)
    # outside stair winding up
    pts = []
    for i in range(15):
        z = 0.25 + i * 0.19
        a = 0.6 + i * 0.5
        pts.append((interp(P, z) * 1.0 * math.cos(a) * 1.0 + 0.05 * math.cos(a), interp(P, z) * math.sin(a) + 0.05 * math.sin(a), z))
    tube(b, pts, [0.075] * 15, seg=5, sub=1, color=lambda c, t, u: vary(lin("#8d7456"), c, 6.0, 8.0, 0.12))
    for k in range(7):  # lit windows
        z = 0.9 + k * 0.33
        a = 3.3 + k * 0.8
        r = interp(P, z) * 0.99
        b.box((r * math.cos(a), r * math.sin(a), z), (0.04, 0.1, 0.2), lin("#ffcb6b") if k % 2 == 0 else lin("#3a3550"), rot_z=a)
    for z, a in ((3.85, 0.4), (3.85, 2.5), (3.85, 4.6)):
        b.box((0.6 * math.cos(a), 0.6 * math.sin(a), z), (0.04, 0.11, 0.24), lin("#ffcb6b"), rot_z=a)
    decal(b, [(-0.1, 0.0), (0.1, 0.0), (0.1, 0.34), (0.05, 0.42), (-0.05, 0.42), (-0.1, 0.34)], lambda y, z, lift: Vector((math.sqrt(max(0.0, 0.62 ** 2 - y * y)) + lift, y, z)), lin("#3a281c"), rim=lin("#d2c8b4"), rim_grow=1.25, lift=0.004, sub=1)
    # balcony
    lathe(b, [(0.0, 3.4), (0.88, 3.4), (0.9, 3.46), (0.0, 3.46)], 16, lin("#7a5a3c"), cap0=False, cap1=False)
    for k in range(14):
        a = k * 2 * PI / 14
        b.cylinder((0.86 * math.cos(a), 0.86 * math.sin(a), 3.46), (0.86 * math.cos(a), 0.86 * math.sin(a), 3.75), 0.012, 0.012, lin("#6a4c33"), seg=4)
    lathe(b, [(0.85, 3.75), (0.88, 3.75), (0.88, 3.78), (0.85, 3.78)], 16, lin("#6a4c33"), cap0=False, cap1=False)
    for k in range(5):  # ivy
        a = k * 1.3
        z = 0.6 + 0.4 * k
        r = interp(P, z)
        ell(b, ((r + 0.01) * math.cos(a), (r + 0.01) * math.sin(a), z), (0.1, 0.16, 0.3), vary(lin("#3f6b34"), (a, z, 0), k, 4.0, 0.2), seg=7, rings=5, rot=(0, 0, a), amp=0.2, seed=k)
    ell(b, (0.55, 0.12, 6.2), (0.1, 0.1, 0.1), lin("#8ff3ff"), seg=10, rings=6)
    for dx, dz in ((0.2, -0.1), (-0.25, 0.06), (0.05, 0.22)):
        ell(b, (0.55 + dx, 0.12 + dz * 0.3, 6.2 + dz), (0.03, 0.03, 0.03), lin("#c9fbff"), seg=5, rings=3)
    leanf = [f for f in b.bm.faces if min(v.co.z for v in f.verts) > 0.2 or True]
    xform(b, leanf, Matrix(((1, 0, 0.032, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))))
    return finish_shared(b, "wizard_tower", 2400, 0.3)


def mushroom_house() -> bpy.types.Object:
    """A gnome house grown from a fly agaric (photo: Amanita muscaria, scarlet cap fading to orange at the margin, irregular
    cream-white warts, white stem with a bulbous foot and a skirt ring, cream gills): a stout bulb-footed stem as the walls
    (round-top plank door with a pale frame, two round lit windows, steps), a big domed red cap overhanging like eaves with
    uneven white warts and a wavy margin, cream gills underneath, a brick chimney through the cap with a puff of smoke,
    moss and two tiny mushrooms at the foot. 1.9 wide, 1.9 tall."""
    b = Builder()
    cream, red, white = lin("#efe4cc"), lin("#d1352a"), lin("#f7f0de")
    S = [(0.0, 0.0), (0.4, 0.0), (0.52, 0.07), (0.5, 0.22), (0.44, 0.5), (0.4, 0.8), (0.38, 1.0)]

    def stem(c, t, u):
        return mix(vary(cream, c, 1.0, 6.0, 0.06), lin("#c9b48a"), max(0.0, 0.3 - c.z) * 1.4 * (0.5 + 0.5 * vn(c, 2.0, 5.0)))

    lathe(b, S, 18, stem, mod=lambda r, z, a, t: (r * (1 + 0.03 * math.sin(7 * a + z * 3) + 0.015 * vn((math.cos(a), math.sin(a), z), 1.0, 3.0)), z), cap1=False)
    C = [(0.0, 1.78), (0.25, 1.75), (0.55, 1.64), (0.8, 1.46), (0.95, 1.24), (1.0, 1.08), (0.96, 0.99), (0.82, 0.95), (0.5, 0.97), (0.38, 1.0)]

    def cap(c, t, u):
        if t > 0.78:  # gills underneath
            return mix(lin("#e8dcc0"), lin("#cdbb94"), 0.5 + 0.5 * math.sin(u * 2 * PI * 18))
        col = mix(lin("#e0552d"), red, min(1.0, math.hypot(c.x, c.y) / 0.7))
        return vary(mix(col, lin("#b82a24"), max(0.0, vn(c, 3.0, 3.0)) * 0.5), c, 4.0, 9.0, 0.1)

    lathe(b, C, 28, cap, mod=lambda r, z, a, t: (r * (1 + 0.035 * vn((math.cos(a) * 1.6, math.sin(a) * 1.6, 0), 5.0) + (0.02 * math.sin(11 * a) if t > 0.55 else 0)),
                                                   z + (0.03 * math.sin(6 * a) if 0.55 < t < 0.8 else 0)))
    zc = lambda rho: interp([(rr, zz) for rr, zz in reversed(C[:6])][::-1][::-1], rho) if False else 1.78 - (1.78 - 1.08) * (rho / 1.0) ** 2.2
    for k in range(16):
        a = k * 2.4 + 0.3
        rho = (0.12 + 0.8 * ((k * 5) % 11) / 11) * 0.97
        s = 0.07 + 0.05 * ((k * 3) % 5) / 5
        ell(b, (rho * math.cos(a), rho * math.sin(a), zc(rho) + 0.005), (s, s * (1 + 0.3 * (k % 2)), s * 0.3), vary(white, (a, rho, 0), k, 4.0, 0.06), seg=6, rings=3, rot=(0, 0, a))
    surf = lambda u, v, lift: Vector(((0.42 + (0.04 if v < 0.12 else 0.0)) * math.cos(u) + lift * math.cos(u), (0.46) * math.sin(u) + lift * math.sin(u), v))
    wood, frame = lin("#6a452c"), lin("#d9c9a4")
    door = [(-0.2, 0.08), (0.2, 0.08), (0.2, 0.46), (0.14, 0.58), (0.0, 0.62), (-0.14, 0.58), (-0.2, 0.46)]
    decal(b, door, lambda u, v, lift: Vector(((0.5 - 0.1 * abs(u)) + lift, u * 0.9, v)), wood, rim=frame, rim_grow=1.2, lift=0.006, sub=1)
    ell(b, (0.505, 0.1, 0.32), (0.015, 0.015, 0.015), lin("#ffcf4d"), seg=5, rings=3)
    for sy in (-1, 1):
        c0 = (0.27, sy * 0.33, 0.58)
        decal(b, [(0.07 * math.cos(t), 0.07 * math.sin(t)) for t in [i * 2 * PI / 8 for i in range(8)]],
              lambda u, v, lift, sy=sy: Vector((0.27 + u * 0.5 + lift * 0.6, sy * (0.33 + lift * 0.8), 0.58 + v)), lin("#ffd27a"), rim=frame, rim_grow=1.35, lift=0.006, sub=1)
    for k in range(3):
        ell(b, (0.5 + 0.1 * k, 0.0, 0.05 - 0.012 * k), (0.12 - 0.01 * k, 0.17 - 0.02 * k, 0.04), vary(lin("#8d887d"), (k, 0, 0), k, 3.0, 0.1), seg=8, rings=4)
    b.cylinder((-0.4, 0.28, 1.5), (-0.4, 0.28, 2.0), 0.1, 0.095, vary(lin("#8f4a38"), (0, 1, 0), 2.0, 4.0, 0.2), seg=8)
    b.cylinder((-0.4, 0.28, 2.0), (-0.4, 0.28, 2.04), 0.12, 0.12, lin("#6a6a70"), seg=8)
    ell(b, (-0.38, 0.28, 2.18), (0.11, 0.1, 0.08), lin("#dcdce6"), seg=7, rings=4, amp=0.25, seed=5.0)
    ell(b, (-0.3, 0.3, 2.34), (0.07, 0.07, 0.05), lin("#e8e8f0"), seg=6, rings=4, amp=0.25, seed=6.0)
    lathe(b, [(0.9, 0.0), (0.82, 0.05), (0.55, 0.07), (0.0, 0.06)], 16, lambda c, t, u: vary(lin("#5a8a45"), c, 7.0, 6.0, 0.25), cap0=False,
          mod=lambda r, z, a, t: (r * (1 + 0.15 * vn((math.cos(a), math.sin(a), 0), 8.0, 2.0)), z))
    for x, y, h, s in ((0.72, -0.55, 0.22, 1.0), (-0.1, -0.78, 0.16, 2.0)):
        tube(b, [(x, y, 0.03), (x, y, h)], [0.025, 0.02], seg=6, sub=1, color=lin("#efe4cc"))
        lathe(b, [(0.0, h + 0.07), (0.07, h + 0.06), (0.11, h + 0.015), (0.0, h + 0.02)], 8, lin("#d1352a"), centre=(x, y))
    return finish_shared(b, "mushroom_house", 2300, 0.3)


def giant_mushroom() -> bpy.types.Object:
    """A cluster of luminous bell mushrooms (photos: glowing Mycena, a slender curved translucent stipe under a thin
    ribbed bell cap, green-white light along the gills): one tall bell with 14 radial ribs and a wavy margin, lilac-violet
    on top shading to pale at the crown and to a glowing pink-white rim, gills of luminous pink underneath, a slender
    fibrous stipe that arches, a ring of pale scales, two medium and two small ones at the foot with bud caps, speckled
    moss and a few drifting spores. 1.7 across, 1.9 tall."""
    b = Builder()
    violet, pale, gill, stem = lin("#8f6ad8"), lin("#d9c9f5"), lin("#ff9ae0"), lin("#eae2ff")

    def one(x, y, s, lean, seed, bud=False):
        top = (x + lean * s, y + 0.1 * lean * s, 1.0 * s)
        tube(b, [(x, y, 0), (x + 0.2 * lean * s, y, 0.35 * s), (x + 0.7 * lean * s, y + 0.04 * s, 0.7 * s), top], [0.15 * s, 0.1 * s, 0.085 * s, 0.075 * s], seg=8, sub=2,
             color=lambda c, t, u: vary(mix(stem, lin("#c8b8f0"), 0.3 * (1 - t)), c, seed, 8.0, 0.06), mod=lambda t, a: 1 + 0.06 * math.sin(6 * a + t * 5))
        R = [(0.0, 1.5), (0.22, 1.48), (0.45, 1.38), (0.64, 1.2), (0.76, 1.03), (0.8, 0.96), (0.7, 0.93), (0.35, 0.97), (0.1, 1.0)] if not bud else \
            [(0.0, 1.35), (0.3, 1.3), (0.5, 1.12), (0.55, 0.95), (0.4, 0.9), (0.1, 0.97)]
        n = len(R)

        def capc(c, t, u):
            if t > (0.72 if not bud else 0.7):
                return mix(gill, lin("#fff0fb"), 0.5 + 0.5 * math.sin(u * 2 * PI * 22))
            k = max(0.0, min(1.0, (math.hypot(c.x - top[0], c.y - top[1]) / (0.8 * s))))
            col = mix(pale, violet, min(1.0, k * 1.4))
            col = mix(col, lin("#ffd9f6"), max(0.0, t - 0.5) * 1.6)
            return vary(col, c, seed + 3, 7.0, 0.08)

        lathe(b, [(r * s, z * s) for r, z in R], 22, capc, centre=(top[0], top[1]),
              mod=lambda r, z, a, t: (r * (1 + 0.045 * math.cos(14 * a) + 0.03 * math.sin(5 * a + seed)), z + (0.025 * s * math.sin(9 * a) if t > 0.55 else 0.0)))
        if not bud:
            for k in range(7):
                a = k * 2.4 + seed
                rho = 0.2 * s + 0.4 * s * ((k * 5) % 7) / 7
                zz = (1.5 - 0.5 * (rho / (0.8 * s)) ** 2) * s
                ell(b, (top[0] + rho * math.cos(a), top[1] + rho * math.sin(a), zz + 0.005), (0.04 * s, 0.04 * s, 0.015 * s), lin("#aaf5ee"), seg=5, rings=3)

    one(0.0, 0.0, 1.0, 0.1, 1.0)
    one(0.75, 0.38, 0.5, -0.2, 2.0)
    one(-0.55, 0.5, 0.38, 0.25, 3.0)
    one(0.5, -0.55, 0.26, 0.1, 4.0, bud=True)
    one(-0.5, -0.4, 0.2, -0.15, 5.0, bud=True)
    lathe(b, [(0.95, 0.0), (0.85, 0.05), (0.5, 0.08), (0.0, 0.07)], 14, lambda c, t, u: vary(lin("#5e8f5a"), c, 6.0, 6.0, 0.25), cap0=False,
          mod=lambda r, z, a, t: (r * (1 + 0.2 * vn((math.cos(a), math.sin(a), 0), 7.0, 2.0)), z), centre=(0.1, 0.0))
    for i in range(6):
        a = i * 1.1
        ell(b, (0.9 * math.cos(a) * 0.8, 0.8 * math.sin(a), 1.2 + 0.2 * i), (0.022, 0.022, 0.022), lin("#c9fbff"), seg=5, rings=3)
    return finish_shared(b, "giant_mushroom", 1700, 0.3)


def crystal_cluster() -> bpy.types.Object:
    """An amethyst cluster growing from a geode rock (photos: purple quartz points in a grey-brown matrix with a white
    calcite druse): hexagonal prisms with six-faced pointed ends, milky and nearly white at the base, deep violet in
    the middle, clear light violet at the point, a few rose and ice-blue ones, of different lengths, leaning and fanning
    out, tiny druse crystals between them, on a rough rock with a pale quartz rind. 1.3 across, 1.6 tall."""
    b = Builder()
    rock = lin("#6b6272")
    lathe(b, [(0.62, 0.0), (0.58, 0.1), (0.46, 0.2), (0.25, 0.26), (0.0, 0.27)], 12,
          lambda c, t, u: vary(mix(rock, lin("#d8d2c8"), 0.3 * max(0.0, vn(c, 1.0, 6.0))), c, 2.0, 8.0, 0.2), cap0=False,
          mod=lambda r, z, a, t: (r * (1 + 0.14 * vn((math.cos(a) * 1.5, math.sin(a) * 1.5, 0), 4.0)), z + 0.05 * vn((r * 3, a, 0), 5.0)))
    zones = lambda hexcol: (lambda c, t, u: vary(mix(mix(lin("#e8def7"), lin(hexcol), min(1.0, t * 3.0)), lin("#ffffff") if t > 0.92 else lin(hexcol), max(0.0, t - 0.75) * 0.9), c, 7.0, 5.0, 0.05))
    specs = [(0, 0, 1.5, 0.15, 0.0, 0.0, "#8b4fd9"), (0.3, 0.1, 1.05, 0.11, 0.4, 0.2, "#9a63e0"), (-0.28, 0.13, 1.0, 0.115, -0.45, -0.2, "#7b3fc9"),
             (0.08, -0.3, 0.85, 0.1, 0.2, -0.5, "#e892d8"), (-0.14, -0.22, 0.6, 0.09, -0.35, -0.5, "#7de0f0"), (0.42, -0.14, 0.6, 0.085, 0.55, -0.1, "#8b4fd9"),
             (-0.42, -0.1, 0.55, 0.08, -0.6, 0.1, "#9a63e0"), (0.15, 0.32, 0.5, 0.07, 0.15, 0.7, "#7b3fc9"), (-0.12, 0.34, 0.42, 0.07, -0.2, 0.8, "#e892d8")]
    for x, y, h, r, lx, ly, col in specs:
        base = Vector((x, y, 0.18))
        d = Vector((math.sin(lx), math.sin(ly), 1.0)).normalized()
        tube(b, [base - d * 0.06, base + d * h * 0.72, base + d * h], [r * 1.1, r, 0.0], seg=6, sub=1, color=zones(col), cap0=True)
    for i in range(14):  # druse
        a = i * 2.2
        rr = 0.22 + 0.3 * ((i * 7) % 5) / 5
        base = Vector((rr * math.cos(a), rr * math.sin(a), 0.2))
        d = Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, 1.0)).normalized()
        tube(b, [base, base + d * 0.14, base + d * 0.2], [0.03, 0.028, 0.0], seg=6, sub=1, color=zones(["#9a63e0", "#e892d8", "#d8d2f0"][i % 3]))
    return finish_shared(b, "crystal_cluster", 1400, 0.25, sharp=0.8)


def _clump(b, c, r, base, seed, squash=0.78):
    """A ragged leaf clump: a noisy dome-ellipsoid, darker inside and below, lighter and yellower on top."""
    prof = [(0.0, -1.0)] + [(math.sin(PI * i / 6) * 0.999, -math.cos(PI * i / 6)) for i in range(1, 6)] + [(0.0, 1.0)]
    cx, cy, cz = c

    def col(p, t, u):
        k = (p.z - cz) / max(1e-4, r * squash)
        col = mix(shade(base, 0.62), base, max(0.0, min(1.0, 0.5 + 0.5 * k)))
        col = mix(col, lin("#e8f59a"), max(0.0, k - 0.45) * 0.5)
        return vary(col, p, seed, 4.0, 0.12)

    def mod(rr, z, a, t):
        d = Vector((rr * math.cos(a), rr * math.sin(a), z))
        n = vn(d * 2.4 + Vector((cx, cy, cz)) * 0.7, seed)
        k = 1.0 + 0.3 * n
        return rr * k * r, cz + z * k * r * squash

    lathe(b, prof, 10, col, centre=(cx, cy), mod=mod, cap0=False, cap1=False)


def _mt_limb(b, p0, d, length, r0, depth, seed, col, rng, ends, seg=7):
    d = Vector(d).normalized()
    pts = [Vector(p0)]
    cur, dv = Vector(p0), d
    for i in range(3):
        dv = (dv + Vector((vn((i, seed, 0.3), seed) * 0.35, vn((0.2, i, seed), seed + 3) * 0.35, 0.12))).normalized()
        cur = cur + dv * length / 3
        pts.append(cur)
    tube(b, pts, [r0, r0 * 0.8, r0 * 0.6, r0 * 0.4], seg=seg, sub=2, color=col)
    if depth > 0:
        for j, (pi, ang, sc) in enumerate(((2, 0.8, 0.62), (3, -0.6, 0.7))):
            axis = dv.cross(Vector((0.3, 0.2, 1.0))).normalized()
            _mt_limb(b, pts[pi], Quaternion(axis, ang + rng.uniform(-0.2, 0.2)) @ dv, length * sc, r0 * 0.55, depth - 1, seed + 2 + j, col, rng, ends, max(4, seg - 2))
    else:
        ends.append(pts[-1])


def magic_tree() -> bpy.types.Object:
    """An ancient enchanted oak (photos: a huge old oak whose roots arch, braid and grip the ground like knuckles, grey-brown
    bark with moss): a thick twisting trunk with five buttress roots that arch out of the ground, ridged bark in two
    browns with moss on the roots and the north side, a glowing knot-hole, four main limbs forking twice, and a crown of
    ragged leaf clumps in teal, jade and pink (dark inside, bright and yellow on top) with glowing golden fruit and
    hanging vines. 2.6 across, 4.2 tall."""
    b = Builder()
    rng = random.Random(11)
    bark_d, bark_l, moss = lin("#4a3a34"), lin("#7d6a5c"), lin("#5a7a3a")

    def bark(c, t, u):
        ridge = 0.5 + 0.5 * math.sin(u * 2 * PI * 7 + vn(c, 1.0, 3.0) * 3)
        col = mix(bark_d, bark_l, 0.2 + 0.6 * ridge)
        mo = max(0.0, vn(c, 4.0, 3.0) + 0.1) * (1.0 if c.z < 0.35 else 0.5) + (0.3 if c.y > 0.1 else 0.0)
        return vary(mix(col, moss, min(0.7, mo * 0.7)), c, 2.0, 11.0, 0.1)

    def trunk_mod(t, a):
        fl = (1 - t / 0.3) ** 2 * 0.9 * max(0.0, math.cos(2.5 * a + 0.7)) ** 1.4 if t < 0.3 else 0.0
        return 1 + fl + 0.05 * math.sin(7 * a + t * 6) + 0.05 * vn((math.cos(a), math.sin(a), t * 3), 2.0)

    tube(b, [(0, 0, -0.05), (0.08, 0.03, 0.6), (-0.05, 0.08, 1.2), (0.06, 0.0, 1.8), (0.0, 0.0, 2.3)], [0.36, 0.27, 0.23, 0.2, 0.18], seg=14, sub=3, color=bark, mod=trunk_mod, twist=0.9)
    for k in range(5):
        a = k * 1.26 + 0.3
        ca, sa = math.cos(a), math.sin(a)
        tube(b, [(0.15 * ca, 0.15 * sa, 0.5), (0.4 * ca, 0.4 * sa + 0.05 * k, 0.36), (0.7 * ca, 0.7 * sa, 0.16), (1.0 * ca, 1.0 * sa, 0.0), (1.2 * ca, 1.2 * sa, -0.04)],
             [0.15, 0.115, 0.08, 0.045, 0.02], seg=6, sub=2, color=bark)
    ends: list = []
    for k in range(4):
        a = k * 1.57 + 0.5
        _mt_limb(b, (0.0, 0.0, 2.1), (math.cos(a), math.sin(a), 0.9), 1.0, 0.15, 1, 3.0 + k * 4, bark, rng, ends)
    teal, pink, deep, jade = lin("#2fd0b0"), lin("#f26fc4"), lin("#4a9be8"), lin("#4fcf6a")
    hues = [teal, jade, pink, deep]
    for i, e in enumerate(ends):
        for j in range(2):
            off = Vector((vn((i, j, 1), 4.0), vn((j, i, 2), 5.0), 0.2 + 0.3 * j)) * 0.4
            _clump(b, tuple(e + off), 0.45 + 0.08 * ((i + j) % 3), mix(hues[(i + j) % 4], hues[(i + 1) % 4], 0.3), i * 3.1 + j)
    for i, (x, y, z, r) in enumerate(((0.0, 0.0, 3.4, 0.7), (0.5, 0.4, 3.0, 0.55), (-0.5, -0.4, 3.1, 0.55), (0.1, -0.6, 2.8, 0.5), (-0.3, 0.6, 3.3, 0.5))):
        _clump(b, (x, y, z), r, shade(mix(teal, deep, 0.4 * (i % 3)), 0.8), 20 + i)
    for i in range(10):
        a = i * 2.4
        rr = 0.7 + 0.8 * ((i * 5) % 7) / 7
        ell(b, (math.cos(a) * rr, math.sin(a) * rr, 2.6 + 0.9 * ((i * 3) % 5) / 5), (0.055, 0.055, 0.065), lin("#fff3a8") if i % 3 else lin("#c9fbff"), seg=5, rings=3)
    for k in range(4):
        a = k * 1.6 + 1.0
        tube(b, [(math.cos(a) * 1.1, math.sin(a) * 1.1, 2.7), (math.cos(a) * 1.15, math.sin(a) * 1.15, 2.2), (math.cos(a) * 1.18, math.sin(a) * 1.18, 1.7)], [0.022, 0.016, 0.01], seg=4, sub=1, color=lin("#3fa87c"))
    decal(b, [(0.0, 0.7), (0.07, 0.78), (0.08, 0.95), (0.0, 1.05), (-0.08, 0.95), (-0.07, 0.78)], lambda y, z, lift: Vector((0.24 + lift, y, z)), lin("#ffcf6a"), rim=lin("#2a1c16"), rim_grow=1.3, lift=0.004, sub=1)
    return finish_shared(b, "magic_tree", 2600, 0.3)


def _body_col(pts, back, belly, seed):
    path, _ = catmull(pts, 3)

    def fn(p, t, u):
        c0 = path[min(len(path) - 1, int(t * (len(path) - 1)))]
        rel = p.z - c0.z
        k = max(0.0, min(1.0, (-rel - 0.02) * 6.0))
        col = mix(back, belly, k)
        sc = vn((p.x * 22, p.y * 22, p.z * 22), seed)
        col = mix(col, shade(back, 0.65), max(0.0, vn((p.x * 6, p.y * 6, p.z * 6), seed + 3) - 0.1) * 0.8 * (1 - k))
        return vary(col, p, seed + 1, 14.0, 0.07 + 0.04 * sc)

    return fn


def dragon() -> bpy.types.Object:
    """An emerald dragon built on a real monitor lizard (photo: Komodo dragon, heavy forelegs with long curved claws,
    thick scaly neck, long flat snout, powerful tail): perched, forelegs planted, hind legs coiled, an S-curved neck
    lifting a long-snouted horned head, a ridge of bone spikes down neck, back and tail, pale gold belly plates, dark
    and light green scales, bat wings half raised on an arm and three finger bones with a scalloped violet web, long
    curved claws. 3.6 long, 2.5 tall (wings 2.6 across)."""
    b = Builder()
    green, belly, horn, web = lin("#2f9a6a"), lin("#e3c566"), lin("#efe2bf"), lin("#8a4cc2")
    torso = [(-0.7, 0, 0.78), (-0.2, 0, 0.9), (0.4, 0, 0.94), (0.9, 0, 1.0)]
    tube(b, torso, [0.3, 0.37, 0.35, 0.26], seg=10, sub=3, color=_body_col(torso, green, belly, 1.0), mod=_ellip(1.0, 0.9))
    tail = [(-0.7, 0, 0.78), (-1.3, 0.06, 0.62), (-1.9, -0.1, 0.45), (-2.5, 0.1, 0.33), (-3.1, 0.0, 0.3)]
    tube(b, tail, [0.28, 0.2, 0.13, 0.07, 0.012], seg=8, sub=2, color=_body_col(tail, green, belly, 2.0), mod=_ellip(1.0, 0.8))
    neck = [(0.85, 0, 1.0), (1.15, 0, 1.28), (1.28, 0, 1.62), (1.5, 0, 1.86)]
    tube(b, neck, [0.26, 0.19, 0.145, 0.125], seg=8, sub=3, color=_body_col(neck, green, belly, 3.0), mod=_ellip(0.95, 1.0), cap0=False)
    head = [(1.45, 0, 1.9), (1.8, 0, 1.9), (2.15, 0, 1.82)]
    tube(b, head, [0.15, 0.1, 0.045], seg=8, sub=2, color=_body_col(head, shade(green, 1.1), belly, 4.0), mod=_ellip(1.0, 0.72))
    tube(b, [(1.5, 0, 1.78), (1.85, 0, 1.74), (2.1, 0, 1.76)], [0.085, 0.06, 0.03], seg=6, sub=1, color=belly, mod=_ellip(1.0, 0.6))
    ell(b, (1.62, 0, 1.97), (0.12, 0.17, 0.06), shade(green, 0.85), seg=8, rings=4)  # brow
    for s in (-1, 1):
        ell(b, (1.72, s * 0.1, 1.99), (0.04, 0.03, 0.04), lin("#ffd23a"), seg=6, rings=4)
        tube(b, [(1.55, s * 0.1, 2.0), (1.35, s * 0.2, 2.2), (1.15, s * 0.3, 2.32)], [0.05, 0.035, 0.0], seg=5, sub=2, color=horn)
        tube(b, [(1.5, s * 0.13, 1.93), (1.38, s * 0.28, 1.98)], [0.03, 0.0], seg=5, sub=1, color=horn)
    for i in range(14):  # bone spikes down neck, back and tail
        t = i / 13
        if t < 0.3:
            x, z = 1.45 - 0.5 * t / 0.3 * 1.2, 1.86 - 0.9 * t / 0.3
            h = 0.17
        elif t < 0.7:
            x, z = 0.85 - (t - 0.3) * 3.4, 1.05 - (t - 0.3) * 0.4
            h = 0.2
        else:
            x, z = -0.7 - (t - 0.7) * 6.0, 0.78 - (t - 0.7) * 1.6
            h = 0.13 * (1 - (t - 0.7))
        b.cylinder((x, 0, z), (x - 0.03, 0, z + h), 0.045, 0.0, mix(horn, green, 0.3), seg=4)
    for s in (-1, 1):
        for hx, hind in ((0.62, False), (-0.55, True)):
            if hind:
                ell(b, (hx, s * 0.32, 0.72), (0.27, 0.14, 0.3), green, seg=8, rings=5)
                leg = [(hx, s * 0.3, 0.76), (hx + 0.12, s * 0.42, 0.32), (hx + 0.1, s * 0.38, 0.03)]
            else:
                leg = [(hx, s * 0.25, 0.9), (hx + 0.1, s * 0.42, 0.45), (hx + 0.12, s * 0.38, 0.03)]
            tube(b, leg, [0.15, 0.085, 0.06], seg=7, sub=2, color=_body_col(leg, green, shade(green, 0.8), 6.0 + s))
            foot = Vector(leg[-1])
            ell(b, (foot.x + 0.02, foot.y, foot.z - 0.02), (0.11, 0.075, 0.04), shade(green, 0.85), seg=7, rings=4)
            for c in (-1, 0, 1):
                b.cylinder((foot.x + 0.1, foot.y + s * c * 0.035, foot.z - 0.01), (foot.x + 0.17, foot.y + s * c * 0.045, foot.z - 0.02), 0.014, 0.0, horn, seg=4)
    for s in (-1, 1):
        root = Vector((0.2, s * 0.32, 1.1))
        elbow = Vector((-0.1, s * 0.85, 1.65))
        wrist = Vector((-0.3, s * 1.5, 1.95))
        tips = [Vector((0.1, s * 2.1, 1.9)), Vector((-0.4, s * 2.2, 1.55)), Vector((-0.75, s * 1.85, 1.15))]
        tube(b, [root, elbow, wrist], [0.09, 0.07, 0.05], seg=7, sub=2, color=green)
        for tp in tips:
            tube(b, [wrist, wrist.lerp(tp, 0.5) + Vector((0, 0, 0.1)), tp], [0.038, 0.024, 0.006], seg=5, sub=1, color=horn)
        mid01 = (wrist.lerp(tips[0], 0.5) + wrist.lerp(tips[1], 0.5)) / 2 - Vector((0, 0, 0.08))
        mid12 = (wrist.lerp(tips[1], 0.5) + wrist.lerp(tips[2], 0.5)) / 2 - Vector((0, 0, 0.08))
        outline = [root, elbow, wrist, tips[0], mid01, tips[1], mid12, tips[2], Vector((-0.55, s * 0.4, 0.75))]
        sheet(b, [tuple(p) for p in outline], 0.016, lambda c, t, u: mix(web, shade(web, 0.7), u), sag=0.05, mid=0.5)
    return finish_shared(b, "dragon", 3600, 0.35)


def glow_flower() -> bpy.types.Object:
    """A cluster of enchanted bell flowers on a real bluebell (photo: Campanula, nodding bell flowers, slim green stems,
    narrow leaves, buds at the tip): three gently arched stems of different heights with a pair of leaves each, topped
    by a drooping bell of five fused, slightly curled-back petals, violet-pink or ice-blue, with a glowing pollen heart,
    a bud at the tip of the tallest stem, floating luminous motes drifting up from the clump. 1.0 across, 1.25 tall."""
    b = Builder()
    stem, petal_a, petal_b, glow = lin("#3da870"), lin("#d978e8"), lin("#7ab4ff"), lin("#fff3a8")
    for k, (x, y, h, lean, col) in enumerate(((0, 0, 1.15, -0.18, petal_a), (0.3, 0.12, 0.85, -0.3, petal_b), (-0.25, 0.2, 0.65, -0.22, petal_a))):
        pts = [(x, y, 0), (x + lean * 0.4, y, h * 0.55), (x + lean * 0.85, y, h * 0.92), (x + lean, y, h)]
        tube(b, pts, [0.045, 0.035, 0.028, 0.022], seg=6, sub=2, color=stem)
        for leaf in (-1, 1):
            tube(b, [(x + lean * 0.3, y, h * 0.35), (x + lean * 0.3 + leaf * 0.12, y + leaf * 0.02, h * 0.3)], [0.022, 0.0], seg=5, sub=1, color=shade(stem, 1.1))
        top = Vector((x + lean, y, h))
        down = Vector((lean, 0, -0.6)).normalized()
        petals = []
        for p in range(5):
            a = p * 2 * PI / 5
            tip = top + down * 0.14 + Vector((math.cos(a), math.sin(a), 0)) * 0.1 + down * 0.05
            curl = tip + Vector((0, 0, 0.02)) - down * 0.02
            petals.append((tuple(top + down * 0.02), tuple(top + down * 0.08 + Vector((math.cos(a), math.sin(a), 0)) * 0.05), tuple(tip), tuple(curl)))
        for i, pr in enumerate(petals):
            tube(b, [Vector(p) for p in pr], [0.001, 0.05, 0.04, 0.001], seg=5, sub=1, color=mix(col, lin("#ffffff"), 0.12 * (i % 2)))
        ell(b, tuple(top + down * 0.06), (0.035, 0.035, 0.035), glow, seg=7, rings=5)
    bud_top = Vector((lean * 1.0, 0, 1.15)) if False else None
    for i in range(7):
        a = i * 0.9
        ell(b, (0.55 * math.cos(a), 0.45 * math.sin(a), 0.65 + 0.14 * i), (0.028, 0.028, 0.028), lin("#c9fbff"), seg=5, rings=3)
    lathe(b, [(0.52, 0.0), (0.45, 0.03), (0.2, 0.06), (0.0, 0.055)], 12, lambda c, t, u: vary(lin("#4a8a52"), c, 7.0, 6.0, 0.22), cap0=False,
          mod=lambda r, z, a, t: (r * (1 + 0.15 * vn((math.cos(a), math.sin(a), 0), 8.0, 2.0)), z))
    return finish_shared(b, "glow_flower", 1800, 0.25)


def membrane(b: Builder, pts, color, thick=0.014):
    """A thin double-sided skin: a fan of triangles around the centre of the polygon `pts`, with a thin back face."""
    c = sum((Vector(p) for p in pts), Vector()) / len(pts)
    off = Vector((0, 0, thick))
    for i in range(len(pts)):
        a, d = Vector(pts[i]), Vector(pts[(i + 1) % len(pts)])
        top = b.bm.faces.new([b.bm.verts.new(c + off), b.bm.verts.new(a + off), b.bm.verts.new(d + off)])
        bot = b.bm.faces.new([b.bm.verts.new(c - off), b.bm.verts.new(d - off), b.bm.verts.new(a - off)])
        b._paint([top, bot], mix(color, shade(color, 0.75), i / max(1, len(pts) - 1)))


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


FANTASY = {
    "castle": castle, "wizard_tower": wizard_tower, "mushroom_house": mushroom_house, "giant_mushroom": giant_mushroom,
    "crystal_cluster": crystal_cluster, "magic_tree": magic_tree, "dragon": dragon, "glow_flower": glow_flower,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(FANTASY)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = FANTASY[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:16s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

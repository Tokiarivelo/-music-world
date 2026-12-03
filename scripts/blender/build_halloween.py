"""Build realistic Halloween 3D models headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_halloween.py [--out apps/web/public/models]

Models: jack_o_lantern (10-lobed ribbed pumpkin), haunted_manor (Gothic Victorian mansion), halloween_ghost
(flowing draped shroud), halloween_monster (winged stone/shadow gargoyle), spooky_tree (gnarled dead oak + lantern),
gothic_tombstone (weathered cross + skull + glowing runes), witch_cauldron (iron pot + bubbling brew).
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
from build_ocean import chain, ell, lin, loft, mix  # noqa: E402
from family_shapes import box_rings, decal, extrude, finish_shared, interp, lathe, sheet, superlathe, tube, vary, vn, xform  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Euler, Matrix, Quaternion, Vector  # noqa: E402

PI = math.pi
BUDGET = {
    "jack_o_lantern": 1800,
    "haunted_manor": 3800,
    "halloween_ghost": 1800,
    "halloween_monster": 2600,
    "spooky_tree": 2400,
    "gothic_tombstone": 1400,
    "witch_cauldron": 1800,
    "candle_cluster": 2000,
    "iron_gate": 2600,
}


def rbox(b: Builder, center, size, color, rot=(0.0, 0.0, 0.0), bevel=0.0):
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


def _ang(c) -> float:
    return math.atan2(c.y, c.x)


def jack_o_lantern() -> bpy.types.Object:
    """Carved pumpkin (Cucurbita pepo, a ribbed 'Connecticut field' type) lit from inside, like the photo of the
    jack-o'-lantern in Calcata: width : height about 1.35 : 1, 12 shallow ribs that run pole to pole, deeper orange in the
    grooves and paler on the ribs, a pale ground spot underneath, a sunken top with a fluted, woody, green-brown stem that
    curls a little. The face (+X) is carved through the wall: two uneven pointed eyes, a small triangle nose and a
    toothed grin, glowing yellow with a darker cut edge. 0.92 wide, 0.80 tall with the stem."""
    b = Builder()
    Rx, Rz, zc = 0.46, 0.34, 0.34
    orange, groove, ground, rim_dark = lin("#e8761d"), lin("#a8430f"), lin("#c9a24a"), lin("#6a2208")
    N = 15
    prof = [(Rx * math.cos(-PI / 2 + PI * i / N), zc + Rz * math.sin(-PI / 2 + PI * i / N)) for i in range(N + 1)]

    def mod(r, z, a, t):
        g = abs(math.cos(6 * a))
        rr = r * (0.935 + 0.065 * g ** 0.7) * (1 + 0.012 * vn((math.cos(a) * r * 4, math.sin(a) * r * 4, z * 4), 3.0))
        zz = z
        if z > zc and r < 0.22:
            zz -= 0.09 * (1 - r / 0.22) ** 1.4
        return rr, zz

    def skin(c, t, u):
        g = abs(math.cos(6 * _ang(c)))
        col = mix(groove, orange, g ** 0.55)
        r = math.hypot(c.x, c.y)
        if c.z > 0.58 and r < 0.16:
            col = mix(col, lin("#7a6a2e"), 0.7)
        if c.z < 0.1:
            col = mix(col, ground, 0.55 * (1 - c.z / 0.1))
        return vary(col, c, 1.0, 5.0, 0.12, 0.05)

    lathe(b, prof, 24, skin, mod=mod)

    def surf(y, z, lift):
        inside = 1 - (y / Rx) ** 2 - ((z - zc) / Rz) ** 2
        return Vector((Rx * 0.97 * math.sqrt(max(0.0, inside)) + lift * 3, y, z))

    glow = lin("#ffd84f")
    eyes = [[(-0.27, 0.385), (-0.085, 0.395), (-0.19, 0.545)], [(0.075, 0.395), (0.265, 0.375), (0.16, 0.53)]]
    for e in eyes:
        decal(b, e, surf, glow, rim=rim_dark, rim_grow=1.28, lift=0.006, sub=3)
    decal(b, [(-0.035, 0.295), (0.04, 0.3), (0.0, 0.375)], surf, glow, rim=rim_dark, rim_grow=1.4, lift=0.006, sub=2)
    top, low = [], []
    for i in range(8):
        y = -0.31 + 0.62 * i / 7
        c0 = 0.215 + 0.1 * (y / 0.31) ** 2
        top.append((y, c0 - (0.05 if i % 2 else 0.0)))
        low.append((y + 0.03 if i < 7 else y, c0 - 0.105 + (0.045 if i % 2 == 0 else 0.0)))
    decal(b, top + low[::-1], surf, glow, rim=rim_dark, rim_grow=1.12, lift=0.006, sub=1)

    def stem_col(c, t, u):
        base = mix(lin("#5d5a28"), lin("#86703a"), 0.5 + 0.5 * vn((c.x * 30, c.y * 30, c.z * 12), 4.0))
        return mix(base, lin("#8d7c4a"), 0.8) if t > 0.97 else base

    tube(b, [(0, 0, 0.56), (0.0, 0.0, 0.65), (0.035, 0.01, 0.74), (0.1, 0.03, 0.795)], [0.082, 0.062, 0.052, 0.046], seg=8, sub=2,
         color=stem_col, mod=lambda t, a: 1 + 0.13 * math.cos(5 * a))
    return finish_shared(b, "jack_o_lantern", 1300, 0.3)


def halloween_ghost() -> bpy.types.Object:
    """The classic bedsheet ghost (a sheet draped over a standing person, as in the costume photos): a domed head, the
    cloth falls in long folds that widen toward a scalloped, dragging hem, two arms held forward that lift the sheet into
    soft rounded sleeves, two oval eye holes and a round mouth hole cut through the cloth. Off-white cloth, bluish grey in
    the folds, dirtier at the hem. 0.86 across the hem, 1.58 tall."""
    b = Builder()
    G = [(0.43, 0.0), (0.405, 0.06), (0.35, 0.2), (0.30, 0.42), (0.27, 0.64), (0.26, 0.84), (0.285, 0.98), (0.25, 1.08), (0.185, 1.17),
         (0.175, 1.24), (0.205, 1.34), (0.2, 1.44), (0.14, 1.53), (0.0, 1.58)]
    cloth, shadow, dirty = lin("#f3f2eb"), lin("#aab1cc"), lin("#b4b3ad")

    def mod(r, z, a, t):
        f = max(0.0, 1 - z / 1.3)
        k = 1 + f * (0.12 * math.sin(5 * a + 2.2 * z) + 0.06 * math.sin(8 * a - 3 * z + 1)) + 0.02 * math.sin(3 * a)
        zz = z
        if z < 0.01:
            zz = 0.05 * (0.5 + 0.5 * math.sin(4 * a + 0.5)) + 0.02 * math.sin(9 * a)
        return r * k, zz

    def fold_col(c, t, u):
        f = 0.5 + 0.5 * math.sin(5 * _ang(c) + 2.2 * c.z)
        col = mix(shadow, cloth, 0.3 + 0.7 * f)
        col = mix(col, dirty, max(0.0, 1 - c.z / 0.22) * 0.8)
        return vary(col, c, 2.0, 4.0, 0.05)

    lathe(b, G, 32, fold_col, mod=mod)
    for s, lift in ((-1, 0.0), (1, 0.06)):
        tube(b, [(0.04, s * 0.2, 1.08 + lift), (0.24, s * 0.3, 1.06 + lift), (0.42, s * 0.33, 1.02 + lift), (0.52, s * 0.33, 0.97 + lift)],
             [0.125, 0.12, 0.105, 0.07], seg=8, sub=2, color=fold_col, mod=lambda t, a: 1 + 0.08 * math.sin(3 * a + 5 * t))
        tube(b, [(0.3, s * 0.31, 1.0 + lift), (0.36, s * 0.33, 0.86 + lift), (0.34, s * 0.31, 0.72 + lift)], [0.085, 0.07, 0.0], seg=8, sub=2, color=fold_col)

    def surf(y, z, lift):
        return Vector((math.sqrt(max(0.0, interp(G, z) ** 2 - y * y)) + lift, y, z))

    void, edge = lin("#12101a"), lin("#8e93ac")
    for y in (-0.075, 0.075):
        decal(b, [(y + 0.032 * math.cos(t), 1.34 + 0.05 * math.sin(t)) for t in [i * 2 * PI / 10 for i in range(10)]], surf, void, rim=edge, rim_grow=1.2, lift=0.005, sub=1)
    decal(b, [(0.034 * math.cos(t), 1.22 + 0.052 * math.sin(t)) for t in [i * 2 * PI / 10 for i in range(10)]], surf, void, rim=edge, rim_grow=1.2, lift=0.005, sub=1)
    return finish_shared(b, "halloween_ghost", 1500, 0.2)


def gothic_tombstone() -> bpy.types.Object:
    """Weathered lancet-arch headstone of grey granite (as in the photos of mossy graves: pale grey stone, black rain
    streaks running down, yellow-green lichen patches, moss thick at the foot and on the arch), leaning a little in a
    low grassy mound with a stone footing. An engraved cross on the face, three lines of worn inscription under it,
    a few grass tufts. 0.5 wide, 0.84 tall."""
    b = Builder()
    stone, lichen, moss, dark = lin("#a39e92"), lin("#b3b068"), lin("#58733a"), lin("#5a554e")

    def stone_col(c, t, u):
        col = vary(stone, c, 1.0, 7.0, 0.16)
        streak = vn((c.x * 3, c.y * 16, c.z * 1.4), 5.0)
        col = mix(col, dark, max(0.0, streak - 0.1) * 0.9)
        li = vn((c.x * 5, c.y * 9, c.z * 9), 8.0)
        col = mix(col, lichen, max(0.0, li - 0.12) * 1.3)
        mo = max(0.0, 1 - c.z / 0.14) * 0.8 + max(0.0, c.z - 0.8) * 4
        return mix(col, vary(moss, c, 9.0, 12.0, 0.2), min(0.9, mo + max(0.0, vn(c, 11.0, 6.0) - 0.5) * 0.6))

    mound_col = lambda c, t, u: mix(vary(lin("#4b5e2b"), c, 3.0, 9.0, 0.22), lin("#4d3d2b"), max(0.0, vn(c, 6.0, 7.0) - 0.3) * 1.2)
    lathe(b, [(0.42, 0.0), (0.38, 0.04), (0.3, 0.08), (0.17, 0.1), (0.0, 0.105)], 16, mound_col,
          mod=lambda r, z, a, t: (r * (1 + 0.07 * vn((math.cos(a), math.sin(a), 0), 2.0, 2.0)), z + (0.012 * vn((r * 9, a, z * 9), 4.0) if z > 0 else 0)))
    ground = list(b.bm.faces)
    xform(b, ground, Matrix.Diagonal((1.0, 0.8, 1.0, 1.0)))
    footing = [(0.15, 0.33, 0.0), (0.15, 0.33, 0.07), (0.135, 0.30, 0.12)]
    superlathe(b, footing, 12, 8.0, lambda c, t, u: mix(vary(lin("#77726a"), c, 1.0, 6.0, 0.15), moss, 0.55 * (1 - t) + 0.2), centre=(0.0, 0.0),
               mod=lambda x, y, z, a, t: (x + 0.006 * vn((x * 20, y * 20, z * 20), 1.0), y, z + 0.0))
    before = set(b.bm.faces)
    zs = [0.06, 0.15, 0.27, 0.4, 0.5, 0.58, 0.66, 0.73, 0.79, 0.83, 0.855]
    prof = []
    for z in zs:
        hy = 0.25 if z <= 0.5 else 0.25 * math.sqrt(max(0.0, 1 - ((z - 0.5) / 0.355) ** 2.2))
        prof.append((0.066 - 0.012 * max(0.0, (z - 0.5)), max(hy, 0.02), z))
    superlathe(b, prof, 16, 7.0, stone_col, mod=lambda x, y, z, a, t: (x + 0.006 * vn((y * 14, z * 14, 0), 2.0), y + 0.004 * vn((x * 30, z * 12, 0), 3.0), z))

    def surf(y, z, lift):
        return Vector((0.066 - 0.012 * max(0.0, z - 0.5) + lift, y, z))

    carve, edge = lin("#4d483f"), lin("#9b968a")
    cross = [(-0.025, 0.46), (0.025, 0.46), (0.025, 0.60), (0.10, 0.60), (0.10, 0.65), (0.025, 0.65), (0.025, 0.77), (-0.025, 0.77), (-0.025, 0.65), (-0.10, 0.65), (-0.10, 0.60), (-0.025, 0.60)]
    decal(b, cross, surf, carve, rim=edge, rim_grow=1.18, lift=0.003, sub=1)
    for row, z in enumerate((0.36, 0.28, 0.2)):
        y = -0.15
        k = 0
        while y < 0.14:
            w = 0.03 + 0.035 * ((k * 5 + row * 3) % 4) / 3
            if y + w < 0.17:
                decal(b, [(y, z), (y + w, z), (y + w, z + 0.02), (y, z + 0.02)], surf, carve, lift=0.003, sub=1)
            y += w + 0.025
            k += 1
    new = [f for f in b.bm.faces if f not in before]
    xform(b, new, Matrix.Translation((0, 0, -0.02)) @ Matrix.Rotation(0.05, 4, "Y") @ Matrix.Rotation(0.03, 4, "X"))
    for i in range(9):
        a = i * 2.4 + 0.5
        r = 0.16 + 0.2 * ((i * 7) % 5) / 5
        h = 0.08 + 0.07 * ((i * 3) % 4) / 3
        x, y = r * math.cos(a), 0.72 * r * math.sin(a)
        lean = 0.3 + 0.1 * (i % 3)
        b.cylinder((x, y, 0.1), (x + lean * h * math.cos(a), y + lean * h * math.sin(a), 0.1 + h), 0.012, 0.0, vary(lin("#6e8a3c"), (x, y, 0), i, 3.0, 0.2), seg=3)
    return finish_shared(b, "gothic_tombstone", 1000, 0.25)


def witch_cauldron() -> bpy.types.Object:
    """Cast-iron cauldron (photo: a three-legged iron pot, dull black with orange-brown rust bloom, a thick rolled lip, two
    cast ears): round belly wider than the neck, rolled rim, three splayed legs, two ears and a bail handle swung over the
    top, filled with a green brew that bubbles (domed surface, a few rising bubbles, a drip on the rim). 0.84 across,
    0.98 tall with the handle."""
    b = Builder()
    iron, rust = lin("#2b2724"), lin("#94502a")
    P = [(0.0, 0.12), (0.13, 0.125), (0.26, 0.16), (0.35, 0.25), (0.40, 0.37), (0.395, 0.49), (0.34, 0.585), (0.315, 0.64), (0.34, 0.665),
         (0.375, 0.69), (0.37, 0.725), (0.335, 0.74), (0.305, 0.715), (0.295, 0.675), (0.29, 0.62), (0.15, 0.628), (0.0, 0.64)]

    def pot_col(c, t, u):
        r = math.hypot(c.x, c.y)
        if r < 0.29 and c.z > 0.6:
            return vary(mix(lin("#5fa83a"), lin("#a9e05e"), 0.5 + 0.5 * vn((c.x * 9, c.y * 9, 0), 1.0)), c, 2.0, 8.0, 0.1)
        rv = max(0.0, vn((c.x * 6, c.y * 6, c.z * 5), 3.0) + 0.15 + 0.5 * max(0.0, 0.4 - c.z + 0.2)) 
        col = mix(iron, rust, min(0.9, rv * 1.3))
        if c.z > 0.69 and r > 0.3:
            col = mix(col, lin("#4a413a"), 0.5)
        return vary(col, c, 4.0, 14.0, 0.14)

    def mod(r, z, a, t):
        zz = z
        if z > 0.62 and r < 0.29:
            zz += 0.014 * (1 + vn((math.cos(a) * r * 14, math.sin(a) * r * 14, 0), 2.0)) * (1 - r / 0.3)
        return r * (1 + 0.006 * vn((math.cos(a) * 3, math.sin(a) * 3, z * 3), 1.0)), zz

    lathe(b, P, 22, pot_col, mod=mod)
    for k in range(3):
        a = k * 2 * PI / 3 + 0.5
        ca, sa = math.cos(a), math.sin(a)
        tube(b, [(0.27 * ca, 0.27 * sa, 0.24), (0.31 * ca, 0.31 * sa, 0.12), (0.37 * ca, 0.37 * sa, 0.0)], [0.055, 0.045, 0.036], seg=6, sub=2,
             color=lambda c, t, u: vary(mix(iron, rust, 0.3), c, 5.0, 10.0, 0.15))
    for s in (-1, 1):  # cast ears
        tube(b, [(0.0, s * 0.37, 0.6), (0.0, s * 0.45, 0.62), (0.0, s * 0.485, 0.68), (0.0, s * 0.44, 0.72), (0.0, s * 0.385, 0.7)], [0.03, 0.028, 0.028, 0.026, 0.026], seg=6, sub=2,
             color=lambda c, t, u: vary(iron, c, 6.0, 8.0, 0.1), cap0=False, cap1=False)
    bail = [(0.0, -0.46, 0.7), (0.02, -0.4, 0.9), (0.06, -0.2, 1.0), (0.07, 0.0, 1.03), (0.06, 0.2, 1.0), (0.02, 0.4, 0.9), (0.0, 0.46, 0.7)]
    tube(b, bail, [0.014] * 7, seg=5, sub=3, color=lambda c, t, u: vary(iron, c, 7.0, 8.0, 0.12))
    bub = lin("#c8f59a")
    for bx, by, bz, br in ((0.08, 0.06, 0.66, 0.065), (-0.12, -0.05, 0.665, 0.05), (0.0, -0.13, 0.66, 0.04), (-0.05, 0.12, 0.665, 0.03)):
        ell(b, (bx, by, bz), (br, br, br * 0.85), vary(bub, (bx, by, bz), 2.0, 5.0, 0.08), seg=8, rings=5)
    return finish_shared(b, "witch_cauldron", 1100, 0.25)


def _limb(b, p0, d, length, r0, depth, seed, col, rng, seg=6):
    d = Vector(d).normalized()
    pts = [Vector(p0)]
    cur, dv = Vector(p0), d
    for i in range(3):
        dv = (dv + Vector((vn((i, seed, 0.3), seed) * 0.5, vn((0.2, i, seed), seed + 3) * 0.5, vn((seed, 0.7, i), seed + 7) * 0.22 - 0.05))).normalized()
        cur = cur + dv * length / 3
        pts.append(cur)
    radii = [r0, r0 * 0.8, r0 * 0.6, r0 * 0.34]
    tube(b, pts, radii, seg=seg, sub=2 if depth >= 2 else 1, color=lambda c, t, u: col(c, depth, t, u), cap1=True)
    if depth > 0:
        spec = ((2, 0.75, 0.62), (3, -0.55, 0.7)) + (((1, -0.9, 0.55),) if depth >= 2 else ())
        for j, (pi, ang, scale) in enumerate(spec):
            axis = dv.cross(Vector((0.3, 0.2, 1.0))).normalized()
            q = Quaternion(axis, ang + rng.uniform(-0.25, 0.25))
            _limb(b, pts[pi], q @ dv, length * scale, radii[pi] * 0.8, depth - 1, seed + 1.7 + j, col, rng, max(4, seg - 1))
    return pts


def spooky_tree() -> bpy.types.Object:
    """A dead English oak (photo: a massive grey-brown trunk with deep vertical bark ridges, a fork into big limbs and
    a few bare twigs): trunk 0.4 across at the base with five buttress roots, ridged bark in two browns with pale lichen
    and green moss on the shaded side, a dark knot-hole, forking into three limbs that fork twice more into thinning,
    bleached twigs; an old iron lantern with a glowing amber flame hangs from one limb. 1.6 tall, 1.3 across."""
    b = Builder()
    rng = random.Random(7)
    dark, light, lichen, tip, moss = lin("#4a3f37"), lin("#82776a"), lin("#8b9566"), lin("#9a9184"), lin("#4e6a35")

    def bark(c, depth, t, u):
        ridge = 0.5 + 0.5 * math.sin(u * 2 * PI * 6 + vn(c, 1.0, 3.0) * 3)
        col = mix(dark, light, 0.25 + 0.5 * ridge)
        col = mix(col, tip, (0.5 if depth == 0 else 0.0) * (0.5 + t * 0.5) + (0.25 if depth == 1 else 0.0))
        li = vn((c.x * 5, c.y * 5, c.z * 5), 4.0)
        if li > 0.3:
            col = mix(col, lichen, min(0.7, (li - 0.3) * 2.2))
        if c.y > 0.0 and c.z < 0.7:
            col = mix(col, moss, 0.45 * max(0.0, vn(c, 7.0, 4.0) + 0.3))
        return vary(col, c, 2.0, 12.0, 0.1)

    def trunk_mod(t, a):
        flare = (1 - t / 0.34) ** 2 * 0.95 * max(0.0, math.cos(2.5 * a + 0.5)) ** 1.5 if t < 0.34 else 0.0
        return 1 + flare + 0.05 * math.sin(7 * a + t * 5) + 0.05 * vn((math.cos(a), math.sin(a), t * 4), 2.0)

    tube(b, [(0, 0, -0.03), (0.03, -0.02, 0.3), (-0.03, 0.03, 0.62), (0.0, 0.0, 0.92)], [0.25, 0.175, 0.145, 0.125], seg=11, sub=2,
         color=lambda c, t, u: bark(c, 3, t, u), mod=trunk_mod)
    decal(b, [(0.0, 0.5), (0.05, 0.54), (0.06, 0.64), (0.01, 0.7), (-0.045, 0.64), (-0.05, 0.54)],
          lambda y, z, lift: Vector((0.15 + lift + 0.01, y, z)), lin("#17110e"), rim=lin("#5a4a3c"), rim_grow=1.25, lift=0.004, sub=1)
    ends = []
    for k, (dv, ln) in enumerate((((0.7, 0.3, 1.0), 0.72), ((-0.55, 0.45, 0.95), 0.66), ((0.05, -0.75, 0.85), 0.7))):
        ends.append(_limb(b, (0.0, 0.0, 0.88), dv, ln, 0.115, 2, 3.0 + k * 5, bark, rng, 6))
    hook = ends[1][2]
    lamp_top = hook + Vector((0.0, 0.0, -0.17))
    tube(b, [hook, hook + Vector((0, 0, -0.08)), lamp_top], [0.006, 0.006, 0.006], seg=4, sub=1, color=lin("#1f1c1d"))
    iron_c, glow = lin("#1f1c1d"), lin("#ffb74a")
    z0 = lamp_top.z - 0.15
    b.cylinder((hook.x, hook.y, z0 - 0.015), (hook.x, hook.y, z0), 0.07, 0.07, iron_c, seg=8)
    b.cylinder((hook.x, hook.y, z0), (hook.x, hook.y, z0 + 0.12), 0.05, 0.05, glow, seg=8, cap=False)
    for k in range(4):
        a = k * PI / 2 + PI / 4
        b.cylinder((hook.x + 0.055 * math.cos(a), hook.y + 0.055 * math.sin(a), z0), (hook.x + 0.055 * math.cos(a), hook.y + 0.055 * math.sin(a), z0 + 0.12), 0.006, 0.006, iron_c, seg=4)
    b.cylinder((hook.x, hook.y, z0 + 0.12), (hook.x, hook.y, z0 + 0.17), 0.075, 0.012, iron_c, seg=8)
    return finish_shared(b, "spooky_tree", 2000, 0.3)


def _stone(base, seed, streak=0.8, moss=0.0):
    """A weathered-stone colour function: tone drift, dark rain streaks, pale lichen, optional moss low down."""
    dark, lichen, mossc = lin("#5a554e"), lin("#b3b068"), lin("#58733a")

    def fn(c, t, u):
        col = vary(base, c, seed, 7.0, 0.14)
        s = vn((c.x * 4, c.y * 14, c.z * 1.5), seed + 3.0)
        col = mix(col, dark, max(0.0, s - 0.12) * streak)
        li = vn((c.x * 6, c.y * 6, c.z * 8), seed + 6.0)
        col = mix(col, lichen, max(0.0, li - 0.25) * 1.2)
        if moss:
            col = mix(col, vary(mossc, c, seed, 10.0, 0.2), min(0.85, moss * max(0.0, 1 - c.z / 0.3) + max(0.0, vn(c, seed + 9, 5.0) - 0.55)))
        return col

    return fn


def halloween_monster() -> bpy.types.Object:
    """A stone gargoyle (photos: Gothic cathedral gargoyles, pale limestone gone grey with rain streaks and lichen): a
    crouching grotesque on a moulded plinth, hunched torso on big haunches, long forearms with clawed hands gripping the
    plinth edge, a heavy brow, short snout with two tusks, swept-back horns and pointed ears, half-open bat wings with
    three ribbed fingers and a scalloped web, and a tail curled round the plinth. Eyes glow ember orange. 0.75 across the
    plinth, 1.4 tall."""
    b = Builder()
    stone = lin("#a9a498")
    st = _stone(stone, 1.0, 0.8)
    st_wing = _stone(lin("#98938a"), 5.0, 0.6)
    plinth = [(0.37, 0.33, 0.0), (0.37, 0.33, 0.09), (0.31, 0.27, 0.15), (0.34, 0.30, 0.2), (0.34, 0.30, 0.26), (0.32, 0.28, 0.29)]
    superlathe(b, plinth, 20, 8.0, _stone(lin("#a29d91"), 9.0, 0.9, moss=0.8),
               mod=lambda x, y, z, a, t: (x + 0.008 * vn((y * 12, z * 12, 0), 2.0), y + 0.008 * vn((x * 12, z * 12, 0), 3.0), z))
    top = 0.29
    for s in (-1, 1):
        ell(b, (-0.06, s * 0.17, top + 0.14), (0.18, 0.115, 0.14), st(Vector((0, 0, 0.3)), 0, 0), seg=10, rings=7, amp=0.04, seed=2.0 + s)  # haunch
        ell(b, (0.09, s * 0.17, top + 0.02), (0.15, 0.065, 0.035), st(Vector((0, 0, 0.3)), 0, 0), seg=8, rings=4)  # rear foot
        for c in (-1, 0, 1):
            b.cylinder((0.2, s * 0.17 + c * 0.035, top + 0.02), (0.26, s * 0.17 + c * 0.045, top + 0.005), 0.016, 0.0, lin("#56524b"), seg=4)
        tube(b, [(0.07, s * 0.19, 0.80), (0.22, s * 0.23, 0.60), (0.31, s * 0.215, 0.40)], [0.085, 0.065, 0.05], seg=8, sub=2, color=st)  # arm
        ell(b, (0.35, s * 0.215, top + 0.025), (0.09, 0.055, 0.035), st(Vector((0, 0, 0.3)), 0, 0), seg=8, rings=4)
        for c in (-1, 0, 1):
            b.cylinder((0.40, s * 0.215 + c * 0.04, top + 0.02), (0.47, s * 0.215 + c * 0.05, top - 0.005), 0.017, 0.0, lin("#56524b"), seg=4)
        # horns, ears, tusks, ember eyes
        tube(b, [(0.26, s * 0.09, 1.07), (0.19, s * 0.15, 1.19), (0.08, s * 0.19, 1.30), (0.0, s * 0.17, 1.36)], [0.045, 0.036, 0.024, 0.006], seg=7, sub=2, color=st)
        ell(b, (0.2, s * 0.15, 1.04), (0.035, 0.03, 0.08), st(Vector((0, 0, 0.9)), 0, 0), seg=6, rings=4, rot=(s * 0.6, 0, 0))
        b.cylinder((0.455, s * 0.05, 0.875), (0.475, s * 0.055, 0.985), 0.017, 0.0, lin("#d9d3c3"), seg=5)
        ell(b, (0.395, s * 0.078, 1.01), (0.026, 0.026, 0.022), lin("#ff7a24"), seg=6, rings=4)
        # wings: arm, three fingers, scalloped web
        sh = Vector((0.0, s * 0.15, 0.82))
        el = Vector((-0.1, s * 0.36, 1.08))
        wr = Vector((-0.1, s * 0.52, 1.32))
        tips = [Vector((0.06, s * 0.8, 1.2)), Vector((-0.2, s * 0.82, 0.98)), Vector((-0.32, s * 0.62, 0.74))]
        tube(b, [tuple(sh), tuple(el), tuple(wr)], [0.05, 0.04, 0.03], seg=5, sub=1, color=st_wing)
        for tp in tips:
            tube(b, [tuple(wr), tuple(wr.lerp(tp, 0.5) + Vector((0, 0, 0.05))), tuple(tp)], [0.022, 0.016, 0.005], seg=5, sub=1, color=st_wing)
        scallop = lambda p, q: (p + q) / 2 - Vector((0, 0, 0.0)) + (wr - (p + q) / 2).normalized() * 0.07
        web = [sh, el, wr, tips[0], scallop(tips[0], tips[1]), tips[1], scallop(tips[1], tips[2]), tips[2], Vector((-0.2, s * 0.12, 0.54))]
        sheet(b, [tuple(p) for p in web], 0.014, lambda c, t, u: mix(st_wing(c, t, u), lin("#6f6a62"), 0.25), sag=0.03, mid=0.5)
    st0 = st(Vector((0, 0, 0.3)), 0, 0)
    tube(b, [(-0.12, 0.0, 0.5), (-0.22, 0.0, 0.8 - 0.4), (-0.3, 0.1, 0.34), (-0.31, 0.26, 0.31), (-0.18, 0.32, 0.31)], [0.075, 0.065, 0.05, 0.035, 0.012], seg=7, sub=2, color=st)
    tube(b, [(-0.17, 0, 0.42), (-0.05, 0, 0.56), (0.07, 0, 0.74), (0.17, 0, 0.9)], [0.12, 0.19, 0.19, 0.12], seg=8, sub=2, color=st)  # torso
    tube(b, [(0.14, 0, 0.86), (0.24, 0, 0.96)], [0.12, 0.1], seg=8, sub=1, color=st, cap0=False, cap1=False)  # neck
    ell(b, (0.30, 0, 0.99), (0.15, 0.14, 0.12), st0, seg=12, rings=8, amp=0.03, seed=3.0)  # skull
    ell(b, (0.37, 0, 1.045), (0.07, 0.155, 0.04), st0, seg=8, rings=5)  # brow
    ell(b, (0.42, 0, 0.945), (0.1, 0.08, 0.06), st0, seg=9, rings=6)  # snout
    ell(b, (0.40, 0, 0.865), (0.1, 0.07, 0.03), mix(st0, lin("#6f6a62"), 0.2), seg=8, rings=5)  # jaw
    ell(b, (0.2, 0, 0.78), (0.17, 0.17, 0.12), st0, seg=9, rings=5, amp=0.05, seed=4.0)  # shoulder hump
    return finish_shared(b, "halloween_monster", 3000, 0.3)


def _win(b, face, p, w, h, lit, trim, hood=False):
    """A window on a wall: frame plate, pane (lit amber or dark), optional hood. `face` is the outward axis: +x -x +y -y."""
    ax = {"+x": (1, 0), "-x": (-1, 0), "+y": (0, 1), "-y": (0, -1)}[face]
    dx, dy = ax

    def size(d, ww, hh):
        return (d if dx else ww, ww if dx else d, hh)

    def at(off):
        return (p[0] + dx * off, p[1] + dy * off, p[2])

    b.box(at(0.006), size(0.014, w + 0.026, h + 0.026), trim)
    b.box(at(0.014), size(0.012, w, h), lin("#ffb347") if lit else lin("#1d2231"))
    b.box((p[0] + dx * 0.02, p[1] + dy * 0.02, p[2] + h * 0.5 + 0.026), size(0.034, w + 0.05, 0.02), shade(trim, 0.85)) if hood else None


def haunted_manor() -> bpy.types.Object:
    """A Second Empire (mansard) Victorian mansion left to rot, from the photo of the brick Second Empire house: two tall
    storeys with a bracketed cornice, a steep curved mansard of grey slate with pedimented dormers, tall brick chimneys,
    a square corner tower with its own tall pyramidal slate cap and finial, a deep veranda on posts across the front
    (+X) with a rail, a door under it, tall windows with hoods and shutters, only some lit amber. Weathered grey-violet
    siding with streaks, off-white trim, mossy stone footing. 1.1 x 0.9, 1.7 tall."""
    b = Builder()
    siding, trim, slate, brick = lin("#5f5a68"), lin("#bdb7a8"), lin("#3a4150"), lin("#7a3f30")
    stone, wood = lin("#77726a"), lin("#5a4a3c")

    def wall(c, t, u):
        col = vary(siding, c, 1.0, 6.0, 0.1)
        s = vn((c.x * 3, c.y * 3, c.z * 1.3), 4.0)
        col = mix(col, lin("#2e2b35"), max(0.0, s - 0.1) * 0.8)
        col = mix(col, lin("#4e6a3a"), max(0.0, 0.25 - c.z) * 1.2 * max(0.0, vn(c, 8.0, 7.0) + 0.4))
        return mul(col, 0.92 if int(c.z * 14) % 2 else 1.0)

    def roof(c, t, u):
        col = vary(slate, c, 2.0, 10.0, 0.14, 0.06)
        return mul(col, 0.9 if int(u * 36) % 2 else 1.0)

    box_rings(b, [(0.0, 0.56, 0.44), (0.1, 0.56, 0.44)], lambda c, t, u: mix(vary(stone, c, 1.0, 8.0, 0.2), lin("#4e6a3a"), 0.3 * (1 - t)), 5, 4)
    box_rings(b, [(0.1, 0.52, 0.4), (0.4, 0.52, 0.4), (0.7, 0.52, 0.4)], wall, 6, 4)
    box_rings(b, [(0.68, 0.52, 0.4), (0.68, 0.555, 0.435), (0.735, 0.555, 0.435), (0.745, 0.5, 0.385)], lambda c, t, u: vary(trim, c, 3.0, 6.0, 0.1), 6, 4)
    box_rings(b, [(0.745, 0.5, 0.385), (0.96, 0.42, 0.305), (1.02, 0.3, 0.19)], roof, 6, 4)
    # dormers on the front slope and the sides
    for y in (-0.26, 0.0):
        b.box((0.43, y, 0.86), (0.08, 0.1, 0.13), trim)
        b.box((0.475, y, 0.86), (0.012, 0.07, 0.1), lin("#ffb347") if y == 0.0 else lin("#1d2231"))
        extrude(b, [(0.39, y - 0.065, 0.925), (0.39, y + 0.065, 0.925), (0.39, y, 0.99)], (0.1, 0, 0), roof)
    for sy in (-1, 1):
        b.box((-0.15, sy * 0.36, 0.86), (0.1, 0.08, 0.13), trim)
        b.box((-0.15, sy * 0.405, 0.86), (0.07, 0.012, 0.1), lin("#ffb347") if sy == 1 else lin("#1d2231"))
        extrude(b, [(-0.2, sy * 0.33, 0.925), (-0.1, sy * 0.33, 0.925), (-0.15, sy * 0.33, 0.99)], (0, sy * 0.1, 0), roof)
    for cx, cy in ((-0.28, -0.14), (-0.12, 0.2)):
        b.box((cx, cy, 1.1), (0.075, 0.075, 0.3), lambda_c(brick, cx), bevel=0.0)
        b.box((cx, cy, 1.26), (0.095, 0.095, 0.03), shade(stone, 0.9))
    # corner tower
    tc = (0.4, 0.3)
    box_rings(b, [(0.1, 0.17, 0.17), (0.6, 0.17, 0.17), (1.1, 0.17, 0.17)], wall, 4, 4, cx=tc[0], cy=tc[1])
    box_rings(b, [(1.08, 0.17, 0.17), (1.08, 0.195, 0.195), (1.14, 0.195, 0.195), (1.15, 0.17, 0.17)], lambda c, t, u: vary(trim, c, 5.0, 6.0, 0.1), 4, 4, cx=tc[0], cy=tc[1])
    box_rings(b, [(1.15, 0.17, 0.17), (1.42, 0.105, 0.105), (1.6, 0.012, 0.012)], roof, 4, 4, cx=tc[0], cy=tc[1])
    b.cylinder((tc[0], tc[1], 1.6), (tc[0], tc[1], 1.72), 0.008, 0.002, lin("#1f1c1d"), seg=4)
    ell(b, (tc[0], tc[1], 1.68), (0.02, 0.02, 0.02), lin("#1f1c1d"), seg=6, rings=4)
    # veranda
    b.box((0.64, -0.14, 0.12), (0.26, 0.5, 0.04), wood)
    b.box((0.66, -0.14, 0.46), (0.3, 0.52, 0.03), lin("#4a4a54"), rot_z=0.0)
    for y in (-0.38, -0.26, -0.14, -0.02, 0.1):
        b.cylinder((0.77, y, 0.14), (0.77, y, 0.46), 0.016, 0.014, trim, seg=6)
    b.box((0.77, -0.14, 0.27), (0.02, 0.5, 0.02), trim)
    b.box((0.77, -0.14, 0.17), (0.02, 0.5, 0.015), trim)
    for k in range(3):
        b.box((0.80 + 0.03 * k, -0.06, 0.07 - 0.02 * k), (0.06, 0.2, 0.03), shade(stone, 1.0 - 0.06 * k))
    # door and windows
    b.box((0.525, -0.06, 0.27), (0.02, 0.1, 0.22), lin("#3a2a22"))
    b.box((0.54, -0.06, 0.34), (0.01, 0.05, 0.06), lin("#ffb347"))
    for y, lit in ((-0.32, True), (0.08, False)):
        _win(b, "+x", (0.52, y, 0.28), 0.085, 0.17, lit, trim, True)
    for y, lit in ((-0.32, False), (-0.06, True), (0.08, False)):
        _win(b, "+x", (0.52, y, 0.56), 0.085, 0.17, lit, trim, True)
    for z, lit in ((0.42, False), (0.82, True)):
        _win(b, "+x", (0.565, 0.3, z), 0.075, 0.17, lit, trim)
    for x in (-0.3, 0.26):
        for z, lit in ((0.28, False), (0.56, x == -0.3)):
            _win(b, "-y", (x, -0.4, z), 0.085, 0.17, lit, trim)
    for y in (-0.22, 0.0, 0.22):
        _win(b, "-x", (-0.52, y, 0.56), 0.085, 0.17, y == 0.0, trim)
    for sy in (-1, 1):  # crooked shutters beside the front windows
        b.box((0.526, -0.32 + sy * 0.07, 0.56), (0.012, 0.03, 0.17), lin("#2f2a33"), rot_z=0.0)
    return finish_shared(b, "haunted_manor", 3200, 0.3)


def mul(c, k):
    return (c[0] * k, c[1] * k, c[2] * k, 1.0)


def lambda_c(brick, cx):
    return vary(brick, (cx, 0, 1), 3.0, 4.0, 0.15)


def candle_cluster() -> bpy.types.Object:
    """A vigil of church candles (photos: tall ivory tapers burning in an iron box of sand in a dark church): five pillar
    candles of different heights on a rusted iron dish with a rolled rim, three feet and a ring handle; each candle has a
    slightly conical column, a melted dish at the top with a thin raised rim, long wax drips of different length down its
    side, a blackened curled wick and a teardrop flame (pale core, amber tip); wax pools and a snuffed stub on the sand.
    Ivory wax warming to cream at the top. Dish 0.64 across, tallest candle 0.62."""
    b = Builder()
    iron, rust = lin("#2d2926"), lin("#7a4a2a")
    wax, cream, flame, core, wick = lin("#e9ddc0"), lin("#f6e3ad"), lin("#ffb347"), lin("#fff3c4"), lin("#1a1612")

    def dish_col(c, t, u):
        r = math.hypot(c.x, c.y)
        if c.z > 0.02 and r < 0.29:
            return vary(lin("#b6a98a"), c, 2.0, 10.0, 0.14)
        return vary(mix(iron, rust, max(0.0, vn(c, 3.0, 6.0) + 0.2) * 0.9), c, 4.0, 12.0, 0.12)

    lathe(b, [(0.0, 0.0), (0.27, 0.0), (0.305, 0.012), (0.325, 0.05), (0.31, 0.056), (0.29, 0.032), (0.0, 0.03)], 20, dish_col,
          mod=lambda r, z, a, t: (r * (1 + 0.006 * vn((math.cos(a), math.sin(a), z), 1.0, 3.0)), z))
    for k in range(3):
        a = k * 2 * PI / 3 + 0.3
        ell(b, (0.24 * math.cos(a), 0.24 * math.sin(a), 0.0), (0.035, 0.035, 0.025), iron, seg=6, rings=4)
    tube(b, [(0.31, 0, 0.04), (0.385, 0, 0.055), (0.41, 0, 0.11), (0.37, 0, 0.15)], [0.014, 0.012, 0.012, 0.011], seg=5, sub=2, color=lambda c, t, u: vary(iron, c, 5.0, 8.0, 0.1))
    z0 = 0.03
    candles = [(0.0, 0.0, 0.62, 0.072), (-0.15, 0.09, 0.45, 0.064), (0.15, -0.1, 0.37, 0.06), (0.12, 0.15, 0.27, 0.056), (-0.13, -0.15, 0.17, 0.05)]
    for i, (x, y, h, r) in enumerate(candles):
        def prof_mod(rr, z, a, t, i=i, h=h, r=r):
            d = max(0.0, math.cos(3 * a + i * 1.7)) ** 6
            ln = h * (0.2 + 0.45 * abs(math.sin(2 * a + i)))
            k = 1.0 + (0.22 * d if z > z0 + h - ln else 0.0)
            return rr * k * (1 + 0.012 * vn((math.cos(a) * 3, math.sin(a) * 3, z * 3), i)), z

        def wax_col(c, t, u, h=h, i=i):
            g = (c.z - z0) / h
            return vary(mix(wax, cream, max(0.0, g - 0.8) * 4), c, i, 8.0, 0.05)

        prof = [(r * 1.0, z0 + 0.004), (r * 0.99, z0 + h * 0.25), (r * 0.95, z0 + h * 0.55), (r * 0.92, z0 + h * 0.85), (r * 0.9, z0 + h - 0.012),
                (r * 0.97, z0 + h - 0.004), (r * 0.95, z0 + h), (r * 0.72, z0 + h - 0.014), (0.0, z0 + h - 0.02)]
        lathe(b, prof, 9, wax_col, centre=(x, y), mod=prof_mod)
        ell(b, (x, y, z0 + 0.004), (r * 1.6, r * 1.5, 0.008), vary(wax, (x, y, 0), i, 3.0, 0.05), seg=10, rings=3)
        tube(b, [(x, y, z0 + h - 0.02), (x, y, z0 + h + 0.015), (x + 0.004, y, z0 + h + 0.032)], [0.004, 0.0035, 0.003], seg=4, sub=1, color=wick)
        fh = 0.095 if i != 4 else 0.0
        if fh:
            lathe(b, [(0.0, 0.0), (0.016, 0.012), (0.021, 0.035), (0.016, 0.06), (0.008, 0.083), (0.002, fh)], 6,
                  lambda c, t, u, z=z0 + h + 0.03: mix(core, flame, min(1.0, max(0.0, (c.z - z) / 0.08))), centre=(x, y),
                  mod=lambda r, zz, a, t, h=h: (r, zz + z0 + h + 0.03))
    return finish_shared(b, "candle_cluster", 1800, 0.28)


def iron_gate() -> bpy.types.Object:
    """Cemetery gate (photos: a black wrought-iron park gate with scrolled panels, spear-topped bars and an overthrow
    arch): two square rusticated stone piers with a footing, a moulded capstone, a ball finial and an iron carriage lantern
    each (lichen and moss on the stone), between them a double gate: two rails per leaf, spear-topped bars of two
    heights, a row of C-scrolls under the top rail, an arched overthrow with a cross, one leaf standing ajar. Iron is black
    with rust blooms. 1.0 across, 0.97 tall; the opening faces -y (the front)."""
    b = Builder()
    moss, lamp = lin("#3b4a36"), lin("#ffb347")
    pier_col = _stone(lin("#8d887d"), 3.0, 0.9, moss=0.9)

    def iron(c, t=0.0, u=0.0):
        return vary(mix(lin("#25211f"), lin("#6b3f26"), max(0.0, vn(c, 2.0, 9.0) - 0.1) * 1.2), c, 3.0, 12.0, 0.1)

    for sx in (-1, 1):
        x = sx * 0.43
        prof = [(0.1, 0.1, 0.0), (0.1, 0.1, 0.09), (0.082, 0.082, 0.09)]
        for k in range(6):  # rusticated courses
            z0 = 0.1 + k * 0.088
            prof += [(0.082, 0.082, z0), (0.082, 0.082, z0 + 0.082), (0.07, 0.07, z0 + 0.088)]
        prof += [(0.082, 0.082, 0.63), (0.105, 0.105, 0.635), (0.105, 0.105, 0.67), (0.07, 0.07, 0.69)]
        superlathe(b, prof, 8, 12.0, pier_col, centre=(x, 0.0),
                   mod=lambda xx, yy, z, a, t: (xx + 0.004 * vn((yy * 30, z * 30, 0), 1.0), yy + 0.004 * vn((xx * 30, z * 30, 0), 2.0), z))
        ell(b, (x, 0, 0.745), (0.05, 0.05, 0.05), vary(lin("#8d887d"), (x, 0, 1), 4.0, 6.0, 0.14), seg=10, rings=6)
        b.box((x, -0.092, 0.50), (0.02, 0.03, 0.016), iron((x, 0, 0)))  # bracket
        b.box((x, -0.115, 0.47), (0.052, 0.052, 0.07), lamp)
        for dx in (-0.026, 0.026):
            for dy in (-0.09, -0.14):
                b.cylinder((x + dx, dy, 0.435), (x + dx, dy, 0.505), 0.004, 0.004, iron((x, 0, 0)), seg=4)
        b.cylinder((x, -0.115, 0.505), (x, -0.115, 0.535), 0.045, 0.008, iron((x, 0, 0)), seg=4)
        b.box((x, -0.115, 0.43), (0.06, 0.06, 0.01), iron((x, 0, 0)))
    for leaf, (x0, x1, ang) in enumerate(((-0.35, 0.0, 0.0), (0.0, 0.35, -0.35))):
        n = 6
        hx = x1 if leaf == 1 else x0

        def at(u: float) -> tuple[float, float]:
            d = (x0 + (x1 - x0) * u) - hx
            return hx + d * math.cos(ang), -d * math.sin(ang)

        for i in range(n + 1):
            u = i / n
            x, y = at(u)
            top = 0.58 + (0.055 if i % 2 == 0 else 0.0) + 0.04 * math.sin(PI * u)
            c = iron((x, y, 0.3))
            b.cylinder((x, y, 0.05), (x, y, top), 0.0075, 0.0075, c, seg=4)
            b.cylinder((x, y, top), (x, y, top + 0.055), 0.015, 0.0, c, seg=4)
        for z in (0.12, 0.5):
            xa, ya = at(0.0)
            xb, yb = at(1.0)
            b.cylinder((xa, ya, z), (xb, yb, z), 0.011, 0.011, iron((xa, ya, z)), seg=4)
        for i in range(n):  # C-scrolls under the top rail
            xa, ya = at((i + 0.5) / n)
            ca, sa = math.cos(ang), -math.sin(ang)
            sgn = 1 if i % 2 else -1
            pts = [(xa + 0.026 * math.cos(t) * ca * sgn, ya + 0.026 * math.cos(t) * sa * sgn, 0.4 + 0.026 * math.sin(t)) for t in (0.5, 1.9, 3.3, 4.6)]
            tube(b, pts, [0.005, 0.0045, 0.004, 0.003], seg=4, sub=1, color=iron((xa, ya, 0.4)), cap0=False, cap1=False)
    pts = [(-0.36 + 0.72 * t / 8, 0, 0.7 + 0.15 * math.sin(PI * t / 8)) for t in range(9)]
    tube(b, pts, [0.011] * 9, seg=4, sub=1, color=iron((0, 0, 0.8)))
    tube(b, [(0, 0, 0.84), (0, 0, 0.97)], [0.009, 0.007], seg=4, sub=1, color=iron((0, 0, 0.9)))
    tube(b, [(-0.045, 0, 0.925), (0.045, 0.0, 0.925)], [0.008, 0.008], seg=4, sub=1, color=iron((0, 0, 0.9)))
    return finish_shared(b, "iron_gate", 2600, 0.3)


HALLOWEEN = {
    "candle_cluster": candle_cluster,
    "iron_gate": iron_gate,
    "jack_o_lantern": jack_o_lantern,
    "haunted_manor": haunted_manor,
    "halloween_ghost": halloween_ghost,
    "halloween_monster": halloween_monster,
    "spooky_tree": spooky_tree,
    "gothic_tombstone": gothic_tombstone,
    "witch_cauldron": witch_cauldron,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(HALLOWEEN)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = HALLOWEEN[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:18s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

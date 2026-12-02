"""Build real tree species headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_trees.py [--out apps/web/public/models] [--only tree_oak]

Modelled from reference photographs (Wikimedia Commons, `docs/reference/01_tree_species/`, git-ignored) read for
proportions and colours only. Every species has its own trunk, limb pattern, crown outline and palette:

- `tree`          London plane: tall ovoid crown, pale grey bark mottled with olive, limbs forking high.
- `tree_oak`      English oak: short thick buttressed bole, heavy limbs spreading wide, broad dense dark crown.
- `tree_linden`   Small-leaved lime: short bole, many ascending limbs, dense rounded ovoid crown, light green.
- `tree_birch`    Silver birch: slender white trunk with dark bands, airy crown, drooping twigs, small light leaves.
- `tree_poplar`   Lombardy poplar: a narrow column of upswept limbs hugging the trunk.
- `tree_willow`   Weeping willow: stout fork, a dome whose pale yellow-green strands hang almost to the ground.
- `conifer`       Norway spruce: straight spire, whorls of drooping sprays, gaps between tiers, dark blue-green.
- `conifer_pine`  Stone pine: long bare reddish trunk and a flat umbrella of dark pads.

Z is up (the exporter turns it into +Y), base on z = 0. Colours are the raw hex values (`build_ocean.lin`), so the
file holds exactly the colour typed. Seeded randomness only: every build gives the same files.
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, mix, shade, tint  # noqa: E402
from build_ocean import lin  # noqa: E402
from mathutils import Matrix, Quaternion, Vector, noise  # noqa: E402

BUDGET = {k: 12000 for k in ("tree","tree_oak","tree_linden","tree_birch","tree_poplar","tree_willow","conifer","conifer_pine")}
UP = Vector((0, 0, 1))


def dir_of(az: float, el: float) -> Vector:
    return Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))


def turn(v: Vector, axis: Vector, ang: float) -> Vector:
    return Matrix.Rotation(ang, 3, axis.normalized()) @ v


def clump(b: Builder, c, radii, col, i: int, seg: int = 6, rings: int = 3, along: Vector | None = None, amp: float = 0.4):
    """A ragged bunch of leaves: an ellipsoid, optionally turned so its long axis follows `along`, with lumps at its own scale."""
    verts = b.sphere(c, radii, col, seg=seg, rings=rings)
    cv = Vector(c)
    q = Vector((1, 0, 0)).rotation_difference(along.normalized()) if along is not None else None
    r = max(radii)
    for v in verts:
        d = v.co - cv
        if q is not None:
            d = q @ d
            v.co = cv + d
        if d.length > 1e-6:
            n = noise.noise(d * (2.6 / r) + Vector((i * 1.7, i * 0.9, i * 2.3)))
            v.co += d.normalized() * n * r * amp


def crown_color(P: dict, up: float, outer: float, i: int):
    light = max(0.0, min(1.0, 0.55 * up + 0.45 * outer))
    dark, leaf, sun = lin(P["dark"]), lin(P["leaf"]), lin(P["sun"])
    col = mix(dark, leaf, min(1.0, light * 1.6)) if light < 0.62 else mix(leaf, sun, (light - 0.62) / 0.38)
    return tint(col, i * 2.9, P["vary"])


def limb(b: Builder, rng: random.Random, P: dict, p, d: Vector, length: float, r0: float, depth: int, sites: list, bark) -> None:
    """A bending limb in three segments; forks into children down to depth 0, whose ends are the foliage sites."""
    pts = [Vector(p)]
    cur = d.normalized()
    segs = 3 if depth > 0 else 2
    for _ in range(segs):
        jitter = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * P["bend"]
        cur = (cur + jitter + Vector((0, 0, P["up"] - P["droop"]))).normalized()
        nxt = pts[-1] + cur * (length / segs)
        if "crown" in P:  # limbs stay inside the species' crown outline
            zc, rz, rx = P["crown"]
            nxt.z = min(nxt.z, zc + rz * 0.97)
            lim = rx * 0.97 * math.sqrt(max(0.06, 1 - ((nxt.z - zc) / rz) ** 2))
            h = math.hypot(nxt.x, nxt.y)
            if h > lim:
                nxt.x, nxt.y = nxt.x * lim / h, nxt.y * lim / h
        pts.append(nxt)
    r1 = r0 * P["taper"]
    for i in range(segs):
        ra, rb = r0 + (r1 - r0) * i / segs, r0 + (r1 - r0) * (i + 1) / segs
        b.cylinder(pts[i], pts[i + 1], ra, rb, tint(bark, rng.uniform(0, 50), 0.14), seg=P["bseg"], cap=(i == segs - 1))
    if depth == 0:
        sites.extend((pt, cur) for pt in pts[2:])
        return
    for k in range(P["kids"]):
        t = 1 + (k + rng.uniform(0.2, 0.8)) / P["kids"] * (segs - 1)  # along the limb, outer two thirds
        i = min(segs - 1, int(t))
        base = pts[i] + (pts[i + 1] - pts[i]) * (t - i)
        side = turn(cur, UP.cross(cur) if abs(cur.z) < 0.95 else Vector((1, 0, 0)), rng.uniform(0.35, 0.8) * rng.choice((-1, 1)))
        side = turn(side, cur, rng.uniform(0, 2 * math.pi))
        limb(b, rng, P, base, side, length * P["shrink"] * rng.uniform(0.8, 1.1), r1 * 0.78, depth - 1, sites, bark)
    limb(b, rng, P, pts[-1], cur, length * P["shrink"] * rng.uniform(0.85, 1.05), r1 * 0.85, depth - 1, sites, bark)


def deciduous(name: str, P: dict, seed: int) -> bpy.types.Object:
    b = Builder()
    rng = random.Random(seed)
    bark, bark2 = lin(P["bark"]), lin(P["bark2"])
    th = P["trunk_h"]
    # Trunk: root flare, buttress roots, a leaning bole.
    lean = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * P["lean"]
    pts = [Vector((0, 0, -0.02))] + [Vector((lean.x * s * s, lean.y * s * s, th * s)) for s in (0.12, 0.4, 0.75, 1.0)]
    for i in range(len(pts) - 1):
        t0, t1 = i / (len(pts) - 1), (i + 1) / (len(pts) - 1)
        ra = P["trunk_r"] * (1.0 + P["flare"] * (1 - t0) ** 3) * (1 - 0.3 * t0)
        rb = P["trunk_r"] * (1.0 + P["flare"] * (1 - t1) ** 3) * (1 - 0.3 * t1)
        b.cylinder(pts[i], pts[i + 1], ra, rb, mix(tint(bark, i * 3.1, 0.2), bark2, 0.35 * ((i + seed) % 2)), seg=P["tseg"], cap=(i == len(pts) - 2))
    for k in range(P["roots"]):
        a = k / P["roots"] * 2 * math.pi + rng.uniform(-0.3, 0.3)
        b.cylinder((math.cos(a) * P["trunk_r"] * 0.5, math.sin(a) * P["trunk_r"] * 0.5, 0.07), (math.cos(a) * P["trunk_r"] * 2.6, math.sin(a) * P["trunk_r"] * 2.6, -0.015), P["trunk_r"] * 0.55, P["trunk_r"] * 0.12, shade(bark, 0.85), seg=6)
    if P.get("bands_n"):  # birch: dark horizontal lenticel bands
        for k in range(P["bands_n"]):
            s = 0.1 + 0.85 * rng.random()
            c = Vector((lean.x * s * s, lean.y * s * s, th * s))
            r = P["trunk_r"] * (1 - 0.3 * s) * 1.06
            b.cylinder(c - Vector((0, 0, 0.006 * rng.uniform(0.6, 1.4))), c + Vector((0, 0, 0.006 * rng.uniform(0.6, 1.4))), r, r, lin(P["band"]), seg=P["tseg"], cap=False)
    # Limbs from the top of the bole (and a few lower down).
    sites: list = []
    n = P["limbs"]
    for k in range(n):
        az = k / n * 2 * math.pi + rng.uniform(-0.35, 0.35)
        s = P["limb_z"][0] + (P["limb_z"][1] - P["limb_z"][0]) * rng.random()
        start = Vector((lean.x * s * s, lean.y * s * s, th * s))
        el = P["elev"] * rng.uniform(0.8, 1.15)
        limb(b, rng, P, start, dir_of(az, el), P["limb_len"] * rng.uniform(0.8, 1.15), P["limb_r"] * rng.uniform(0.85, 1.1), P["depth"], sites, bark)
    # Crown: clumps at the twig ends, pulled in to the crown envelope so the outline is the species' own.
    zc, rz, rx = P["crown"]
    zs = [s[0].z for s in sites]
    zlo, zhi = min(zs), max(zs)
    count = 0
    placed: list = []
    for i, (pt, dirv) in enumerate(sites):
        for j in range(P["per"]):
            c = Vector(pt) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.7, 1))) * P["spread"]
            q = math.sqrt((c.x**2 + c.y**2) / rx**2 + ((c.z - zc) / rz) ** 2)
            if q > 1.0:
                c = Vector((0, 0, zc)) + (c - Vector((0, 0, zc))) / (q * rng.uniform(0.94, 1.04))
            placed.append((c, rng.uniform(0.8, 1.2) * P["clump_r"]))
    for i in range(P["fill"]):  # dark inner clumps: no hole shows the sky through the crown
        a = rng.uniform(0, 2 * math.pi)
        rad = rx * 0.5 * math.sqrt(rng.random())
        placed.append((Vector((math.cos(a) * rad, math.sin(a) * rad, zc + rz * rng.uniform(-0.5, 0.6))), P["clump_r"] * 1.35))
    for i, (c, r) in enumerate(placed):
        up = (c.z - zlo) / max(1e-6, zhi - zlo)
        outer = min(1.0, math.hypot(c.x, c.y) / rx)
        clump(b, c, (r, r * 0.92, r * P["flat"]), crown_color(P, up, outer, i), i)
        count += 1
    return b.finish(name, BUDGET[name], 0.35)


PLANE = dict(bark="#b2aa96", bark2="#8c9275", trunk_h=0.55, trunk_r=0.065, flare=0.5, roots=4, lean=0.02, tseg=9, bseg=5, limbs=6, limb_z=(0.8, 1.0), elev=1.0,
             limb_len=0.55, limb_r=0.042, depth=2, kids=2, shrink=0.62, taper=0.62, bend=0.3, up=0.12, droop=0.05, crown=(1.05, 0.62, 0.52),
             clump_r=0.098, per=3, spread=0.07, fill=14, flat=0.82, dark="#2e6a28", leaf="#5a9a36", sun="#a6cf5a", vary=0.16)
OAK = dict(bark="#5f5042", bark2="#463a2f", trunk_h=0.24, trunk_r=0.12, flare=0.7, roots=6, lean=0.04, tseg=10, bseg=7, limbs=5, limb_z=(0.85, 1.0), elev=0.45,
           limb_len=0.78, limb_r=0.085, depth=2, kids=3, shrink=0.55, taper=0.55, bend=0.42, up=0.08, droop=0.07, crown=(0.7, 0.5, 0.92),
           clump_r=0.123, per=3, spread=0.09, fill=14, flat=0.78, dark="#27511d", leaf="#4a7b28", sun="#86b247", vary=0.18)
LINDEN = dict(bark="#6c6254", bark2="#554c40", trunk_h=0.36, trunk_r=0.062, flare=0.4, roots=3, lean=0.02, tseg=9, bseg=5, limbs=9, limb_z=(0.85, 1.0), elev=1.05,
              limb_len=0.46, limb_r=0.036, depth=2, kids=2, shrink=0.66, taper=0.6, bend=0.3, up=0.14, droop=0.03, crown=(0.88, 0.58, 0.5),
              clump_r=0.092, per=3, spread=0.07, fill=14, flat=0.85, dark="#3e7a2c", leaf="#69a83d", sun="#aad35c", vary=0.14)
BIRCH = dict(bark="#e4e0d3", bark2="#cfcabb", trunk_h=0.78, trunk_r=0.042, flare=0.3, roots=3, lean=0.05, tseg=7, bseg=5, limbs=8, limb_z=(0.55, 1.0), elev=1.0,
             limb_len=0.46, limb_r=0.02, depth=2, kids=2, shrink=0.7, taper=0.55, bend=0.34, up=0.05, droop=0.2, crown=(1.1, 0.58, 0.34),
             clump_r=0.070, per=3, spread=0.06, fill=14, flat=0.8, dark="#5f9438", leaf="#86b845", sun="#bad56b", vary=0.12, bands_n=30, band="#2f2c28")
POPLAR = dict(bark="#6e6252", bark2="#564c3f", trunk_h=0.22, trunk_r=0.052, flare=0.4, roots=3, lean=0.01, tseg=8, bseg=5, limbs=15, limb_z=(0.3, 1.0), elev=1.3,
              limb_len=0.7, limb_r=0.022, depth=1, kids=2, shrink=0.72, taper=0.55, bend=0.16, up=0.2, droop=0.0, crown=(0.95, 0.85, 0.2),
              clump_r=0.070, per=3, spread=0.05, fill=14, flat=1.0, dark="#27562a", leaf="#4a8035", sun="#86b34c", vary=0.14)


def make_plane() -> bpy.types.Object:
    """London plane of a boulevard (photo: plane.jpg): 22 m tall, crown 14 m wide, grey bark flaking to olive and cream."""
    return deciduous("tree", PLANE, 11)


def make_oak() -> bpy.types.Object:
    """English oak (oak.jpg): a short thick bole with a hollow and buttress roots, huge crooked limbs, crown wider than tall."""
    return deciduous("tree_oak", OAK, 23)


def make_linden() -> bpy.types.Object:
    """Small-leaved lime (linden.jpg): a street tree with a short bole and a dense, regular, rounded-ovoid crown."""
    return deciduous("tree_linden", LINDEN, 37)


def make_birch() -> bpy.types.Object:
    """Silver birch (birch.jpg): white bark banded with black, an airy narrow crown of drooping twigs and small leaves."""
    return deciduous("tree_birch", BIRCH, 41)


def make_poplar() -> bpy.types.Object:
    """Lombardy poplar (poplar.jpg): a tall narrow column, limbs sweeping up along the trunk."""
    return deciduous("tree_poplar", POPLAR, 53)


def make_willow() -> bpy.types.Object:
    """Weeping willow (willow.jpg): stout short trunk forking into arching limbs; pale yellow-green strands hang to the ground."""
    b = Builder()
    rng = random.Random(61)
    bark, bark2 = lin("#5b5046"), lin("#463d35")
    pts = [Vector((0, 0, -0.02)), Vector((0.01, 0, 0.08)), Vector((0.03, 0.01, 0.2)), Vector((0.05, 0.01, 0.32))]
    for i in range(3):
        r0, r1 = 0.11 * (1.3 - 0.4 * i / 3), 0.11 * (1.3 - 0.4 * (i + 1) / 3)
        b.cylinder(pts[i], pts[i + 1], r0, r1 * (0.8 if i == 2 else 1), tint(bark, i * 2.0, 0.2), seg=10, cap=(i == 2))
    sites: list = []
    P = dict(bseg=5, bend=0.3, up=0.1, droop=0.08, taper=0.6, kids=2, shrink=0.6)
    for k in range(5):
        az = k / 5 * 2 * math.pi + rng.uniform(-0.3, 0.3)
        limb(b, rng, P, pts[-1] + Vector((0, 0, -0.02 * k)), dir_of(az, 0.9), 0.5 * rng.uniform(0.85, 1.15), 0.07, 1, sites, bark2)
    cen = Vector((0.04, 0.0, 0.0))
    hi = max(s[0].z for s in sites)
    n = 0
    for i, (pt, _) in enumerate(sites):  # dome of leaves over the limbs
        c = Vector(pt) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.5, 1))) * 0.07
        r = rng.uniform(0.11, 0.16)
        clump(b, c, (r, r, r * 0.8), tint(mix(lin("#5b7d32"), lin("#8fae48"), min(1, c.z / hi)), i * 2.7, 0.14), i)
    # Pendant strands: three stacked elongated clumps each, hung from the dome edge, swaying a little with height.
    for i in range(64):
        a = i / 64 * 2 * math.pi + rng.uniform(-0.1, 0.1)
        rho = rng.uniform(0.28, 0.72)
        ztop = hi * (0.95 - 0.55 * (rho / 0.72) ** 2) + 0.05
        sway = rng.uniform(0, 6.28)
        for k in range(3):
            z = ztop - 0.16 * (k + 0.5) * (0.5 + 0.6 * (ztop / hi))
            if z < 0.06:
                break
            x = math.cos(a) * rho + 0.02 * math.sin(sway + k)
            y = math.sin(a) * rho + 0.02 * math.cos(sway + k)
            col = tint(mix(lin("#7d9c3c"), lin("#a9c15a"), 0.3 + 0.2 * k % 1.0), i * 1.9 + k, 0.16)
            clump(b, (x, y, z), (0.05, 0.05, 0.12), col, 100 + i * 3 + k, seg=6, rings=3, amp=0.35)
    return b.finish("tree_willow", BUDGET["tree_willow"], 0.35)


def make_spruce() -> bpy.types.Object:
    """Norway spruce (spruce.jpg): a straight spire, whorls of drooping sprays with dark gaps between tiers, blue-green."""
    b = Builder()
    rng = random.Random(71)
    bark = lin("#5a4636")
    dark, leaf, sun = lin("#244a34"), lin("#35653f"), lin("#5a8a52")
    b.cylinder((0, 0, -0.02), (0, 0, 1.8), 0.05, 0.008, bark, seg=7)
    core = b.cylinder((0, 0, 0.22), (0, 0, 1.78), 0.24, 0.01, dark, seg=10, cap=True)  # dense dark core: the gaps between whorls are shadow, not sky
    for v in core:
        n = noise.noise(Vector((v.co.x * 5, v.co.y * 5, v.co.z * 3)))
        v.co.x *= 1.0 + 0.12 * n
        v.co.y *= 1.0 + 0.12 * n
    levels = 11
    k = 0
    for i in range(levels):
        t = i / (levels - 1)
        z = 0.3 + t * 1.38
        length = 0.46 * (1 - t) ** 0.85 + 0.07
        nb = 7 if t < 0.55 else 6
        for j in range(nb):
            a = j / nb * 2 * math.pi + i * 0.9 + rng.uniform(-0.2, 0.2)
            droop = 0.28 * length + 0.02
            out = Vector((math.cos(a), math.sin(a), 0))
            for f in (0.42, 0.82):
                c = out * (length * f) + Vector((0, 0, z - droop * f * f * 1.3))
                along = Vector((out.x, out.y, -0.45 + 0.5 * f))
                col = tint(mix(dark, mix(leaf, sun, 0.5 * t), f * 0.9), k * 1.3, 0.14)
                clump(b, c, (length * 0.33, length * 0.17 + 0.012, 0.04 + 0.1 * length * 0.2), col, k, seg=6, rings=3, along=along, amp=0.4)
                k += 1
    b.cylinder((0, 0, 1.6), (0, 0, 1.9), 0.03, 0.004, shade(leaf, 0.9), seg=6)
    return b.finish("conifer", BUDGET["conifer"], 0.35)


def make_pine() -> bpy.types.Object:
    """Stone pine (stonepine.jpg): a long bare, leaning reddish trunk and a wide flat umbrella of dark green pads."""
    b = Builder()
    rng = random.Random(83)
    bark, bark2 = lin("#8c5c3d"), lin("#5e3f2c")
    pts = [Vector((0, 0, -0.02)), Vector((0.02, 0.01, 0.2)), Vector((-0.01, 0.03, 0.45)), Vector((0.03, 0.02, 0.7)), Vector((0.05, 0.0, 0.95))]
    for i in range(4):
        ra, rb = 0.07 - 0.02 * i / 4, 0.07 - 0.02 * (i + 1) / 4
        b.cylinder(pts[i], pts[i + 1], ra * (1.25 if i == 0 else 1), rb, mix(tint(bark, i * 2.2, 0.2), bark2, 0.3 * (i % 2)), seg=9, cap=(i == 3))
    top = pts[-1]
    sites: list = []
    P = dict(bseg=5, bend=0.25, up=0.04, droop=0.02, taper=0.6, kids=2, shrink=0.55)
    for k in range(6):
        az = k / 6 * 2 * math.pi + rng.uniform(-0.3, 0.3)
        limb(b, rng, P, top + Vector((0, 0, -0.12 * rng.random())), dir_of(az, 0.7), 0.5 * rng.uniform(0.8, 1.2), 0.04, 1, sites, bark)
    dk, lf, sn = lin("#2f5b34"), lin("#47773f"), lin("#6f9b53")
    for i, (pt, _) in enumerate(sites):  # flat pads of needles at the limb ends, a little higher toward the middle
        for j in range(2):
            c = Vector(pt) + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0, 0.6))) * 0.07
            r = rng.uniform(0.17, 0.24)
            up = max(0.0, min(1.0, (c.z - 0.9) / 0.35))
            col = tint(mix(dk, mix(lf, sn, up), 0.4 + 0.6 * up), i * 2.3 + j, 0.14)
            clump(b, c, (r, r * 0.92, r * 0.3), col, i * 2 + j, seg=9, rings=4, amp=0.35)
    for j in range(5):  # crown centre
        a = j / 5 * 2 * math.pi
        clump(b, (top.x + math.cos(a) * 0.12, top.y + math.sin(a) * 0.12, top.z + 0.12 + 0.03 * (j % 2)), (0.18, 0.17, 0.1), tint(lf, j * 3.3, 0.14), 200 + j, seg=8, rings=4, amp=0.35)
    return b.finish("conifer_pine", BUDGET["conifer_pine"], 0.35)


MODELS = {
    "tree": make_plane,
    "tree_oak": make_oak,
    "tree_linden": make_linden,
    "tree_birch": make_birch,
    "tree_poplar": make_poplar,
    "tree_willow": make_willow,
    "conifer": make_spruce,
    "conifer_pine": make_pine,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(MODELS)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = MODELS[name]()
        xs = [v.co.x for v in obj.data.vertices]
        ys = [v.co.y for v in obj.data.vertices]
        zs = [v.co.z for v in obj.data.vertices]
        side = max(max(xs) - min(xs), max(ys) - min(ys))
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:13s} {tris:5d} triangles {size / 1024:6.1f} KB  side {side:.3f}  height {max(zs) - min(zs):.3f}  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

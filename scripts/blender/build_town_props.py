"""Build street and garden props for towns headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_town_props.py [--out apps/web/public/models] [--only park_bench]

Modelled from reference photographs (Wikimedia Commons, `docs/reference/town/<model>/`, git-ignored, licences in
`sources.json`) read for proportions and colours: a park bench of reddish-brown slats on black cast-iron ends, a wide
tiered stone fountain in a low basin, a market stall with crates of produce in green and white trays, a weathered picket
fence with grey-white pickets, a clipped box hedge, a window-box planter, a farm gate between oak posts, a split-log
rail fence of crossed stakes with stacked rails, and a dry-stone wall of grey and ochre rock with upright copes.
Length along +X, base on z = 0, one mesh, vertex colours. Every large part is tinted cell by cell: no flat single colour.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade, tint  # noqa: E402
from build_ocean import ell, lin, mix  # noqa: E402
from realistic_parts import hv, lathe, masonry, rbox, vary  # noqa: E402

PI = math.pi
BUDGET = {"park_bench": 1500, "stone_fountain": 1800, "market_stall": 2200, "picket_fence": 1400, "boxwood_hedge": 1200, "flower_planter": 1300, "village_gate": 1700, "rail_fence": 1100, "stone_wall": 1500}


def park_bench() -> bpy.types.Object:
    """Park bench after the photo (1.0 x 0.42 x 0.56): five reddish-brown slats on the seat, three on the back, each in its own
    tone with a weathered grey edge, on black cast-iron ends whose legs splay and whose back posts rake, with arm rests."""
    b = Builder()
    wood = lin("#8c4f36")
    iron = lin("#232326")
    for i in range(5):  # seat slats (slight dip toward the back)
        b.box((0, -0.17 + i * 0.075, 0.30 - 0.004 * i), (0.98, 0.066, 0.03), vary(wood, 0.16, i, 1, warm=0.08), bevel=0.003)
    for i in range(3):  # back slats, leaning back
        z = 0.39 + i * 0.1
        rbox(b, (0, 0.2 + (z - 0.39) * 0.14, z + 0.04), (0.98, 0.03, 0.082), vary(wood, 0.16, i + 9, 2, warm=0.08), rot=(-0.2, 0.0, 0.0))
    for sx in (-0.47, 0.47):  # cast-iron end: legs, raked back post, arm rest and its scroll
        rbox(b, (sx, -0.17, 0.14), (0.04, 0.045, 0.30), iron, rot=(0.12, 0.0, 0.0))
        rbox(b, (sx, 0.17, 0.14), (0.04, 0.045, 0.30), iron, rot=(-0.12, 0.0, 0.0))
        rbox(b, (sx, 0.2, 0.52), (0.04, 0.05, 0.50), iron, rot=(-0.2, 0.0, 0.0))
        b.box((sx, 0.0, 0.27), (0.04, 0.4, 0.03), iron)
        rbox(b, (sx, -0.03, 0.41), (0.045, 0.40, 0.03), iron, rot=(0.0, 0.0, 0.0))
        b.box((sx, -0.18, 0.35), (0.04, 0.035, 0.14), iron)
        ell(b, (sx, -0.2, 0.425), (0.03, 0.035, 0.025), iron, seg=6, rings=3)
    for z in (0.26,):  # stretchers
        b.box((0, -0.17, z), (0.94, 0.03, 0.03), iron)
        b.box((0, 0.17, z), (0.94, 0.03, 0.03), iron)
    return b.finish("park_bench", BUDGET["park_bench"], 0.3)


def picket_fence() -> bpy.types.Object:
    """Weathered picket fence after the photo (1.0 x 0.05 x 0.42): pointed pickets, each its own grey-white tone and
    leaning a hair, alternate heights, two rails, two posts with ball caps; the paint is flaking grey at the foot."""
    b = Builder()
    paint = lin("#e0dccf")
    old = lin("#9b9686")
    for i, sx in enumerate((-0.5, 0.5)):
        b.box((sx, 0, 0.21), (0.06, 0.06, 0.42), vary(mix(paint, old, 0.3), 0.1, i, 3), bevel=0.004)
        ell(b, (sx, 0, 0.445), (0.04, 0.04, 0.04), shade(paint, 0.95), seg=8, rings=5)
    for z in (0.12, 0.30):
        b.box((0, 0.034, z), (1.0, 0.024, 0.04), vary(old, 0.1, int(z * 100), 4))
    for i in range(14):
        x = -0.455 + i * 0.07
        h = 0.34 + 0.025 * ((i * 5) % 3) / 2
        c = vary(mix(paint, old, 0.15 + 0.3 * max(0, hv(i, 7))), 0.1, i, 5, warm=0.05)
        rbox(b, (x, 0, 0.03 + h / 2), (0.05, 0.02, h), c, rot=(0.0, 0.015 * hv(i, 8), 0.0))
        b.cylinder((x, 0, 0.03 + h), (x, 0, 0.03 + h + 0.04), 0.0345, 0.004, c, seg=4)
    return b.finish("picket_fence", BUDGET["picket_fence"], 0.25)


def boxwood_hedge() -> bpy.types.Object:
    """A clipped box hedge (1.0 x 0.34 x 0.36): a dense flat-topped block of tight leaves, dark inside and in the shade, lighter
    yellow-green on the sunlit top, made of many small leaf clumps so the clipped surface is knobbly, not a smooth loaf."""
    b = Builder()
    leaf = lin("#3f7a36")
    dark = lin("#2c5a2b")
    b.box((0, 0, 0.12), (0.98, 0.3, 0.24), shade(dark, 0.9), bevel=0.03)
    for i in range(11):
        x = -0.46 + i * 0.092
        for j, y in enumerate((-0.085, 0.0, 0.085)):
            top = 0.27 + 0.012 * hv(i, j, 3)
            c = vary(mix(leaf, lin("#6aa045"), 0.25 + 0.25 * max(0, hv(i, j, 4))), 0.16, i, j, 5, warm=0.08)
            ell(b, (x + 0.02 * hv(i, j, 6), y, top - 0.02), (0.062, 0.075, 0.07), c, seg=6, rings=3, amp=0.14, seed=i * 3 + j)
            if j != 1:
                ell(b, (x + 0.03 * hv(i, j, 9), y * 1.3, 0.14 + 0.03 * hv(i, j, 7)), (0.075, 0.08, 0.09), vary(mix(leaf, dark, 0.35), 0.14, i, j, 8), seg=6, rings=3, amp=0.1, seed=i + 20 * j)
    return b.finish("boxwood_hedge", BUDGET["boxwood_hedge"], 0.35)


def flower_planter() -> bpy.types.Object:
    """Wooden window-box planter (0.64 x 0.24 x 0.3): weathered painted planks with dark joints, dark soil, a dense cushion of
    red, pink, white, yellow and violet flowers on green leaves, a few trailing over the front edge."""
    b = Builder()
    wood = lin("#7a5a3c")
    soil = lin("#2f241b")
    for k in range(3):  # three planks high, each its own tone
        b.box((0, 0, 0.04 + k * 0.065), (0.64, 0.24, 0.068), vary(wood, 0.14, k, 11, warm=0.06), bevel=0.004)
    b.box((0, 0, 0.205), (0.58, 0.19, 0.02), soil)
    for sx in (-0.26, 0.26):
        b.box((sx, 0, 0.06), (0.045, 0.265, 0.12), shade(wood, 0.72), bevel=0.006)
    petals = [lin("#d8332e"), lin("#e86aa8"), lin("#f2efe6"), lin("#f0c030"), lin("#8a5ad0")]
    for i in range(20):
        x = -0.27 + (i % 10) * 0.06
        y = -0.05 + 0.1 * ((i // 10) + 0.2 * ((i * 7) % 3 - 1))
        z = 0.235 + 0.014 * ((i * 3) % 4)
        b.cylinder((x, y, 0.21), (x, y, z), 0.006, 0.005, lin("#3f7a35"), seg=4)
        ell(b, (x, y, z + 0.02), (0.04, 0.04, 0.022), vary(petals[(i * 3) % len(petals)], 0.1, i, 12), seg=7, rings=4)
        ell(b, (x, y, z + 0.04), (0.012, 0.012, 0.008), lin("#e8c040"), seg=4, rings=2)
    for i in range(12):  # leaves and trailing stems
        ell(b, (-0.28 + i * 0.05, 0.05 * (-1) ** i, 0.225), (0.05, 0.04, 0.028), vary(lin("#3a7a32"), 0.2, i, 13), seg=6, rings=3, amp=0.1)
    for i, x in enumerate((-0.2, 0.05, 0.22)):
        ell(b, (x, -0.125, 0.17), (0.03, 0.015, 0.045), vary(lin("#4a8a3a"), 0.15, i, 14), seg=6, rings=3)
    return b.finish("flower_planter", BUDGET["flower_planter"], 0.3)


def market_stall() -> bpy.types.Object:
    """Market stall after the photo (1.0 x 0.7 x 0.85): four posts, a red-and-cream striped canopy with a scalloped valance,
    a counter carrying crates in green and white trays heaped with produce (cabbages, aubergines, tomatoes, oranges, herbs),
    and a price board; weathered wood in several tones."""
    b = Builder()
    wood = lin("#8a6038")
    dark = lin("#5a3d24")
    red = lin("#c0392b")
    cream = lin("#efe6d0")
    for k, (sx, sy) in enumerate(((-0.46, -0.30), (0.46, -0.30), (-0.46, 0.30), (0.46, 0.30))):
        b.box((sx, sy, 0.39), (0.05, 0.05, 0.78), vary(dark, 0.12, k, 21))
    stripes = 8
    for i in range(stripes):  # sloped striped canopy: front lower than back
        x0 = -0.52 + i * 1.04 / stripes
        c = vary(red if i % 2 == 0 else cream, 0.06, i, 22)
        rbox(b, (x0 + 1.04 / stripes / 2, 0.0, 0.80), (1.04 / stripes, 0.8, 0.02), c, rot=(-0.12, 0.0, 0.0))
    for i in range(stripes):  # scalloped valance on the front edge
        x0 = -0.52 + i * 1.04 / stripes + 1.04 / stripes / 2
        c = red if i % 2 == 0 else cream
        rbox(b, (x0, -0.395, 0.745), (1.04 / stripes * 0.98, 0.012, 0.075), c, rot=(-0.12, 0.0, 0.0))
        rbox(b, (x0, -0.397, 0.693), (1.04 / stripes * 0.7, 0.012, 0.035), shade(c, 0.95), rot=(-0.12, 0.0, 0.0))
    b.box((0, -0.18, 0.30), (0.98, 0.36, 0.04), vary(wood, 0.1, 1, 23), bevel=0.006)
    b.box((0, -0.18, 0.14), (0.94, 0.3, 0.26), vary(dark, 0.1, 2, 23), bevel=0.006)
    b.box((0, 0.30, 0.10), (0.9, 0.04, 0.2), shade(wood, 0.85), bevel=0.004)
    trays = [lin("#3f8a4a"), lin("#ece9e0"), lin("#3f8a4a"), lin("#ece9e0")]
    produce = [("#8cb04a", 0.04), ("#5a2a55", 0.032), ("#d33a2c", 0.03), ("#f0a030", 0.034)]  # cabbage, aubergine, tomato, orange
    for k, x in enumerate((-0.345, -0.115, 0.115, 0.345)):
        b.box((x, -0.18, 0.345), (0.2, 0.26, 0.05), trays[k], bevel=0.004)
        col, r = produce[k]
        for n in range(6):
            ell(b, (x - 0.06 + 0.06 * (n % 3), -0.18 - 0.06 + 0.12 * (n // 3), 0.4 + 0.008 * (n % 2)), (r, r, r * 0.9), vary(lin(col), 0.14, n, k, 24), seg=5, rings=3)
    for k in range(5):  # a bunch of herbs standing in the back
        ell(b, (-0.35 + k * 0.17, 0.12, 0.34), (0.04, 0.03, 0.09), vary(lin("#4f8a3a"), 0.2, k, 25), seg=5, rings=4, amp=0.15, seed=k)
    b.box((0.0, 0.18, 0.62), (0.7, 0.02, 0.2), cream, bevel=0.002)
    b.box((0.0, 0.17, 0.62), (0.64, 0.01, 0.14), vary(lin("#24331f"), 0.05, 1, 26))
    return b.finish("market_stall", BUDGET["market_stall"], 0.3)


def stone_fountain() -> bpy.types.Object:
    """Tiered stone fountain after the town-park photos (diameter 1, height 0.62): a wide low circular basin with a moulded rim and
    water, a vase-shaped pedestal, two bowls, a spout column with a finial and arcs of falling water. Weathered limestone in
    varied tones, green on the lower rim and wet stone below the water line, bright water."""
    b = Builder()
    stone = lin("#c2bcae")
    moss = lin("#6c7a58")

    def st(seed, wet=0.0):
        def fn(p, n):
            a = math.atan2(p.y, p.x)
            c = vary(stone, 0.14, int(a * 7), int(p.z * 30), seed, warm=0.05)
            if p.z < 0.11:
                c = mix(c, moss, 0.35 + 0.3 * max(0, hv(int(a * 7), seed)))
            return c

        return fn

    basin = [(0.5, 0.0), (0.52, 0.04), (0.53, 0.12), (0.5, 0.17), (0.47, 0.17), (0.455, 0.13), (0.45, 0.04), (0.0, 0.04)]
    lathe(b, [(0.0, 0.0)] + basin[:-1] + [(0.0, 0.04)], 18, st(51), phase=PI / 18)
    b.cylinder((0, 0, 0.13), (0, 0, 0.15), 0.455, 0.455, lin("#5aa0c0"), seg=18)  # the water
    ped = [(0.0, 0.04), (0.12, 0.04), (0.1, 0.1), (0.06, 0.17), (0.05, 0.24), (0.08, 0.29), (0.0, 0.29)]
    lathe(b, ped, 12, st(52), phase=PI / 12)
    bowl = [(0.0, 0.3), (0.07, 0.3), (0.2, 0.355), (0.235, 0.4), (0.215, 0.4), (0.0, 0.34)]
    lathe(b, bowl, 14, st(53), phase=PI / 14)
    b.cylinder((0, 0, 0.375), (0, 0, 0.392), 0.2, 0.2, lin("#5aa0c0"), seg=14)
    col = [(0.0, 0.39), (0.04, 0.39), (0.025, 0.46), (0.035, 0.52), (0.055, 0.55), (0.02, 0.585), (0.0, 0.6)]
    lathe(b, col, 10, st(54), phase=PI / 10)
    ell(b, (0, 0, 0.625), (0.028, 0.028, 0.034), shade(stone, 1.1), seg=8, rings=5)
    for k in range(6):  # jets falling from the column into the bowl and from the bowl into the basin
        a = k * PI / 3 + 0.4
        b.cylinder((math.cos(a) * 0.03, math.sin(a) * 0.03, 0.55), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.41), 0.008, 0.006, lin("#c4e4f0"), seg=4)
        b.cylinder((math.cos(a) * 0.22, math.sin(a) * 0.22, 0.4), (math.cos(a) * 0.32, math.sin(a) * 0.32, 0.16), 0.007, 0.006, lin("#c4e4f0"), seg=4)
    return b.finish("stone_fountain", BUDGET["stone_fountain"], 0.35)


def village_gate() -> bpy.types.Object:
    """A farm gate between two oak posts (1.0 x 0.1 x 0.62), after the field gates of the photos: grey-weathered oak with
    darker heartwood patches, a five-bar gate with a diagonal brace, an arched lintel of boards, and iron strap hinges and a
    latch. Each board its own tone."""
    b = Builder()
    oak = lin("#8e7a5c")
    dark = lin("#5f4a32")
    iron = lin("#2d2d31")
    for i, sx in enumerate((-0.5, 0.5)):
        b.box((sx, 0, 0.30), (0.09, 0.09, 0.60), vary(dark, 0.14, i + 1, 31, warm=0.05), bevel=0.01)
        b.cylinder((sx, 0, 0.60), (sx, 0, 0.66), 0.062, 0.02, vary(oak, 0.1, i + 4, 32), seg=6)
    b.box((0, 0, 0.53), (1.0, 0.07, 0.05), vary(dark, 0.1, 20, 33), bevel=0.005)
    for k, (x, z) in enumerate(((-0.3, 0.575), (-0.15, 0.6), (0.0, 0.615), (0.15, 0.6), (0.3, 0.575))):
        b.box((x, 0, z), (0.17, 0.05, 0.06), vary(oak, 0.14, k + 8, 34, warm=0.05), bevel=0.004)
    for k, z in enumerate((0.08, 0.17, 0.26, 0.35, 0.44)):
        b.box((0, 0.012, z), (0.86, 0.03, 0.05), vary(oak, 0.16, k + 12, 35, warm=0.06), bevel=0.004)
    for sx in (-0.4, 0.4):
        b.box((sx, 0.012, 0.26), (0.05, 0.034, 0.44), vary(dark, 0.1, int(sx * 10), 36), bevel=0.004)
    b.cylinder((-0.36, 0.014, 0.09), (0.36, 0.014, 0.43), 0.02, 0.02, shade(oak, 0.85), seg=5)
    for z in (0.14, 0.38):
        b.box((-0.455, 0.035, z), (0.09, 0.012, 0.025), iron, bevel=0.002)
        b.cylinder((-0.485, 0.04, z - 0.02), (-0.485, 0.04, z + 0.02), 0.014, 0.014, iron, seg=6)
    b.box((0.37, 0.034, 0.27), (0.05, 0.014, 0.03), iron, bevel=0.002)
    return b.finish("village_gate", BUDGET["village_gate"], 0.3)


def rail_fence() -> bpy.types.Object:
    """A split-rail fence after the photo (1.0 x 0.07 x 0.40): at each of three stations two stakes cross in an X, and the
    rails lie stacked in the fork, grey-brown weathered logs with paler split faces, bark patches and a slight sag."""
    b = Builder()
    wood = lin("#7d6a52")
    old = lin("#a39581")
    bark = lin("#5b4c3a")
    for i, sx in enumerate((-0.5, 0.0, 0.5)):
        for k, lean in enumerate((-1, 1)):
            h = 0.4 + 0.012 * ((i + k) % 2)
            b.cylinder((sx - lean * 0.035, 0.0, 0.0), (sx + lean * 0.035, 0.0, h), 0.03, 0.022, vary(wood, 0.12, i * 2 + k, 41, warm=0.05), seg=6)
    for j, z in enumerate((0.15, 0.24, 0.33)):
        for k, dy in enumerate((0.0, 0.0)):
            pass
        sag = 0.014 * (1 + (j % 2))
        pts = [(-0.52, 0.0, z), (-0.26, 0.0, z - sag), (0.0, 0.0, z - sag * 0.6), (0.26, 0.0, z - sag), (0.52, 0.0, z + 0.004 * j)]
        for q in range(len(pts) - 1):
            r0, r1 = 0.024 - 0.002 * (q % 2), 0.022 + 0.002 * (q % 2)
            c = mix(vary(wood, 0.14, j * 4 + q, 42), old, 0.4 * max(0, hv(j, q, 43)))
            b.cylinder(pts[q], pts[q + 1], r0, r1, c, seg=6, cap=(q == len(pts) - 2))
        b.cylinder((-0.46, 0.0, z + 0.012), (0.46, 0.0, z + 0.012), 0.012, 0.012, shade(bark, 1.1), seg=4)
    return b.finish("rail_fence", BUDGET["rail_fence"], 0.3)


def stone_wall() -> bpy.types.Object:
    """A dry-stone wall after the photo (1.0 x 0.14 x 0.30): irregular grey and ochre rocks laid in courses (large at the base,
    smaller above), a rubble core, upright 'cock and hen' copes along the top, moss and lichen patches. Every rock its own tone."""
    b = Builder()
    greys = [lin(c) for c in ("#9a978f", "#aaa498", "#837f78", "#b0a07c", "#c0b9aa", "#9a8f7b")]
    moss = lin("#5d7a43")
    b.box((0, 0, 0.12), (0.98, 0.1, 0.24), lin("#6f6a60"), bevel=0.01)  # the dark core
    for course, (z, n, h) in enumerate(((0.065, 5, 0.13), (0.175, 6, 0.1))):
        step = 1.0 / n
        for i in range(n):
            x = -0.5 + (i + 0.5) * step + (0.025 if course else 0.0) + 0.02 * hv(i, course, 51)
            w = step * (0.9 + 0.08 * hv(i, course, 52))
            for side in (-1, 1):
                ell(b, (x, side * 0.045, z + 0.01 * hv(i, course, 53 + side)), (w / 2 + 0.02, 0.05, h / 2 + 0.006 * hv(i, course, 54)), vary(greys[(i * 2 + course * 3 + (side > 0)) % 6], 0.1, i, course, 55 + side), seg=6, rings=3, amp=0.07, seed=i + course * 11 + side * 5)
    for i in range(6):  # upright copes
        x = -0.43 + i * 0.17
        ell(b, (x, 0, 0.265), (0.065, 0.058, 0.07), vary(greys[(i + 1) % 6], 0.1, i, 57), seg=6, rings=4, amp=0.1, seed=i + 60)
    for i, x in enumerate((-0.33, 0.1, 0.38)):
        ell(b, (x, 0.07, 0.2), (0.05, 0.01, 0.04), vary(moss, 0.15, i, 58), seg=6, rings=3, amp=0.1, seed=i + 40)
    return b.finish("stone_wall", BUDGET["stone_wall"], 0.35)


PROPS = {
    "park_bench": park_bench,
    "stone_fountain": stone_fountain,
    "market_stall": market_stall,
    "picket_fence": picket_fence,
    "boxwood_hedge": boxwood_hedge,
    "flower_planter": flower_planter,
    "village_gate": village_gate,
    "rail_fence": rail_fence,
    "stone_wall": stone_wall,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(PROPS)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = PROPS[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:16s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

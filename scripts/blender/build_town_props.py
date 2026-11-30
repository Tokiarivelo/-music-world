"""Build street and garden props for towns headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_town_props.py [--out apps/web/public/models] [--only park_bench]

Modelled from reference photographs read for proportions and colours only (a weathered teak park bench with slatted back,
arm rests and bracketed apron; a white picket fence with pointed pickets on two rails; a canopy market stall; a trimmed
box hedge; a flower planter; a tiered stone fountain). Length along +X, base on z = 0, one mesh, vertex colours.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade, tint  # noqa: E402
from build_ocean import ell, lin  # noqa: E402

PI = math.pi
BUDGET = {"park_bench": 1500, "stone_fountain": 1800, "market_stall": 2200, "picket_fence": 1400, "boxwood_hedge": 1200, "flower_planter": 1300, "village_gate": 1700, "rail_fence": 1100, "stone_wall": 1500}


def park_bench() -> bpy.types.Object:
    """Weathered teak bench: seat slats, slatted back, two arms, bracketed apron, four legs (1.0 x 0.42 x 0.56)."""
    b = Builder()
    wood = lin("#8d8779")
    dark = lin("#6c675c")
    for i in range(6):  # seat slats
        b.box((0, -0.17 + i * 0.068, 0.30), (0.98, 0.055, 0.03), tint(wood, i + 1, 0.12), bevel=0.004)
    for i in range(7):  # back slats, leaning back a little
        z = 0.34 + i * 0.062
        b.box((0, 0.19 - (z - 0.34) * 0.22, z + 0.05), (0.98, 0.028, 0.05), tint(wood, i + 9, 0.12), bevel=0.004)
    for sx in (-0.47, 0.47):  # side frame: front and rear leg, arm, back post
        b.box((sx, -0.17, 0.15), (0.05, 0.05, 0.30), dark, bevel=0.004)
        b.box((sx, 0.15, 0.15), (0.05, 0.05, 0.30), dark, bevel=0.004)
        b.box((sx, 0.19, 0.50), (0.05, 0.05, 0.40), dark, bevel=0.004)
        b.box((sx, -0.02, 0.42), (0.06, 0.40, 0.03), shade(wood, 0.92), bevel=0.006)
        b.box((sx, -0.17, 0.36), (0.045, 0.045, 0.14), dark, bevel=0.004)
    b.box((0, -0.17, 0.26), (0.98, 0.04, 0.07), dark, bevel=0.004)  # apron front
    b.box((0, 0.15, 0.26), (0.98, 0.04, 0.07), dark, bevel=0.004)
    b.box((0, 0.20, 0.30), (0.98, 0.04, 0.08), dark, bevel=0.004)
    for sx in (-0.30, 0.0, 0.30):  # decorative brackets under the apron
        b.box((sx, -0.17, 0.205), (0.07, 0.03, 0.05), shade(wood, 0.8), bevel=0.004)
    b.box((0, 0.20, 0.74), (0.98, 0.045, 0.045), dark, bevel=0.006)  # top rail
    return b.finish("park_bench", BUDGET["park_bench"], 0.3)


def picket_fence() -> bpy.types.Object:
    """White painted fence: pointed pickets on two rails between posts (1.0 x 0.05 x 0.42)."""
    b = Builder()
    paint = lin("#f3efe6")
    grey = lin("#b8b3a6")
    for sx in (-0.5, 0.5):
        b.box((sx, 0, 0.21), (0.055, 0.055, 0.42), shade(paint, 0.94), bevel=0.006)
        b.cylinder((sx, 0, 0.42), (sx, 0, 0.46), 0.032, 0.012, paint, seg=6)
    for z in (0.12, 0.30):
        b.box((0, 0.03, z), (1.0, 0.025, 0.04), grey, bevel=0.003)
    for i in range(14):
        x = -0.455 + i * 0.07
        h = 0.34 + 0.02 * ((i * 5) % 3) / 2
        c = tint(paint, i + 3, 0.05)
        b.box((x, 0, 0.03 + h / 2), (0.05, 0.02, h), c, bevel=0.002)
        b.cylinder((x, 0, 0.03 + h), (x, 0, 0.03 + h + 0.04), 0.0345, 0.004, c, seg=4)
    return b.finish("picket_fence", BUDGET["picket_fence"], 0.25)


def boxwood_hedge() -> bpy.types.Object:
    """A trimmed hedge: a dense green block with a rounded top built from overlapping blobs (1.0 x 0.34 x 0.36)."""
    b = Builder()
    leaf = lin("#46843c")
    b.box((0, 0, 0.12), (1.0, 0.32, 0.24), shade(leaf, 0.8), bevel=0.03)
    for i in range(9):
        x = -0.44 + i * 0.11
        for j, y in enumerate((-0.08, 0.08)):
            ell(b, (x + 0.03 * j, y, 0.25), (0.085, 0.11, 0.1), tint(leaf, i * 2 + j, 0.2), seg=8, rings=5, amp=0.12, seed=i + j * 3)
    return b.finish("boxwood_hedge", BUDGET["boxwood_hedge"], 0.35)


def flower_planter() -> bpy.types.Object:
    """Wooden window-box planter with soil and a cushion of red, pink, white and yellow flowers (0.64 x 0.24 x 0.3)."""
    b = Builder()
    wood = lin("#7a5232")
    soil = lin("#3a2a1e")
    b.box((0, 0, 0.1), (0.64, 0.24, 0.2), wood, bevel=0.012)
    b.box((0, 0, 0.205), (0.58, 0.19, 0.02), soil)
    for sx in (-0.26, 0.26):
        b.box((sx, 0, 0.06), (0.04, 0.26, 0.12), shade(wood, 0.8), bevel=0.006)
    petals = [lin("#d8332e"), lin("#e86aa8"), lin("#f2efe6"), lin("#f0c030"), lin("#8a5ad0")]
    for i in range(18):
        x = -0.27 + (i % 9) * 0.0675
        y = -0.05 + 0.1 * ((i // 9) + 0.2 * ((i * 7) % 3 - 1))
        z = 0.27 + 0.03 * ((i * 3) % 4)
        b.cylinder((x, y, 0.21), (x, y, z), 0.006, 0.005, lin("#3f7a35"), seg=4)
        ell(b, (x, y, z + 0.02), (0.035, 0.035, 0.028), tint(petals[i % len(petals)], i, 0.1), seg=7, rings=4)
    for i in range(10):  # green leaves
        ell(b, (-0.27 + i * 0.06, 0.03 * (-1) ** i, 0.235), (0.04, 0.03, 0.02), tint(lin("#3a7a32"), i, 0.2), seg=6, rings=3)
    return b.finish("flower_planter", BUDGET["flower_planter"], 0.3)


def market_stall() -> bpy.types.Object:
    """Wooden market stall: four posts, striped red-and-cream canopy, counter, crates of fruit and vegetables (1.0 x 0.7 x 0.85)."""
    b = Builder()
    wood = lin("#8a6038")
    dark = lin("#5a3d24")
    red = lin("#c0392b")
    cream = lin("#efe6d0")
    for sx in (-0.46, 0.46):
        b.box((sx, -0.30, 0.39), (0.05, 0.05, 0.78), dark, bevel=0.004)
        b.box((sx, 0.30, 0.39), (0.05, 0.05, 0.78), dark, bevel=0.004)
    stripes = 8
    for i in range(stripes):  # sloped striped canopy: front lower than back
        x0 = -0.52 + i * 1.04 / stripes
        c = red if i % 2 == 0 else cream
        b.box((x0 + 1.04 / stripes / 2, 0.0, 0.80), (1.04 / stripes, 0.76, 0.02), c, bevel=0.002, rot_z=0.0)
    for i in range(stripes):  # scalloped valance on the front edge
        x0 = -0.52 + i * 1.04 / stripes + 1.04 / stripes / 2
        b.cylinder((x0, -0.40, 0.80), (x0, -0.40, 0.70), 0.065, 0.02, red if i % 2 == 0 else cream, seg=6)
    b.box((0, -0.18, 0.30), (0.98, 0.34, 0.04), wood, bevel=0.006)  # counter top
    b.box((0, -0.18, 0.14), (0.94, 0.30, 0.26), dark, bevel=0.006)  # counter body
    b.box((0, 0.30, 0.10), (0.9, 0.04, 0.2), shade(wood, 0.85), bevel=0.004)
    fruits = [lin("#d33a2c"), lin("#f0a030"), lin("#78a838"), lin("#e8d040")]
    for k, x in enumerate((-0.33, -0.11, 0.11, 0.33)):  # crates and heaps
        b.box((x, -0.18, 0.36), (0.18, 0.24, 0.07), shade(wood, 0.9), bevel=0.004)
        for n in range(6):
            ell(b, (x - 0.06 + 0.04 * (n % 3), -0.18 - 0.05 + 0.1 * (n // 3), 0.43), (0.035, 0.035, 0.032), tint(fruits[k], n + k * 6, 0.12), seg=6, rings=4)
    b.box((0.0, 0.18, 0.62), (0.7, 0.02, 0.2), cream, bevel=0.002)  # price board
    return b.finish("market_stall", BUDGET["market_stall"], 0.3)


def stone_fountain() -> bpy.types.Object:
    """Tiered stone fountain: low octagonal basin with water, pedestal, upper bowl, spout column and finial (diameter 1, height 0.62)."""
    b = Builder()
    stone = lin("#c2bcae")
    water = lin("#5aa0c0")
    moss = lin("#6c7a58")
    b.cylinder((0, 0, 0), (0, 0, 0.10), 0.5, 0.5, shade(stone, 0.85), seg=12)
    b.cylinder((0, 0, 0.10), (0, 0, 0.17), 0.52, 0.47, stone, seg=12)  # basin rim
    b.cylinder((0, 0, 0.11), (0, 0, 0.145), 0.43, 0.43, water, seg=12)
    for k in range(12):  # stones of the rim
        a = k * 2 * PI / 12
        b.box((math.cos(a) * 0.49, math.sin(a) * 0.49, 0.185), (0.17, 0.06, 0.04), tint(stone, k, 0.1), bevel=0.006, rot_z=a + PI / 2)
    b.cylinder((0, 0, 0.12), (0, 0, 0.30), 0.10, 0.07, stone, seg=10)  # pedestal
    b.cylinder((0, 0, 0.30), (0, 0, 0.34), 0.08, 0.20, shade(stone, 1.05), seg=10)
    b.cylinder((0, 0, 0.34), (0, 0, 0.40), 0.22, 0.23, stone, seg=12)  # upper bowl
    b.cylinder((0, 0, 0.375), (0, 0, 0.395), 0.19, 0.19, water, seg=12)
    b.cylinder((0, 0, 0.40), (0, 0, 0.56), 0.035, 0.022, stone, seg=8)  # spout column
    b.cylinder((0, 0, 0.55), (0, 0, 0.60), 0.05, 0.015, shade(stone, 1.1), seg=8)
    ell(b, (0, 0, 0.62), (0.03, 0.03, 0.035), shade(stone, 1.15), seg=8, rings=5)
    for k in range(4):  # jets of water falling from the column into the bowl
        a = k * PI / 2 + 0.4
        b.cylinder((math.cos(a) * 0.03, math.sin(a) * 0.03, 0.54), (math.cos(a) * 0.14, math.sin(a) * 0.14, 0.40), 0.008, 0.006, lin("#bfe0ee"), seg=4)
    for k in range(5):  # moss on the basin
        a = k * 1.3
        ell(b, (math.cos(a) * 0.5, math.sin(a) * 0.5, 0.06), (0.05, 0.03, 0.03), moss, seg=6, rings=3)
    return b.finish("stone_fountain", BUDGET["stone_fountain"], 0.35)


def village_gate() -> bpy.types.Object:
    """A farm gate in a timber frame: two stout posts with caps, a lintel arch of boards, a five-bar gate with a Z brace
    and iron hinges (1.0 x 0.1 x 0.62). Weathered oak, dark iron."""
    b = Builder()
    oak = lin("#8a6a43")
    dark = lin("#5b432a")
    iron = lin("#2f2f33")
    for i, sx in enumerate((-0.5, 0.5)):
        b.box((sx, 0, 0.30), (0.09, 0.09, 0.60), tint(dark, i + 1, 0.06), bevel=0.01)
        b.cylinder((sx, 0, 0.60), (sx, 0, 0.66), 0.062, 0.02, tint(oak, i + 4, 0.05), seg=6)
    # the arched lintel: boards stepping up to the middle
    b.box((0, 0, 0.53), (1.0, 0.07, 0.05), tint(dark, 20, 0.05), bevel=0.005)  # the tie beam, set into both posts
    for k, (x, z) in enumerate(((-0.3, 0.575), (-0.15, 0.6), (0.0, 0.615), (0.15, 0.6), (0.3, 0.575))):
        b.box((x, 0, z), (0.17, 0.05, 0.06), tint(oak, k + 8, 0.06), bevel=0.004)
    # the gate leaf, set back a little from the posts
    for k, z in enumerate((0.08, 0.17, 0.26, 0.35, 0.44)):
        b.box((0, 0.012, z), (0.86, 0.03, 0.05), tint(oak, k + 12, 0.07), bevel=0.004)
    for sx in (-0.4, 0.4):
        b.box((sx, 0.012, 0.26), (0.05, 0.034, 0.44), tint(dark, int(sx * 10), 0.05), bevel=0.004)
    b.cylinder((-0.36, 0.012, 0.09), (0.36, 0.012, 0.43), 0.02, 0.02, shade(oak, 0.85), seg=5)  # Z brace
    for z in (0.14, 0.38):
        b.box((-0.455, 0.035, z), (0.09, 0.012, 0.025), iron, bevel=0.002)
        b.cylinder((-0.485, 0.04, z - 0.02), (-0.485, 0.04, z + 0.02), 0.014, 0.014, iron, seg=6)
    b.box((0.37, 0.034, 0.27), (0.05, 0.014, 0.03), iron, bevel=0.002)  # latch
    return b.finish("village_gate", BUDGET["village_gate"], 0.3)


def rail_fence() -> bpy.types.Object:
    """A farm post-and-rail fence: leaning grey-brown posts, three crossing split rails, one tipped slightly (1.0 x 0.07 x 0.40)."""
    b = Builder()
    wood = lin("#7d6a52")
    old = lin("#9b8c76")
    for i, sx in enumerate((-0.5, 0.0, 0.5)):
        h = 0.38 + 0.02 * (i % 2)
        b.cylinder((sx, 0, 0.0), (sx + 0.006 * (i - 1), 0, h), 0.034, 0.026, tint(wood, i + 2, 0.08), seg=7)
        b.cylinder((sx + 0.006 * (i - 1), 0, h), (sx + 0.006 * (i - 1), 0, h + 0.02), 0.026, 0.012, shade(old, 0.9), seg=7)
    for j, z in enumerate((0.1, 0.22, 0.34)):
        tilt = 0.012 * (1 if j == 1 else -1 if j == 2 else 0)
        b.cylinder((-0.5, 0.034, z), (0.5, 0.034, z + tilt), 0.02, 0.018, tint(old, j + 6, 0.07), seg=6)
        b.cylinder((-0.5, 0.034, z), (0.5, 0.034, z + tilt), 0.018, 0.02, tint(wood, j + 9, 0.07), seg=6)
    return b.finish("rail_fence", BUDGET["rail_fence"], 0.3)


def stone_wall() -> bpy.types.Object:
    """A dry-stone garden wall: irregular grey and ochre stones in two courses, flat capstones, a few moss patches (1.0 x 0.14 x 0.30)."""
    b = Builder()
    greys = [lin(c) for c in ("#8e8b84", "#a09b8f", "#77746e", "#9a8f7a", "#b0aa9c")]
    moss = lin("#5d7a43")
    b.box((0, 0, 0.12), (1.0, 0.11, 0.24), shade(greys[3], 1.0), bevel=0.01)  # the solid core, mortar tone
    for course, (z, n, h) in enumerate(((0.07, 5, 0.14), (0.19, 5, 0.12))):
        step = 1.0 / n
        for i in range(n):
            x = -0.5 + (i + 0.5) * step + (0.02 if course else 0.0)
            w = step * (0.88 + 0.08 * ((i * 3 + course) % 3) / 2)
            ell(b, (x, 0.0, z), (w / 2 + 0.01, 0.07, h / 2 + 0.01 * (i % 2)), tint(greys[(i + course * 2) % 5], i + course * 7, 0.08), seg=8, rings=5, amp=0.1, seed=i + course * 11)
    for i in range(4):
        x = -0.4 + i * 0.27
        b.box((x, 0, 0.29), (0.3, 0.14, 0.04), tint(greys[(i + 1) % 5], i + 30, 0.06), bevel=0.012)  # capstones
    for i, x in enumerate((-0.28, 0.12, 0.41)):
        ell(b, (x, 0.05, 0.3), (0.05, 0.03, 0.012), tint(moss, i, 0.15), seg=6, rings=3, amp=0.1, seed=i + 40)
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

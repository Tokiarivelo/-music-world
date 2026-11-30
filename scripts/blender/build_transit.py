"""Build the transit rolling stock headlessly with Blender (bpy 5): a metro cab car, a metro middle car and a cable car cabin.

    ~/.venvs/bpy/bin/python scripts/blender/build_transit.py [--out apps/web/public/models] [--only metro_head]

Modelled from reference photographs read for proportions and colours only (docs/reference/transit, git-ignored): an Alstom
Metropolis metro (silver-white body, blue cap, orange waist stripe, dark skirt, double sliding doors between large windows,
sloped glazed cab front with a destination display and low headlights, roof air-conditioning units, bogies with wheels) and
a gondola cabin of an aerial tramway (a charcoal, fully glazed box with a chamfered floor, light grey roof, carrier arm
with a sheave wheel carriage). Length along +X, floor near z = 0, one mesh, raw vertex colours. The metro cars are about
1.6 times stockier than the real ones so they read from the explore view; they join end to end (length 1.0 each).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
import bmesh  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
from build_ocean import ell, lin  # noqa: E402

BUDGET = {"metro_head": 2600, "metro_car": 2000, "cable_cabin": 2200}

SILVER = lin("#bfc4cb")
WHITE = lin("#f3f4f6")
BLUE = lin("#1f3f7a")
ORANGE = lin("#e8742c")
SKIRT = lin("#2c2f36")
GLASS = lin("#222d3a")
DOOR = lin("#9aa0a8")
RUBBER = lin("#25272c")
GREY = lin("#aab0b8")


def hull(b: Builder, pts, color) -> None:
    """Convex hull of points painted in one colour (a wedge, a nose, a chamfered box)."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
    b._paint(faces, color)


def bogie(b: Builder, x: float) -> None:
    b.box((x, 0, 0.045), (0.2, 0.17, 0.03), SKIRT, bevel=0.004)
    for dx in (-0.055, 0.055):
        for y in (-0.082, 0.082):
            b.cylinder((x + dx, y - 0.011, 0.032), (x + dx, y + 0.011, 0.032), 0.03, 0.03, lin("#6d7078"), seg=10)


def carbody(b: Builder, x0: float, x1: float) -> None:
    """The shell between x0 and x1: grey lower panel, white upper panel, blue roof edge, orange stripe, doors, windows."""
    cx, L = (x0 + x1) / 2, x1 - x0
    b.box((cx, 0, 0.082), (L, 0.2, 0.05), SKIRT, bevel=0.004)  # skirt
    b.box((cx, 0, 0.133), (L, 0.24, 0.054), SILVER, bevel=0.01)  # lower panel
    b.box((cx, 0, 0.207), (L, 0.24, 0.094), WHITE, bevel=0.008)  # window band panel
    b.box((cx, 0, 0.262), (L, 0.236, 0.022), BLUE, bevel=0.008)  # blue roof edge
    b.box((cx, 0, 0.283), (L, 0.2, 0.026), shade(BLUE, 1.25), bevel=0.01)  # roof
    b.box((cx, 0, 0.301), (L * 0.9, 0.13, 0.014), GREY, bevel=0.006)  # roof ridge
    for sx in (-0.26, 0.26):
        if x0 < cx + sx * L < x1:
            b.box((cx + sx * L, 0, 0.316), (0.2, 0.11, 0.024), shade(GREY, 0.85), bevel=0.005)  # air-conditioning unit
    for s in (-1, 1):
        y = s * 0.1215
        b.box((cx, y, 0.153), (L - 0.01, 0.004, 0.011), ORANGE, bevel=0.001)  # the stripe
        n = 4
        for k in range(n):
            u = x0 + L * (k + 0.5) / n
            b.box((u, y, 0.195), (0.115, 0.005, 0.118), DOOR, bevel=0.002)  # double sliding door
            b.box((u - 0.027, y + s * 0.003, 0.215), (0.04, 0.004, 0.075), GLASS, bevel=0.001)
            b.box((u + 0.027, y + s * 0.003, 0.215), (0.04, 0.004, 0.075), GLASS, bevel=0.001)
            b.box((u, y + s * 0.0035, 0.2), (0.003, 0.004, 0.11), shade(DOOR, 0.7), bevel=0.0005)  # the door seam
            if k < n - 1:
                w = L / n - 0.12
                b.box((u + L / n / 2, y, 0.215), (w, 0.005, 0.078), GLASS, bevel=0.002)  # a large window between doors
    for x in (x0, x1):
        b.box((x, 0, 0.19), (0.016, 0.19, 0.15), RUBBER, bevel=0.003)  # the gangway between cars


def metro_car() -> bpy.types.Object:
    """Middle car (1.0 x 0.24 x 0.33): the shell with doors and windows on two bogies."""
    b = Builder()
    carbody(b, -0.5, 0.5)
    bogie(b, -0.33)
    bogie(b, 0.33)
    return b.finish("metro_car", BUDGET["metro_car"], 0.25)


def metro_head() -> bpy.types.Object:
    """Cab car: the shell to x = 0.34, then a sloped, glazed cab front with a destination display and low headlights."""
    b = Builder()
    carbody(b, -0.5, 0.34)
    bogie(b, -0.33)
    bogie(b, 0.3)
    # the nose: a lower white bumper and a blue cap above the windscreen, both tapering toward the front
    hull(b, [(0.34, -0.12, 0.062), (0.34, 0.12, 0.062), (0.34, -0.12, 0.185), (0.34, 0.12, 0.185), (0.5, -0.095, 0.075), (0.5, 0.095, 0.075), (0.49, -0.095, 0.16), (0.49, 0.095, 0.16)], WHITE)
    hull(b, [(0.34, -0.12, 0.185), (0.34, 0.12, 0.185), (0.34, -0.118, 0.272), (0.34, 0.118, 0.272), (0.49, -0.095, 0.16), (0.49, 0.095, 0.16), (0.47, -0.085, 0.268), (0.47, 0.085, 0.268)], BLUE)
    hull(b, [(0.482, -0.08, 0.172), (0.482, 0.08, 0.172), (0.462, -0.078, 0.255), (0.462, 0.078, 0.255), (0.486, -0.08, 0.176), (0.486, 0.08, 0.176)], GLASS)  # the windscreen
    hull(b, [(0.34, -0.12, 0.275), (0.34, 0.12, 0.275), (0.47, -0.085, 0.268), (0.47, 0.085, 0.268), (0.34, -0.1, 0.296), (0.34, 0.1, 0.296), (0.46, -0.07, 0.285), (0.46, 0.07, 0.285)], shade(BLUE, 1.2))  # roof of the cab
    hull(b, [(0.34, -0.1, 0.075), (0.34, 0.1, 0.075), (0.505, -0.09, 0.07), (0.505, 0.09, 0.07), (0.5, -0.09, 0.052), (0.5, 0.09, 0.052), (0.34, -0.1, 0.052), (0.34, 0.1, 0.052)], SKIRT)  # the dark coupler cowl
    b.box((0.47, 0, 0.262), (0.014, 0.11, 0.016), lin("#ff9a2e"), bevel=0.002)  # destination display
    for y in (-0.068, 0.068):
        ell(b, (0.495, y, 0.1), (0.008, 0.016, 0.012), lin("#fff4cc"), seg=8, rings=5)  # headlights
    b.box((0.49, 0, 0.1), (0.006, 0.06, 0.008), ORANGE, bevel=0.001)  # the livery line across the nose
    for s in (-1, 1):  # side cab windows and the cab door
        b.box((0.4, s * 0.118, 0.205), (0.07, 0.004, 0.07), GLASS, bevel=0.002)
        b.box((0.4, s * 0.1195, 0.147), (0.1, 0.003, 0.011), ORANGE, bevel=0.001)
    return b.finish("metro_head", BUDGET["metro_head"], 0.25)


def cable_cabin() -> bpy.types.Object:
    """Aerial tramway cabin (0.82 long x 0.62 wide, 1.02 high with its carrier): charcoal fully glazed body with a chamfered
    floor, light grey roof, sliding door seams, and the carrier arm with a two-wheel sheave carriage on top (origin at the floor)."""
    b = Builder()
    charcoal = lin("#1d2126")
    glass = lin("#2a3946")
    frame = lin("#c9ccd1")
    steel = lin("#a9aeb6")
    dark = lin("#34383f")
    # chamfered underbody (floor narrower than the cabin), then the glazed body
    hull(b, [(-0.33, -0.24, 0.06), (0.33, -0.24, 0.06), (-0.33, 0.24, 0.06), (0.33, 0.24, 0.06), (-0.41, -0.31, 0.2), (0.41, -0.31, 0.2), (-0.41, 0.31, 0.2), (0.41, 0.31, 0.2)], charcoal)
    b.box((0, 0, 0.405), (0.82, 0.62, 0.41), glass, bevel=0.012)  # the glazed walls
    for x in (-0.405, -0.135, 0.135, 0.405):
        for y in (-0.31, 0.31):
            b.box((x, y, 0.405), (0.024, 0.024, 0.42), frame, bevel=0.003)  # corner and door posts
    for s in (-1, 1):
        b.box((0, s * 0.312, 0.2), (0.82, 0.008, 0.02), frame, bevel=0.002)  # the waist rail
        b.box((0, s * 0.312, 0.585), (0.82, 0.008, 0.02), frame, bevel=0.002)  # the belt below the roof
        b.box((0.0, s * 0.315, 0.4), (0.012, 0.006, 0.38), dark, bevel=0.001)  # sliding door seam
    hull(b, [(-0.43, -0.33, 0.6), (0.43, -0.33, 0.6), (-0.43, 0.33, 0.6), (0.43, 0.33, 0.6), (-0.38, -0.27, 0.665), (0.38, -0.27, 0.665), (-0.38, 0.27, 0.665), (0.38, 0.27, 0.665)], frame)  # the roof
    b.box((0, 0, 0.675), (0.5, 0.18, 0.02), shade(frame, 0.85), bevel=0.004)  # roof hatch
    # the carrier: a hanger arm rising from the roof to a sheave carriage that rides the rope
    b.box((0, 0, 0.8), (0.07, 0.09, 0.28), steel, bevel=0.008)
    b.box((0, 0, 0.96), (0.22, 0.12, 0.05), dark, bevel=0.006)  # the carriage frame
    for dx in (-0.075, 0.075):
        b.cylinder((dx, -0.07, 1.0), (dx, 0.07, 1.0), 0.05, 0.05, lin("#3d424a"), seg=14)  # sheave wheels
    b.box((0, 0, 0.99), (0.26, 0.035, 0.02), steel, bevel=0.004)  # the rope guard
    b.box((0.33, 0.312, 0.62), (0.1, 0.004, 0.04), lin("#f2f2ee"), bevel=0.001)  # the cabin number plate
    return b.finish("cable_cabin", BUDGET["cable_cabin"], 0.25)


MODELS = {"metro_head": metro_head, "metro_car": metro_car, "cable_cabin": cable_cabin}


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
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:12s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

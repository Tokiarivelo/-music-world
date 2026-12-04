"""Build the tour-line vehicles headlessly with Blender (bpy 5): the pods that run on the ring of a world without a town.

    ~/.venvs/bpy/bin/python scripts/blender/build_tour.py [--out apps/web/public/models] [--only tour_sub]

Four vehicles, two per domain (the template picks one, see `engine/tour.ts`): a sea world gets the yellow submarine or the
glass bathysphere pod, a sky / air / space world the airship with its gondola or the flying saucer. Modelled from the
well-known shapes of these machines (no reference photographs were read for them: the proportions are the classic ones, the
colours bright so they read from the explore view). Length along +X (the saucer is 1.0 across), floor at z = 0, one mesh with
raw vertex colours, length 1.0 so the app scales them by the pod length. `ATTACH` in `engine/tour.ts` is the height of the
guide ring through each model, and the eye of the passenger is given from it.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
import bmesh  # noqa: E402
from build_models import Builder, bpy  # noqa: E402
from build_ocean import ell, lin  # noqa: E402
from mathutils import Matrix  # noqa: E402

BUDGET = {"tour_sub": 1800, "tour_bathy": 1500, "tour_zeppelin": 1800, "tour_saucer": 1500}

YELLOW = lin("#f2c230")
YELLOW_LOW = lin("#d9a81c")
RED = lin("#d9422f")
CREAM = lin("#f6f1e3")
GLASS = lin("#24485a")
GLASS_LIGHT = lin("#3f7f99")
STEEL = lin("#aab2bd")
STEEL_DARK = lin("#5d6570")
DARK = lin("#23272e")
LAMP = lin("#fff1b8")


def hull(b: Builder, pts, color) -> None:
    """Convex hull of points painted in one colour (a wedge, a window, a chamfered box)."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
    b._paint(faces, color)


def flat_torus(b: Builder, c, major: float, minor: float, color, seg=24, ring=5) -> None:
    """A ring lying flat (in the XY plane) at `c`: `Builder.torus` only turns about Y or X."""
    verts = b.torus((0, 0, 0), major, minor, color, axis="Y", seg=seg, ring=ring)
    bmesh.ops.transform(b.bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(math.pi / 2, 4, "X"), verts=verts)


def tour_sub() -> bpy.types.Object:
    """Yellow submarine (1.0 long, 0.26 wide, 0.5 high with the periscope): a fat cigar hull with a cream waist stripe, a
    conning tower with a glazed band and a periscope, two rows of round portholes, a three-blade propeller between red stern
    fins, a dark keel and a warm bow lamp. The guide ring runs through the middle of the hull (z = 0.17)."""
    b = Builder()
    ell(b, (0, 0, 0.17), (0.5, 0.13, 0.13), YELLOW, seg=20, rings=10)  # the hull
    ell(b, (0, 0, 0.14), (0.47, 0.127, 0.085), YELLOW_LOW, seg=18, rings=6)  # the shaded belly
    ell(b, (0.0, 0, 0.17), (0.42, 0.1335, 0.02), CREAM, seg=20, rings=4)  # the waist stripe
    b.box((0, 0, 0.045), (0.7, 0.03, 0.02), DARK)  # the keel
    b.cylinder((0.1, 0, 0.26), (0.1, 0, 0.38), 0.062, 0.055, YELLOW, seg=14)  # the conning tower
    b.cylinder((0.1, 0, 0.32), (0.1, 0, 0.36), 0.0645, 0.0645, GLASS, seg=14)  # its glazed band
    ell(b, (0.1, 0, 0.385), (0.058, 0.058, 0.02), YELLOW_LOW, seg=12, rings=4)  # the cap
    b.cylinder((0.07, 0, 0.385), (0.07, 0, 0.5), 0.008, 0.008, STEEL_DARK, seg=6)  # the periscope
    b.box((0.07, 0.012, 0.5), (0.03, 0.03, 0.012), STEEL_DARK)  # its head
    for x in (-0.24, -0.12, 0.0, 0.12, 0.24, 0.34):
        for s in (-1, 1):
            ell(b, (x, s * 0.118, 0.195), (0.026, 0.014, 0.026), CREAM, seg=10, rings=5)  # the porthole rim
            ell(b, (x, s * 0.126, 0.195), (0.019, 0.01, 0.019), GLASS_LIGHT, seg=10, rings=5)  # the glass
    ell(b, (0.49, 0, 0.17), (0.02, 0.05, 0.04), LAMP, seg=10, rings=5)  # the bow lamp
    # stern: the fins and the propeller
    for dy in (-1, 1):
        hull(b, [(-0.46, dy * 0.12, 0.17), (-0.34, dy * 0.12, 0.17), (-0.5, dy * 0.27, 0.17), (-0.42, dy * 0.27, 0.17), (-0.46, dy * 0.12, 0.172), (-0.34, dy * 0.12, 0.172), (-0.5, dy * 0.27, 0.172), (-0.42, dy * 0.27, 0.172)], RED)
    hull(b, [(-0.46, 0, 0.26), (-0.34, 0, 0.26), (-0.5, 0, 0.4), (-0.42, 0, 0.4), (-0.46, 0.004, 0.26), (-0.34, 0.004, 0.26), (-0.5, 0.004, 0.4), (-0.42, 0.004, 0.4)], RED)  # the rudder
    b.cylinder((-0.5, 0, 0.17), (-0.54, 0, 0.17), 0.03, 0.022, STEEL_DARK, seg=10)  # the hub
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        tip = (-0.54, 0.1 * math.cos(a), 0.17 + 0.1 * math.sin(a))
        b.cylinder((-0.535, 0, 0.17), tip, 0.022, 0.012, STEEL, seg=6)  # a blade
    return b.finish("tour_sub", BUDGET["tour_sub"], 0.25)


def tour_bathy() -> bpy.types.Object:
    """Bathysphere pod (1.0 long, 0.72 wide, 0.72 high): an oblong glass sphere wrapped in two steel hoops, a steel nose cap with
    a search lamp, a hatch and a lifting eye on top, ballast skids underneath, a rear thruster. The guide ring runs through the
    middle of the sphere (z = 0.36) and the passenger sits in it."""
    b = Builder()
    ell(b, (0, 0, 0.36), (0.5, 0.36, 0.36), GLASS, seg=22, rings=12)  # the glass shell
    ell(b, (0.04, 0, 0.36), (0.46, 0.33, 0.33), GLASS_LIGHT, seg=18, rings=9)  # a lighter inner glow
    b.torus((0.18, 0, 0.36), 0.345, 0.02, STEEL, axis="X", seg=22, ring=5)  # front hoop
    b.torus((-0.2, 0, 0.36), 0.345, 0.02, STEEL, axis="X", seg=22, ring=5)  # rear hoop
    ell(b, (0.48, 0, 0.2), (0.06, 0.1, 0.07), STEEL, seg=14, rings=7)  # the nose cap, low so the passenger looks over it
    ell(b, (0.54, 0, 0.2), (0.03, 0.06, 0.045), LAMP, seg=12, rings=6)  # the search lamp
    b.cylinder((0, 0, 0.7), (0, 0, 0.76), 0.1, 0.085, STEEL, seg=14)  # the hatch
    b.torus((0, 0, 0.8), 0.04, 0.012, STEEL_DARK, axis="X", seg=10, ring=4)  # the lifting eye
    for s in (-1, 1):
        b.cylinder((0.3, s * 0.2, 0.08), (0.2, s * 0.2, 0.2), 0.02, 0.02, STEEL_DARK, seg=6)  # skid struts
        b.cylinder((-0.3, s * 0.2, 0.08), (-0.2, s * 0.2, 0.2), 0.02, 0.02, STEEL_DARK, seg=6)
        b.box((0, s * 0.2, 0.06), (0.7, 0.04, 0.035), DARK)  # a skid
    b.box((0, 0, 0.1), (0.5, 0.2, 0.06), STEEL_DARK)  # the ballast tank
    b.cylinder((-0.5, 0, 0.36), (-0.6, 0, 0.36), 0.07, 0.07, STEEL_DARK, seg=12)  # the thruster
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        b.box((-0.6, 0.05 * math.cos(a), 0.36 + 0.05 * math.sin(a)), (0.012, 0.09, 0.02), STEEL, rot_z=0.0)
    return b.finish("tour_bathy", BUDGET["tour_bathy"], 0.25)


def tour_zeppelin() -> bpy.types.Object:
    """Airship (1.0 long, 0.34 wide, 0.62 high): a silver envelope with a red band, four tail fins, and under it a wooden
    gondola with a glazed bow, two engine pods with propellers and the struts. The guide ring runs through the gondola
    (z = 0.17) and the passenger sits at its front window."""
    b = Builder()
    ell(b, (0, 0, 0.45), (0.5, 0.17, 0.17), lin("#dfe4ec"), seg=22, rings=10)  # the envelope
    ell(b, (0.15, 0, 0.45), (0.1, 0.1735, 0.1735), RED, seg=10, rings=8)  # the red band
    ell(b, (-0.3, 0, 0.45), (0.06, 0.1725, 0.1725), RED, seg=10, rings=8)  # a second band
    for ang in (0, 90, 180, 270):
        a = math.radians(ang)
        c, s = math.cos(a), math.sin(a)
        r0, r1 = 0.1, 0.24
        hull(b, [(-0.5, c * r0, 0.45 + s * r0), (-0.3, c * r0, 0.45 + s * r0), (-0.5 - 0.03, c * r1, 0.45 + s * r1), (-0.42, c * r1, 0.45 + s * r1), (-0.5, c * r0 + 0.004, 0.45 + s * r0 + 0.004), (-0.3, c * r0 + 0.004, 0.45 + s * r0 + 0.004), (-0.53, c * r1 + 0.004, 0.45 + s * r1 + 0.004), (-0.42, c * r1 + 0.004, 0.45 + s * r1 + 0.004)], RED)  # a tail fin
    hull(b, [(-0.17, -0.07, 0.1), (0.2, -0.07, 0.1), (-0.17, 0.07, 0.1), (0.2, 0.07, 0.1), (-0.19, -0.065, 0.25), (0.15, -0.065, 0.25), (-0.19, 0.065, 0.25), (0.15, 0.065, 0.25), (0.26, -0.04, 0.17), (0.26, 0.04, 0.17)], lin("#9a6a45"))  # the gondola
    hull(b, [(0.15, -0.066, 0.15), (0.27, -0.045, 0.16), (0.15, 0.066, 0.15), (0.27, 0.045, 0.16), (0.15, -0.066, 0.24), (0.25, -0.04, 0.22), (0.15, 0.066, 0.24), (0.25, 0.04, 0.22)], GLASS)  # the glazed bow
    for x in (-0.1, -0.02, 0.06):
        for s in (-1, 1):
            b.box((x, s * 0.0685, 0.18), (0.05, 0.004, 0.05), GLASS_LIGHT)  # a side window
    b.box((0.0, 0, 0.255), (0.38, 0.1, 0.012), lin("#6c4a30"))  # the gondola roof
    for x in (-0.12, 0.1):
        b.cylinder((x, 0, 0.255), (x, 0, 0.3), 0.012, 0.012, STEEL_DARK, seg=6)  # struts up to the envelope
    for s in (-1, 1):
        b.cylinder((-0.02, s * 0.075, 0.2), (-0.1, s * 0.2, 0.3), 0.01, 0.01, STEEL_DARK, seg=6)  # the engine struts
        ell(b, (-0.12, s * 0.21, 0.3), (0.05, 0.03, 0.03), STEEL, seg=10, rings=5)  # an engine pod
        b.cylinder((-0.17, s * 0.21, 0.3), (-0.18, s * 0.21, 0.3), 0.045, 0.045, STEEL_DARK, seg=12)  # the propeller disc
    return b.finish("tour_zeppelin", BUDGET["tour_zeppelin"], 0.25)


def tour_saucer() -> bpy.types.Object:
    """Flying saucer (1.0 across, 0.3 high): a brushed hull with a glowing cyan rim, a glass dome with a pilot seat, a ring of
    lights under the belly and three landing pads. The guide ring runs through the rim (z = 0.14) and the passenger sits in
    the dome."""
    b = Builder()
    ell(b, (0, 0, 0.14), (0.5, 0.5, 0.07), lin("#b6bfcc"), seg=28, rings=8)  # the disc
    ell(b, (0, 0, 0.12), (0.36, 0.36, 0.1), lin("#8b95a4"), seg=24, rings=8)  # the belly
    flat_torus(b, (0, 0, 0.14), 0.485, 0.022, lin("#7fe7ff"), seg=32, ring=5)  # the glowing rim
    flat_torus(b, (0, 0, 0.19), 0.26, 0.014, STEEL_DARK, seg=26, ring=4)  # the dome collar
    ell(b, (0, 0, 0.2), (0.24, 0.24, 0.15), lin("#3a6f9c"), seg=22, rings=9)  # the glass dome
    ell(b, (0, 0, 0.2), (0.21, 0.21, 0.13), lin("#6fb4dc"), seg=18, rings=8)  # a lighter inner glow
    b.box((-0.06, 0, 0.2), (0.07, 0.07, 0.04), DARK)  # the pilot seat
    for k in range(12):
        a = k * 2 * math.pi / 12
        ell(b, (0.4 * math.cos(a), 0.4 * math.sin(a), 0.085), (0.028, 0.028, 0.02), LAMP, seg=8, rings=4)  # belly lights
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.5
        b.cylinder((0.25 * math.cos(a), 0.25 * math.sin(a), 0.07), (0.3 * math.cos(a), 0.3 * math.sin(a), 0.0), 0.014, 0.014, STEEL_DARK, seg=6)  # a leg
        ell(b, (0.3 * math.cos(a), 0.3 * math.sin(a), 0.008), (0.04, 0.04, 0.01), STEEL_DARK, seg=8, rings=3)  # a pad
    return b.finish("tour_saucer", BUDGET["tour_saucer"], 0.25)


MODELS = {"tour_sub": tour_sub, "tour_bathy": tour_bathy, "tour_zeppelin": tour_zeppelin, "tour_saucer": tour_saucer}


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
        print(f"{name:14s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

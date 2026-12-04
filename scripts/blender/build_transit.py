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

BUDGET = {"metro_head": 3900, "metro_car": 3300, "cable_cabin": 2300}

STEEL = lin("#bcc1c7")  # brushed stainless body
STEEL_LOW = lin("#a3a9b0")
FLUTE = lin("#8f969e")  # the horizontal fluting of the panels
ROOF = lin("#8a9098")
DOOR = lin("#9ba1a8")
GLASS = lin("#1e2630")
SKIRT = lin("#2a2d33")
RUBBER = lin("#25272c")
FACE = lin("#15171b")


def hull(b: Builder, pts, color, open_back: bool = False) -> None:
    """Convex hull of points painted in one colour (a wedge, a nose, a chamfered box). `open_back` drops the faces that look
    back along -X: the cab face has no back wall, so a passenger at the front sees through the nose, not a black panel."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
    b._paint(faces, color)
    if open_back:
        back = [f for f in faces if f.normal.x < -0.7]
        bmesh.ops.delete(b.bm, geom=back, context="FACES_ONLY")


def quad(b: Builder, pts, color) -> None:
    """A flat quad (2 triangles): a window, a door leaf, a decal, drawn on a flank."""
    b._paint([b.bm.faces.new([b.bm.verts.new(p) for p in pts])], color)


def flank(b: Builder, x0: float, x1: float, z0: float, z1: float, side: int, y: float, color) -> None:
    """A rectangle on the flank y = side * y between x0..x1 and z0..z1."""
    pts = [(x0, side * y, z0), (x1, side * y, z0), (x1, side * y, z1), (x0, side * y, z1)]
    quad(b, pts[::side], color)


def bogie(b: Builder, x: float) -> None:
    """A motor bogie: frame, two axles seen as wheels, and the dark traction box between them."""
    b.box((x, 0, 0.05), (0.2, 0.17, 0.026), SKIRT)
    b.box((x, 0, 0.075), (0.07, 0.1, 0.04), lin("#3b3f46"))
    for dx in (-0.055, 0.055):
        for y in (-0.082, 0.082):
            b.cylinder((x + dx, y - 0.011, 0.032), (x + dx, y + 0.011, 0.032), 0.03, 0.03, lin("#6d7078"), seg=9)


def carbody(b: Builder, x0: float, x1: float, cab: bool = False) -> None:
    """Brushed stainless shell of an R160-type car (NYC subway photo): rounded roof section, horizontal fluting, dark
    skirt, four pairs of sliding doors with small windows, two windows between each pair, roof air conditioning, gangways."""
    cx, L = (x0 + x1) / 2, x1 - x0
    b.box((cx, 0, 0.082), (L, 0.2, 0.05), SKIRT)  # skirt and underframe
    b.box((cx, 0, 0.098), (L * 0.55, 0.23, 0.02), SKIRT)  # the dark sill line
    prof = [(-0.12, 0.108), (0.12, 0.108), (0.122, 0.22), (0.108, 0.265), (0.06, 0.285), (-0.06, 0.285), (-0.108, 0.265), (-0.122, 0.22)]
    hull(b, [(x, y, z) for x in (x0, x1) for y, z in prof], STEEL)
    hull(b, [(x, y, z) for x in (x0 + 0.004, x1 - 0.004) for y, z in ((-0.1, 0.28), (0.1, 0.28), (0.06, 0.29), (-0.06, 0.29))], ROOF)  # the roof panel
    for s in (-1, 1):
        for z in (0.125, 0.14, 0.155, 0.25):
            flank(b, x0 + 0.005, x1 - 0.005, z, z + 0.004, s, 0.1226, FLUTE)  # fluting
        flank(b, x0 + 0.005, x1 - 0.005, 0.108, 0.125, s, 0.1226, STEEL_LOW)  # darker lower strip
        n = 4
        for k in range(n):
            u = x0 + L * (k + 0.5) / n
            flank(b, u - 0.056, u + 0.056, 0.13, 0.245, s, 0.1232, DOOR)  # the door pair
            flank(b, u - 0.048, u - 0.008, 0.17, 0.235, s, 0.1238, GLASS)
            flank(b, u + 0.008, u + 0.048, 0.17, 0.235, s, 0.1238, GLASS)
            flank(b, u - 0.002, u + 0.002, 0.13, 0.245, s, 0.1240, FLUTE)  # the seam
            if k < n - 1:
                v = u + L / n / 2
                for dx in (-0.045, 0.045):
                    flank(b, v + dx - 0.032, v + dx + 0.032, 0.17, 0.235, s, 0.1228, GLASS)  # a window pair between doors
    for dx in (-0.25 * L, 0.25 * L):
        if x0 < cx + dx < x1:
            b.box((cx + dx, 0, 0.3), (0.2, 0.12, 0.022), ROOF)  # air-conditioning unit
            b.box((cx + dx, 0, 0.312), (0.16, 0.09, 0.006), lin("#6f757c"))
    b.box((cx, 0, 0.056), (0.18, 0.2, 0.04), lin("#4a4e56"))  # underfloor equipment box
    for x in (x0,) if cab else (x0, x1):
        b.box((x, 0, 0.19), (0.016, 0.19, 0.15), RUBBER)  # the gangway between cars (none at the cab end: it would wall the driver's view)


WALL = lin("#e4e0d4")  # cream interior panels
CEIL = lin("#efece4")
FLOOR = lin("#2c3541")  # dark blue-grey rubber floor
SEAT = lin("#aeb3b9")  # stainless bench (the photo: brushed steel, no cushion)
SEAT_BACK = lin("#c9cdd1")
POLE = lin("#c4c8cc")
LIGHT = lin("#fffbe8")


def metro_interior(b: Builder, x0: float, x1: float) -> None:
    """Inside of an R160-type car (photos docs/reference/vehicles/interior_metro): the shell is see-through from inside, so
    the inner walls are thin cream panels with gaps for the windows and the doors, a dark floor, a cream ceiling with two
    light strips, steel benches along the walls between the doors with a back rail, vertical poles at the doors and a
    grab rail along the ceiling."""
    L, cx, n = x1 - x0, (x0 + x1) / 2, 4
    pitch = 1.0 / n  # the doors keep the spacing of the full 1.0 car, even on a shorter cab car
    b.box((cx, 0, 0.113), (L - 0.012, 0.236, 0.008), FLOOR)
    b.box((cx, 0, 0.275), (L - 0.012, 0.19, 0.006), CEIL)
    for y in (-0.05, 0.05):
        b.box((cx, y, 0.2715), (L - 0.05, 0.028, 0.003), LIGHT)  # light strips
    for y in (-0.078, 0.078):
        b.cylinder((x0 + 0.03, y, 0.255), (x1 - 0.03, y, 0.255), 0.0032, 0.0032, POLE, seg=6)  # ceiling grab rail
    doors = [-0.5 + pitch * (k + 0.5) for k in range(n)]
    doors = [u for u in doors if x0 + 0.06 < u < x1 - 0.06]
    edges = [x0 + 0.004] + [e for u in doors for e in (u - 0.056, u + 0.056)] + [x1 - 0.004]
    segs = [(edges[i], edges[i + 1]) for i in range(0, len(edges), 2)]
    for s in (-1, 1):
        b.box((cx, s * 0.1185, 0.2485), (L - 0.012, 0.004, 0.027), WALL)  # the band above the windows runs over the doors
        for a, c in segs:
            if c - a < 0.02:
                continue
            m = (a + c) / 2
            b.box((m, s * 0.1185, 0.141), (c - a, 0.004, 0.058), WALL)  # under the windows
            b.box((m, s * 0.095, 0.138), (c - a - 0.008, 0.044, 0.012), SEAT)  # the bench
            b.box((m, s * 0.1125, 0.152), (c - a - 0.008, 0.006, 0.026), SEAT_BACK)  # its back
            b.box((m, s * 0.099, 0.123), (c - a - 0.02, 0.03, 0.014), lin("#6d7278"))  # its base
            if c - a > 0.1:  # a window pair, the piers between
                glass = [(m - 0.062, m - 0.016), (m + 0.016, m + 0.062)]
                piers = [(a, glass[0][0]), (glass[0][1], glass[1][0]), (glass[1][1], c)]
            else:
                piers = [(a, c)]
            for pa, pc in piers:
                if pc - pa > 0.004:
                    b.box(((pa + pc) / 2, s * 0.1185, 0.2025), (pc - pa, 0.004, 0.065), WALL)
        for u in doors:
            b.box((u, s * 0.1185, 0.24), (0.115, 0.004, 0.02), CEIL)  # the door header
            for e in (-0.056, 0.056):
                b.box((u + e, s * 0.119, 0.19), (0.006, 0.006, 0.12), lin("#b9b6aa"))  # door jamb
            b.cylinder((u + s * 0.04, s * 0.06, 0.113), (u + s * 0.04, s * 0.06, 0.27), 0.0035, 0.0035, POLE, seg=6)  # pole by the door


def metro_cab_interior(b: Builder, x: float) -> None:
    """The driver's cab behind the face (photos interior_metro_cab): a partition wall across the car at `x` with a door gap, a
    glazed upper part drawn only by its frame, a driver's seat facing forward and a steel post."""
    b.box((x, -0.075, 0.19), (0.008, 0.09, 0.15), WALL)
    b.box((x, 0.085, 0.19), (0.008, 0.07, 0.15), WALL)
    b.box((x, 0, 0.262), (0.008, 0.236, 0.02), WALL)  # the header over the door gap
    b.box((x, 0.0, 0.113), (0.01, 0.06, 0.006), lin("#8a8f95"))  # threshold
    b.box((x + 0.035, 0.045, 0.14), (0.04, 0.045, 0.018), lin("#2f343b"))  # driver seat cushion
    b.box((x + 0.016, 0.045, 0.175), (0.008, 0.045, 0.06), lin("#2f343b"))  # seat back
    b.cylinder((x + 0.035, 0.045, 0.113), (x + 0.035, 0.045, 0.132), 0.006, 0.006, lin("#6d7278"), seg=6)


def metro_car() -> bpy.types.Object:
    """Middle car (1.0 x 0.24 x 0.33): the shell with doors and windows on two bogies."""
    b = Builder()
    carbody(b, -0.5, 0.5)
    metro_interior(b, -0.5, 0.5)
    bogie(b, -0.33)
    bogie(b, 0.33)
    return b.finish("metro_car", BUDGET["metro_car"], 0.25)


def metro_head() -> bpy.types.Object:
    """Cab car (R160 face, photo of an F train): the shell to x = 0.44, then a nearly upright black cab face, rounded at the
    corners and leaning back a little, with the windscreen, the emergency door in the middle (steel, with a window),
    two white headlights and two red marker lamps low on the face, a red route bullet above, and a dark bumper."""
    b = Builder()
    carbody(b, -0.5, 0.44, cab=True)
    metro_interior(b, -0.5, 0.35)
    metro_cab_interior(b, 0.36)
    bogie(b, -0.33)
    bogie(b, 0.3)
    prof_a = [(-0.12, 0.108), (0.12, 0.108), (0.122, 0.22), (0.108, 0.265), (0.06, 0.285), (-0.06, 0.285), (-0.108, 0.265), (-0.122, 0.22)]
    hull(b, [(0.44, y, z) for y, z in prof_a] + [(0.5, y * 0.9, 0.11 + (z - 0.11) * 0.95) for y, z in prof_a], FACE, open_back=True)  # the cab face, open at the back
    hull(b, [(0.44, -0.121, 0.11), (0.44, 0.121, 0.11), (0.5, -0.108, 0.1), (0.5, 0.108, 0.1), (0.44, -0.121, 0.075), (0.44, 0.121, 0.075), (0.5, -0.108, 0.075), (0.5, 0.108, 0.075)], SKIRT, open_back=True)  # bumper
    hull(b, [(0.499, -0.098, 0.168), (0.499, -0.034, 0.168), (0.499, -0.098, 0.255), (0.499, -0.034, 0.255), (0.492, -0.1, 0.17), (0.492, -0.036, 0.17), (0.492, -0.1, 0.25), (0.492, -0.036, 0.25)], lin("#27303b"), open_back=True)  # windscreen left
    hull(b, [(0.499, 0.098, 0.168), (0.499, 0.034, 0.168), (0.499, 0.098, 0.255), (0.499, 0.034, 0.255), (0.492, 0.1, 0.17), (0.492, 0.036, 0.17), (0.492, 0.1, 0.25), (0.492, 0.036, 0.25)], lin("#27303b"), open_back=True)  # windscreen right
    hull(b, [(0.503, -0.03, 0.15), (0.503, 0.03, 0.15), (0.503, -0.03, 0.262), (0.503, 0.03, 0.262), (0.494, -0.03, 0.15), (0.494, 0.03, 0.15), (0.494, -0.03, 0.262), (0.494, 0.03, 0.262)], lin("#a9afb6"), open_back=True)  # the emergency door
    hull(b, [(0.505, -0.016, 0.19), (0.505, 0.016, 0.19), (0.505, -0.016, 0.24), (0.505, 0.016, 0.24), (0.498, -0.016, 0.19), (0.498, 0.016, 0.19), (0.498, -0.016, 0.24), (0.498, 0.016, 0.24)], lin("#2a3340"), open_back=True)  # its window
    for y in (-0.07, 0.07):
        ell(b, (0.498, y, 0.125), (0.007, 0.014, 0.014), lin("#fff6d6"), seg=8, rings=4)  # headlights
        ell(b, (0.496, y * 1.5, 0.125), (0.005, 0.009, 0.009), lin("#d23a32"), seg=6, rings=3)  # marker lamps
    quad(b, [(0.4985, -0.016, 0.268), (0.4985, 0.016, 0.268), (0.4985, 0.016, 0.28), (0.4985, -0.016, 0.28)], lin("#d23a32"))  # route bullet
    for s in (-1, 1):  # the cab side window and the cab door
        flank(b, 0.355, 0.415, 0.17, 0.235, s, 0.1238, GLASS)
    # The driver's place, seen by the passenger who sits at the front (the shell is see-through from inside, so these parts
    # are what makes it a cab): a sloped dashboard with a console, the two windscreen pillars, the header and a thin centre post.
    desk = lin("#2b2f36")
    hull(b, [(0.41, -0.108, 0.12), (0.41, 0.108, 0.12), (0.46, -0.108, 0.13), (0.46, 0.108, 0.13), (0.41, -0.108, 0.155), (0.41, 0.108, 0.155), (0.46, -0.108, 0.175), (0.46, 0.108, 0.175)], desk)  # the dashboard
    for s in (-1, 1):
        hull(b, [(0.44, s * 0.1, 0.18), (0.44, s * 0.118, 0.18), (0.5, s * 0.1, 0.18), (0.5, s * 0.108, 0.18), (0.44, s * 0.1, 0.27), (0.44, s * 0.118, 0.26), (0.495, s * 0.1, 0.265), (0.495, s * 0.108, 0.255)], desk)  # a windscreen pillar
    b.box((0.47, 0, 0.268), (0.06, 0.2, 0.014), desk)  # the header
    b.box((0.492, 0, 0.22), (0.01, 0.012, 0.09), desk)  # the centre post
    return b.finish("metro_head", BUDGET["metro_head"], 0.25)


def cable_cabin() -> bpy.types.Object:
    """Aerial tramway gondola (photos: Nizhny Novgorod and Medellin cabins; 0.82 long x 0.62 wide, 1.02 high with its carrier,
    origin at the floor): a white shell for the lower quarter, a tall tinted glazed band with white mullions and a central
    sliding door, a domed white roof with a hatch, a dark floor pan, and a grey hanger arm rising to a sheave carriage
    with two wheels."""
    b = Builder()
    white, glass, steel, dark = lin("#e9ebee"), lin("#2d3a47"), lin("#9aa0a8"), lin("#2c3036")
    hull(b, [(-0.30, -0.22, 0.05), (0.30, -0.22, 0.05), (-0.30, 0.22, 0.05), (0.30, 0.22, 0.05), (-0.41, -0.31, 0.24), (0.41, -0.31, 0.24), (-0.41, 0.31, 0.24), (0.41, 0.31, 0.24)], dark)  # floor pan
    hull(b, [(-0.41, -0.31, 0.20), (0.41, -0.31, 0.20), (-0.41, 0.31, 0.20), (0.41, 0.31, 0.20), (-0.415, -0.315, 0.30), (0.415, -0.315, 0.30), (-0.415, 0.315, 0.30), (0.415, 0.315, 0.30)], white)  # white lower band
    hull(b, [(-0.415, -0.315, 0.29), (0.415, -0.315, 0.29), (-0.415, 0.315, 0.29), (0.415, 0.315, 0.29), (-0.395, -0.295, 0.58), (0.395, -0.295, 0.58), (-0.395, 0.295, 0.58), (0.395, 0.295, 0.58)], glass)  # glazed band, leaning in
    for x in (-0.40, -0.2, 0.2, 0.40):
        for s in (-1, 1):
            hull(b, [(x - 0.012, s * 0.2985, 0.29), (x + 0.012, s * 0.2985, 0.29), (x - 0.01, s * 0.2985, 0.585), (x + 0.01, s * 0.2985, 0.585), (x - 0.012, s * 0.325, 0.30), (x + 0.012, s * 0.325, 0.30), (x - 0.01, s * 0.305, 0.585), (x + 0.01, s * 0.305, 0.585)], white)  # mullions
    for y in (-0.295, 0.295):
        for x in (-0.405, 0.405):
            hull(b, [(x - 0.012, y * 1.0, 0.29), (x + 0.012, y, 0.29), (x - 0.01, y, 0.585), (x + 0.01, y, 0.585), (x - 0.012, y * 1.07, 0.30), (x + 0.012, y * 1.07, 0.30), (x - 0.01, y * 1.03, 0.585), (x + 0.01, y * 1.03, 0.585)], white)  # corner posts
    for s in (-1, 1):
        flank(b, -0.005, 0.005, 0.30, 0.575, s, 0.3055, dark)  # the door seam
        flank(b, -0.19, 0.19, 0.57, 0.585, s, 0.3055, white)  # belt under the roof
    hull(b, [(-0.42, -0.32, 0.575), (0.42, -0.32, 0.575), (-0.42, 0.32, 0.575), (0.42, 0.32, 0.575), (-0.39, -0.29, 0.64), (0.39, -0.29, 0.64), (-0.39, 0.29, 0.64), (0.39, 0.29, 0.64), (-0.24, -0.16, 0.695), (0.24, -0.16, 0.695), (-0.24, 0.16, 0.695), (0.24, 0.16, 0.695)], white)  # domed roof
    # Inside (photos interior_cable_cabin): a grey floor, a bench across each end with a back, a central pole from floor to
    # roof, a handrail along the glass and a light ceiling. The shell is see-through from inside, so these are what shows.
    b.box((0, 0, 0.268), (0.78, 0.58, 0.014), lin("#4d535b"))
    b.box((0, 0, 0.585), (0.78, 0.58, 0.008), lin("#e3e5e8"))
    for sx in (-1, 1):
        b.box((sx * 0.335, 0, 0.318), (0.08, 0.5, 0.03), lin("#3b5876"))  # bench seat
        b.box((sx * 0.335, 0, 0.292), (0.07, 0.46, 0.03), lin("#8b9096"))  # its base
        b.box((sx * 0.375, 0, 0.385), (0.016, 0.5, 0.11), lin("#3b5876"))  # its back
    b.cylinder((0, 0, 0.27), (0, 0, 0.585), 0.011, 0.011, lin("#c4c8cc"), seg=8)  # the pole
    for sy in (-1, 1):
        b.cylinder((-0.3, sy * 0.28, 0.45), (0.3, sy * 0.28, 0.45), 0.007, 0.007, lin("#c4c8cc"), seg=6)  # the handrail along the glass
    b.box((0, 0, 0.7), (0.4, 0.14, 0.014), lin("#cfd2d6"))  # roof hatch
    b.cylinder((0, 0, 0.69), (0, 0, 0.93), 0.034, 0.028, steel, seg=8)  # the hanger arm
    b.box((0, 0, 0.74), (0.12, 0.05, 0.03), steel)  # its foot on the roof
    b.box((0, 0, 0.955), (0.22, 0.12, 0.05), dark)  # the carriage frame
    for dx in (-0.075, 0.075):
        b.cylinder((dx, -0.07, 1.0), (dx, 0.07, 1.0), 0.05, 0.05, lin("#3d424a"), seg=14)  # sheave wheels
        b.cylinder((dx, -0.072, 1.0), (dx, 0.072, 1.0), 0.02, 0.02, steel, seg=8)  # hubs
    b.box((0, 0, 0.99), (0.26, 0.035, 0.02), steel)  # the rope guard
    flank(b, 0.30, 0.38, 0.215, 0.255, 1, 0.3135, lin("#2f6f95"))  # the cabin colour plate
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

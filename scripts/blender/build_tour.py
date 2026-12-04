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

BUDGET = {"tour_sub": 4200, "tour_bathy": 4000, "tour_zeppelin": 3000, "tour_saucer": 4000}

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
WHITE = lin("#eef0f2")
BATH_YELLOW = lin("#f0b81c")
BATH_YELLOW_LOW = lin("#d49a12")
BRASS = lin("#c9a14a")
AIR_WHITE = lin("#eceff3")
AIR_GREY = lin("#b9c0c9")
AIR_BLUE = lin("#1f3550")
SUB_BLUE = lin("#2f6fb0")  # the painted frames between the portholes
WOOD = lin("#8a5a35")
PANEL = lin("#4a515b")
SEAT_DARK = lin("#2b2f37")
SEAT_BLUE = lin("#3b5876")
GAUGE = lin("#e9e3cf")
BUTTON_CYAN = lin("#7fe7ff")
BUTTON_AMBER = lin("#ffb43a")


def hull(b: Builder, pts, color, open_back: bool = False) -> None:
    """Convex hull of points painted in one colour (a wedge, a window, a chamfered box). `open_back` drops the faces that look
    back along -X, so a passenger sitting behind it (the bow window of the gondola) sees through it instead of a dark wall."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    faces = [g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)]
    b._paint(faces, color)
    if open_back:
        bmesh.ops.delete(b.bm, geom=[f for f in faces if f.normal.x < -0.7], context="FACES_ONLY")


def flat_torus(b: Builder, c, major: float, minor: float, color, seg=24, ring=5) -> None:
    """A ring lying flat (in the XY plane) at `c`: `Builder.torus` only turns about Y or X."""
    verts = b.torus((0, 0, 0), major, minor, color, axis="Y", seg=seg, ring=ring)
    bmesh.ops.transform(b.bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(math.pi / 2, 4, "X"), verts=verts)


def tour_sub() -> bpy.types.Object:
    """Yellow submarine of the song (1.0 long, 0.26 wide, 0.5 high with the periscopes), after the photo of the Beatles Story
    model: a fat yellow cigar hull with a blunt rounded bow, a red line along the waterline and a cream waist stripe, a
    conning tower with a glazed band and three periscopes of different heights, two rows of round portholes, bow dive planes,
    a three-blade propeller between red stern fins and a warm bow lamp. The guide ring runs through the middle of the hull
    (z = 0.17)."""
    b = Builder()
    ell(b, (0, 0, 0.17), (0.5, 0.13, 0.13), YELLOW, seg=20, rings=10)  # the hull
    ell(b, (0, 0, 0.14), (0.47, 0.127, 0.085), YELLOW_LOW, seg=18, rings=6)  # the shaded belly
    ell(b, (0.0, 0, 0.17), (0.42, 0.1335, 0.02), CREAM, seg=20, rings=4)  # the waist stripe
    ell(b, (0.0, 0, 0.115), (0.45, 0.1345, 0.011), RED, seg=20, rings=4)  # the red waterline
    b.box((0, 0, 0.045), (0.7, 0.03, 0.02), DARK)  # the keel
    b.cylinder((0.1, 0, 0.26), (0.1, 0, 0.38), 0.062, 0.055, YELLOW, seg=14)  # the conning tower
    b.cylinder((0.1, 0, 0.32), (0.1, 0, 0.36), 0.0645, 0.0645, GLASS, seg=14)  # its glazed band
    b.cylinder((0.1, 0, 0.372), (0.1, 0, 0.385), 0.0625, 0.0625, RED, seg=14)  # the red rim of the tower
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        b.box((0.1 + 0.059 * math.cos(a), 0.059 * math.sin(a), 0.34), (0.008, 0.008, 0.05), STEEL_DARK)  # a post of the glazed band
    ell(b, (0.1, 0, 0.385), (0.058, 0.058, 0.02), YELLOW_LOW, seg=12, rings=4)  # the cap
    for x, y, h in ((0.07, 0.0, 0.5), (0.13, 0.025, 0.46), (0.13, -0.025, 0.43)):
        b.cylinder((x, y, 0.385), (x, y, h), 0.008, 0.008, STEEL_DARK, seg=6)  # a periscope
        b.box((x, y + 0.012, h), (0.03, 0.03, 0.012), STEEL_DARK)  # its head
    for x in (-0.24, -0.12, 0.0, 0.12, 0.24, 0.34):
        for s in (-1, 1):
            ell(b, (x, s * 0.118, 0.195), (0.026, 0.014, 0.026), CREAM, seg=10, rings=5)  # the porthole rim
            ell(b, (x, s * 0.126, 0.195), (0.019, 0.01, 0.019), GLASS_LIGHT, seg=10, rings=5)  # the glass
    ell(b, (0.49, 0, 0.17), (0.02, 0.05, 0.04), LAMP, seg=10, rings=5)  # the bow lamp
    for dy in (-1, 1):
        hull(b, [(0.36, dy * 0.12, 0.17), (0.4, dy * 0.12, 0.17), (0.38, dy * 0.2, 0.17), (0.34, dy * 0.2, 0.17), (0.36, dy * 0.12, 0.173), (0.4, dy * 0.12, 0.173), (0.38, dy * 0.2, 0.173), (0.34, dy * 0.2, 0.173)], RED)  # a bow dive plane
    # stern: the fins and the propeller
    for dy in (-1, 1):
        hull(b, [(-0.46, dy * 0.12, 0.17), (-0.34, dy * 0.12, 0.17), (-0.5, dy * 0.27, 0.17), (-0.42, dy * 0.27, 0.17), (-0.46, dy * 0.12, 0.172), (-0.34, dy * 0.12, 0.172), (-0.5, dy * 0.27, 0.172), (-0.42, dy * 0.27, 0.172)], RED)
    hull(b, [(-0.46, 0, 0.26), (-0.34, 0, 0.26), (-0.5, 0, 0.4), (-0.42, 0, 0.4), (-0.46, 0.004, 0.26), (-0.34, 0.004, 0.26), (-0.5, 0.004, 0.4), (-0.42, 0.004, 0.4)], RED)  # the rudder
    b.cylinder((-0.5, 0, 0.17), (-0.54, 0, 0.17), 0.03, 0.022, STEEL_DARK, seg=10)  # the hub
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        tip = (-0.54, 0.1 * math.cos(a), 0.17 + 0.1 * math.sin(a))
        b.cylinder((-0.535, 0, 0.17), tip, 0.022, 0.012, STEEL, seg=6)  # a blade
    # Inside (the eye is now in the hull, not the tower; the hull is see-through from inside): a floor, blue frames between the
    # portholes, a bench along each side with its back to the middle, overhead lockers, ceiling lights, a ring round the bow
    # window and a small console under it.
    b.box((0, 0, 0.12), (0.84, 0.2, 0.008), WOOD)
    for x in (-0.18, -0.06, 0.06, 0.18, 0.29):
        for sgn in (-1, 1):
            b.box((x, sgn * 0.112, 0.2), (0.014, 0.01, 0.2), SUB_BLUE)  # a frame between two portholes
    for sgn in (-1, 1):
        b.box((0.05, sgn * 0.116, 0.285), (0.7, 0.01, 0.014), SUB_BLUE)  # the frame above the portholes
        b.box((0.05, sgn * 0.116, 0.115), (0.7, 0.01, 0.014), SUB_BLUE)  # and below
        b.box((0.0, sgn * 0.085, 0.14), (0.62, 0.045, 0.014), SEAT_BLUE)  # a bench facing the portholes
        b.box((0.0, sgn * 0.06, 0.13), (0.6, 0.012, 0.02), STEEL_DARK)  # its base
        b.box((0.0, sgn * 0.058, 0.172), (0.62, 0.008, 0.06), SEAT_BLUE)  # its back, to the middle
        b.box((0.0, sgn * 0.075, 0.26), (0.56, 0.04, 0.03), CREAM)  # an overhead locker
    for x in (-0.2, -0.1, 0.0, 0.1, 0.2, 0.3):
        b.box((x, 0, 0.285), (0.04, 0.025, 0.006), LAMP)  # ceiling lights
    for k in range(14):
        a = k * 2 * math.pi / 14
        b.box((0.44, 0.075 * math.cos(a), 0.17 + 0.075 * math.sin(a)), (0.012, 0.014, 0.014), SUB_BLUE)  # the ring of the bow window
    b.box((0.38, 0, 0.14), (0.07, 0.14, 0.05), PANEL)  # the console under the bow window
    for y in (-0.04, 0.0, 0.04):
        b.cylinder((0.346, y, 0.158), (0.352, y, 0.158), 0.013, 0.013, GAUGE, seg=10)  # a gauge
    return b.finish("tour_sub", BUDGET["tour_sub"], 0.25)


def tour_bathy() -> bpy.types.Object:
    """Bathysphere (1.0 across, 0.9 high), after the photo of the Rheem bathysphere: a round steel ball, yellow below the
    waist and white above, a band with three round brass-ringed ports, a pipe loop on top with two valve blocks, three
    legs with feet, a little skirt under the belly and a search lamp on the nose. The guide ring runs through the middle of the ball
    (z = 0.5); the passenger sits at its centre and sees out through the hull (front faces only)."""
    b = Builder()
    ell(b, (0, 0, 0.5), (0.5, 0.45, 0.45), WHITE, seg=24, rings=14)  # the white upper dome
    ell(b, (0, 0, 0.44), (0.502, 0.452, 0.38), BATH_YELLOW, seg=24, rings=12)  # the yellow lower ball, a hair wider
    flat_torus(b, (0, 0, 0.5), 0.47, 0.03, BATH_YELLOW_LOW, seg=28, ring=5)  # the waist band: a ring on the shell, not a disc (a disc would be a floor under the passenger's eye)
    for k, a in enumerate((-0.5, 0.0, 0.5)):
        x, y = 0.475 * math.cos(a), 0.475 * math.sin(a) * 0.9
        ell(b, (x, y, 0.5), (0.05, 0.05, 0.05), BRASS, seg=12, rings=6)  # a port rim
        ell(b, (x + 0.014 * math.cos(a), y + 0.014 * math.sin(a), 0.5), (0.036, 0.036, 0.036), GLASS, seg=10, rings=5)  # the glass
    b.torus((0, 0, 0.95), 0.09, 0.025, WHITE, axis="X", seg=14, ring=6)  # the pipe loop on top
    for s in (-1, 1):
        b.box((0, s * 0.09, 0.93), (0.06, 0.06, 0.07), STEEL)  # a valve block
    ell(b, (0.5, 0, 0.42), (0.05, 0.09, 0.06), STEEL, seg=12, rings=6)  # the nose cap, low so the passenger looks over it
    ell(b, (0.545, 0, 0.42), (0.025, 0.055, 0.04), LAMP, seg=10, rings=5)  # the search lamp
    b.cylinder((0, 0, 0.1), (0, 0, 0.12), 0.2, 0.2, BATH_YELLOW_LOW, seg=16)  # the skirt under the belly
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.5
        top = (0.27 * math.cos(a), 0.27 * math.sin(a), 0.2)
        foot = (0.36 * math.cos(a), 0.36 * math.sin(a), 0.02)
        b.cylinder(top, foot, 0.03, 0.035, BATH_YELLOW_LOW, seg=8)  # a leg
        ell(b, (foot[0], foot[1], 0.012), (0.06, 0.06, 0.014), DARK, seg=10, rings=3)  # its foot
    # Inside (one photo only): a steel flange ring with bolts round the equator, a grating floor, a seat, a front instrument
    # panel with gauges and a valve wheel, and a brass rim round each port seen from inside.
    flat_torus(b, (0, 0, 0.5), 0.425, 0.022, STEEL, seg=32, ring=5)
    for k in range(24):
        a = k * 2 * math.pi / 24
        b.cylinder((0.425 * math.cos(a), 0.425 * math.sin(a), 0.5), (0.425 * math.cos(a), 0.425 * math.sin(a), 0.525), 0.012, 0.012, STEEL_DARK, seg=6)  # a bolt
    b.cylinder((0, 0, 0.335), (0, 0, 0.345), 0.3, 0.3, STEEL_DARK, seg=20)  # the grating floor
    b.cylinder((-0.12, 0, 0.345), (-0.12, 0, 0.4), 0.03, 0.03, STEEL, seg=8)  # seat post
    b.box((-0.12, 0, 0.42), (0.2, 0.22, 0.04), lin("#3b3f46"))  # the seat
    b.box((-0.23, 0, 0.51), (0.04, 0.22, 0.2), lin("#3b3f46"))  # its back
    b.box((0.3, 0, 0.45), (0.12, 0.3, 0.2), STEEL_DARK)  # the instrument panel
    for y in (-0.09, 0.0, 0.09):
        b.cylinder((0.236, y, 0.5), (0.245, y, 0.5), 0.032, 0.032, GAUGE, seg=12)  # a gauge
        b.cylinder((0.244, y, 0.5), (0.248, y, 0.5), 0.004, 0.004, DARK, seg=6)
    b.cylinder((0.236, 0.0, 0.4), (0.25, 0.0, 0.4), 0.04, 0.04, BRASS, seg=12)  # the valve wheel
    for a in (-0.5, 0.0, 0.5):
        ell(b, (0.43 * math.cos(a), 0.43 * math.sin(a) * 0.9, 0.5), (0.05, 0.05, 0.05), BRASS, seg=12, rings=4)  # a port rim, inside
    return b.finish("tour_bathy", BUDGET["tour_bathy"], 0.25)


def tour_zeppelin() -> bpy.types.Object:
    """Airship (1.0 long, 0.3 wide, 0.62 high), after the photos of the Zeppelin NT: a slender white envelope (length about
    3.6 times its width) with a dark blue stripe along the top, four swept grey tail fins in an X, a slim white gondola under the
    front third with a long glazed side band and a glazed bow, two engine pods with propellers on the flanks and the struts. The
    guide ring runs through the gondola (z = 0.17) and the passenger sits at its front window."""
    b = Builder()
    ell(b, (0, 0, 0.45), (0.5, 0.15, 0.15), AIR_WHITE, seg=24, rings=12)  # the envelope
    ell(b, (0.0, 0, 0.5), (0.47, 0.03, 0.105), AIR_BLUE, seg=16, rings=6)  # the dark stripe along the top
    for ang in (45, 135, 225, 315):
        a = math.radians(ang)
        c, s = math.cos(a), math.sin(a)
        r0, r1 = 0.09, 0.22
        hull(b, [(-0.5, c * r0, 0.45 + s * r0), (-0.3, c * r0, 0.45 + s * r0), (-0.5 - 0.03, c * r1, 0.45 + s * r1), (-0.42, c * r1, 0.45 + s * r1), (-0.5, c * r0 + 0.004, 0.45 + s * r0 + 0.004), (-0.3, c * r0 + 0.004, 0.45 + s * r0 + 0.004), (-0.53, c * r1 + 0.004, 0.45 + s * r1 + 0.004), (-0.42, c * r1 + 0.004, 0.45 + s * r1 + 0.004)], AIR_GREY)  # a tail fin
    hull(b, [(-0.17, -0.07, 0.1), (0.2, -0.07, 0.1), (-0.17, 0.07, 0.1), (0.2, 0.07, 0.1), (-0.19, -0.065, 0.25), (0.15, -0.065, 0.25), (-0.19, 0.065, 0.25), (0.15, 0.065, 0.25), (0.26, -0.04, 0.17), (0.26, 0.04, 0.17)], AIR_WHITE)  # the gondola
    hull(b, [(0.15, -0.066, 0.15), (0.27, -0.045, 0.16), (0.15, 0.066, 0.15), (0.27, 0.045, 0.16), (0.15, -0.066, 0.24), (0.25, -0.04, 0.22), (0.15, 0.066, 0.24), (0.25, 0.04, 0.22)], GLASS, open_back=True)  # the glazed bow, open toward the passenger
    for s in (-1, 1):
        b.box((-0.02, s * 0.0685, 0.185), (0.3, 0.004, 0.045), GLASS_LIGHT)  # the long side window band
    b.box((0.205, 0, 0.14), (0.02, 0.125, 0.012), AIR_GREY)  # the sill under the bow window
    b.box((0.24, 0, 0.165), (0.012, 0.125, 0.008), STEEL)  # the handrail across the bow window
    for s in (-1, 1):
        b.box((0.24, s * 0.062, 0.15), (0.012, 0.008, 0.04), STEEL)  # its posts
        b.box((0.17, s * 0.064, 0.19), (0.008, 0.008, 0.09), AIR_GREY)  # a window pillar
    b.box((0.0, 0, 0.255), (0.38, 0.1, 0.012), AIR_GREY)  # the gondola roof
    for x in (-0.12, 0.1):
        b.cylinder((x, 0, 0.25), (x, 0, 0.34), 0.022, 0.022, AIR_GREY, seg=8)  # struts up into the envelope
    for s in (-1, 1):
        b.cylinder((-0.02, s * 0.075, 0.2), (-0.1, s * 0.17, 0.33), 0.01, 0.01, STEEL_DARK, seg=6)  # the engine struts
        ell(b, (-0.12, s * 0.18, 0.33), (0.05, 0.03, 0.03), AIR_GREY, seg=10, rings=5)  # an engine pod
        b.cylinder((-0.17, s * 0.18, 0.33), (-0.18, s * 0.18, 0.33), 0.045, 0.045, STEEL_DARK, seg=12)  # the propeller disc
    # Inside the gondola: a floor, two rows of seats facing forward by the windows, a pilot's desk with its wheel and gauges
    # under the bow window, a light ceiling.
    b.box((0.04, 0, 0.108), (0.4, 0.125, 0.008), lin("#5c6670"))
    b.box((0.04, 0, 0.248), (0.4, 0.11, 0.006), WHITE)
    for x in (-0.12, -0.04, 0.04):
        for sgn in (-1, 1):
            b.box((x, sgn * 0.036, 0.13), (0.045, 0.05, 0.016), SEAT_BLUE)  # a seat
            b.box((x - 0.026, sgn * 0.036, 0.162), (0.01, 0.05, 0.05), SEAT_BLUE)  # its back
    for x in (-0.1, 0.05):
        b.box((x, 0, 0.245), (0.05, 0.03, 0.005), LAMP)  # ceiling lights
    b.box((0.2, 0, 0.145), (0.05, 0.1, 0.04), PANEL)  # the pilot's desk
    for y in (-0.03, 0.0, 0.03):
        b.cylinder((0.173, y, 0.158), (0.178, y, 0.158), 0.01, 0.01, GAUGE, seg=8)  # a gauge
    b.cylinder((0.15, 0.0, 0.18), (0.16, 0.0, 0.18), 0.022, 0.022, STEEL, seg=10)  # the wheel
    return b.finish("tour_zeppelin", BUDGET["tour_zeppelin"], 0.25)


def tour_saucer() -> bpy.types.Object:
    """Flying saucer (1.0 across, 0.3 high), after the photo of the silver saucer of Bremerhaven: a brushed aluminium lens with a
    sharp rim and radial panel seams, a glowing cyan rim light, a raised glazed cockpit with a frame of ribs, a ring of lights
    under the belly and three landing pads. The guide ring runs through the rim (z = 0.14) and the passenger sits in the
    cockpit and sees out through the glass (front faces only)."""
    b = Builder()
    ell(b, (0, 0, 0.14), (0.5, 0.5, 0.07), lin("#b6bfcc"), seg=28, rings=8)  # the disc
    ell(b, (0, 0, 0.12), (0.36, 0.36, 0.1), lin("#8b95a4"), seg=24, rings=8)  # the belly
    flat_torus(b, (0, 0, 0.14), 0.485, 0.022, lin("#7fe7ff"), seg=32, ring=5)  # the glowing rim
    flat_torus(b, (0, 0, 0.19), 0.26, 0.014, STEEL_DARK, seg=26, ring=4)  # the cockpit collar
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        b.box((0.37 * math.cos(a), 0.37 * math.sin(a), 0.186), (0.2, 0.008, 0.008), lin("#7a8494"), rot_z=a)  # a radial panel seam
    ell(b, (0, 0, 0.2), (0.24, 0.24, 0.15), lin("#3a6f9c"), seg=22, rings=9)  # the glass cockpit
    ell(b, (0, 0, 0.2), (0.21, 0.21, 0.13), lin("#6fb4dc"), seg=18, rings=8)  # a lighter inner glow
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6  # no rib straight ahead (+x): the passenger looks forward between two
        b.cylinder((0.235 * math.cos(a), 0.235 * math.sin(a), 0.2), (0.07 * math.cos(a), 0.07 * math.sin(a), 0.335), 0.008, 0.008, STEEL, seg=6)  # a canopy rib
    # Inside the cockpit: a floor, two seats with backs and headrests either side of the middle, and a console ring under
    # the glass with lit buttons on its front half.
    b.cylinder((0, 0, 0.19), (0, 0, 0.195), 0.23, 0.23, STEEL_DARK, seg=24)
    for sgn in (-1, 1):
        b.box((-0.07, sgn * 0.09, 0.215), (0.07, 0.07, 0.03), SEAT_DARK)  # a seat
        b.box((-0.11, sgn * 0.09, 0.265), (0.02, 0.07, 0.09), SEAT_DARK)  # its back
        b.box((-0.115, sgn * 0.09, 0.325), (0.03, 0.045, 0.03), SEAT_DARK)  # its headrest
    flat_torus(b, (0, 0, 0.225), 0.17, 0.02, DARK, seg=26, ring=5)  # the console ring
    for k in range(14):
        a = -math.pi / 2 + (k + 0.5) * math.pi / 14  # the front half only
        b.box((0.17 * math.cos(a), 0.17 * math.sin(a), 0.246), (0.014, 0.014, 0.008), BUTTON_CYAN if k % 3 else BUTTON_AMBER)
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
        d = [list(v) for v in zip(*[tuple(obj.matrix_world @ __import__("mathutils").Vector(c)) for c in obj.bound_box])]
        lo, hi = [min(a) for a in d], [max(a) for a in d]
        print(f"{name} bounds x {lo[0]:.4f}..{hi[0]:.4f} y {lo[1]:.4f}..{hi[1]:.4f} z {lo[2]:.4f}..{hi[2]:.4f}")
        print(f"{name:14s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

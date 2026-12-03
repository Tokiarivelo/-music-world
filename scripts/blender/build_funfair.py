"""Build the amusement park models headlessly with Blender (bpy 5): the funfair estate of the New York Skyline city.

    ~/.venvs/bpy/bin/python scripts/blender/build_funfair.py [--out apps/web/public/models] [--only fair_carousel]

Models: entrance gate, ferris wheel (static frame, turning wheel, hanging gondola: three files so the wheel can turn
while the gondolas stay upright), carousel, roller coaster, drop tower, circus big top. Reference: classic fairground
rides (Coney Island, Santa Monica pier). One mesh per file, vertex colours, no texture.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
import bmesh  # noqa: E402
from build_ocean import ell, lin  # noqa: E402
from build_village import rbox  # noqa: E402

PI = math.pi
BUDGET = {
    "fair_gate": 2800,
    "fair_ferris_frame": 2400,
    "fair_ferris_wheel": 3000,
    "fair_ferris_gondola": 700,
    "fair_carousel": 3700,
    "fair_coaster": 3600,
    "fair_drop_tower": 2800,
    "fair_drop_seats": 900,
    "fair_big_top": 3200,
}

RED = lin("#b8372e")
RED_DARK = lin("#7d211c")
WHITE = lin("#efe9da")
CREAM = lin("#e0d6bd")
GOLD = lin("#d3a53a")
BLUE = lin("#2f66c0")
STEEL = lin("#c9ccd0")
STEEL_DARK = lin("#6c7076")
DARK = lin("#2a2b2f")
WOOD = lin("#8b6b4a")
BULB = lin("#ffe9a8")
STONE = lin("#b3ad9e")


def tri(b: Builder, pts, color) -> None:
    b._paint([b.bm.faces.new([b.bm.verts.new(p) for p in pts])], color)


def hull(b: Builder, pts, color) -> None:
    """Convex hull of points painted in one colour (a wedge, a gable, a cone sector)."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    b._paint([g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)], color)


def rod(b: Builder, p0, p1, r: float, color, seg: int = 3) -> None:
    """A thin open-ended rod (a brace, a spoke, a rope): 2 x seg triangles."""
    b.cylinder(p0, p1, r, r, color, seg=seg, cap=False)


def ring(b: Builder, plane_y: float, cz: float, radius: float, n: int, r: float, color, seg: int = 4) -> None:
    """A circle in the XZ plane (a wheel rim) of `n` open rods, centre height `cz`, at y = `plane_y`."""
    for k in range(n):
        a0, a1 = 2 * PI * k / n, 2 * PI * (k + 1) / n
        rod(b, (math.cos(a0) * radius, plane_y, cz + math.sin(a0) * radius), (math.cos(a1) * radius, plane_y, cz + math.sin(a1) * radius), r, color, seg)


def bulb(b: Builder, c, color=BULB, r: float = 0.008) -> None:
    b.sphere(c, (r, r, r), color, seg=4, rings=3)


def truss_leg(b: Builder, p0, p1, w0: float, w1: float, color, braces: int = 6, y_dir: bool = False) -> None:
    """A lattice leg in a vertical plane (XZ at fixed y, or YZ when `y_dir`): two chords and zig-zag braces."""
    d = [p1[i] - p0[i] for i in range(3)]
    ln = math.sqrt(sum(v * v for v in d))
    u = [v / ln for v in d]
    n = (-u[2], 0.0, u[0]) if not y_dir else (0.0, -u[2], u[1])
    def at(t: float, side: float):
        w = (w0 + (w1 - w0) * t) / 2 * side
        return tuple(p0[i] + d[i] * t + n[i] * w for i in range(3))
    rod(b, at(0, 1), at(1, 1), 0.009, color, 5)
    rod(b, at(0, -1), at(1, -1), 0.009, color, 5)
    for k in range(braces):
        s = 1 if k % 2 == 0 else -1
        rod(b, at(k / braces, s), at((k + 1) / braces, -s), 0.0045, color, 3)


def fair_gate() -> bpy.types.Object:
    """Entrance arch of a Coney Island / Luna Park style funfair (photos: Luna Park Coney Island, Cliff's, Taipei): two striped
    round towers on stone plinths with a balcony ring, a cream drum, a red onion dome with a gold spire and a flag; between them a
    red sign beam with a gold lettering plate framed by two rows of bulbs, a scalloped gold crest with a cartouche and a string
    of coloured lights; two gabled ticket booths with striped awnings; paving. Front toward -Y, towers at x = +-0.40."""
    b = Builder()
    b.box((0, 0.04, 0.008), (0.84, 0.46, 0.016), STONE)  # paving
    for i in range(7):
        b.box((-0.36 + i * 0.12, -0.14, 0.017), (0.10, 0.06, 0.004), lin("#9d978a"))
    for sx in (-1, 1):
        x = sx * 0.40
        b.box((x, 0, 0.04), (0.19, 0.19, 0.08), STONE)  # plinth
        b.box((x, 0, 0.085), (0.15, 0.15, 0.012), GOLD)
        for k in range(8):
            b.cylinder((x, 0, 0.09 + k * 0.052), (x, 0, 0.09 + (k + 1) * 0.052), 0.066 - k * 0.0015, 0.066 - (k + 1) * 0.0015, RED if k % 2 == 0 else WHITE, seg=10, cap=False)
        b.cylinder((x, 0, 0.505), (x, 0, 0.525), 0.095, 0.095, GOLD, seg=12)  # balcony ring
        for k in range(10):  # balustrade posts
            a = 2 * PI * k / 10
            rod(b, (x + math.cos(a) * 0.088, math.sin(a) * 0.088, 0.525), (x + math.cos(a) * 0.088, math.sin(a) * 0.088, 0.56), 0.004, CREAM)
        b.cylinder((x, 0, 0.525), (x, 0, 0.62), 0.05, 0.047, CREAM, seg=10)  # drum
        b.cylinder((x, 0, 0.62), (x, 0, 0.635), 0.07, 0.07, GOLD, seg=12)
        b.cylinder((x, 0, 0.635), (x, 0, 0.70), 0.085, 0.06, RED, seg=12)  # onion dome, belly
        b.cylinder((x, 0, 0.70), (x, 0, 0.74), 0.06, 0.035, RED, seg=12)
        b.cylinder((x, 0, 0.74), (x, 0, 0.84), 0.035, 0.006, GOLD, seg=10)  # spire
        bulb(b, (x, 0, 0.845), GOLD, 0.014)
        rod(b, (x, 0, 0.84), (x, 0, 0.92), 0.003, STEEL_DARK)
        hull(b, [(x, 0, 0.92), (x + sx * 0.07, 0, 0.905), (x, 0, 0.885), (x, 0.002, 0.92), (x + sx * 0.07, 0.002, 0.905), (x, 0.002, 0.885)], RED)  # flag
        for k in range(10):  # bulbs round the balcony
            a = 2 * PI * k / 10
            bulb(b, (x + math.cos(a) * 0.1, math.sin(a) * 0.1, 0.515), BULB, 0.007)
    b.box((0, 0, 0.50), (0.74, 0.07, 0.20), RED)  # sign beam
    b.box((0, -0.037, 0.50), (0.64, 0.012, 0.14), GOLD)  # lettering plate
    for i in range(9):  # lettering, as dark blocks
        b.box((-0.26 + i * 0.065, -0.045, 0.50), (0.04, 0.004, 0.06), RED_DARK)
    for i in range(18):  # two rows of bulbs framing the plate
        for z in (0.585, 0.415):
            bulb(b, (-0.30 + i * 0.0353, -0.049, z), BULB, 0.007)
    hull(b, [(-0.30, -0.03, 0.60), (0.30, -0.03, 0.60), (-0.22, -0.03, 0.66), (0.22, -0.03, 0.66), (-0.30, 0.03, 0.60), (0.30, 0.03, 0.60), (-0.22, 0.03, 0.66), (0.22, 0.03, 0.66)], GOLD)  # crest
    b.sphere((0, -0.038, 0.64), (0.07, 0.012, 0.055), RED, seg=10, rings=6)  # cartouche
    b.sphere((0, -0.05, 0.64), (0.035, 0.008, 0.035), GOLD, seg=8, rings=5)
    cols = [lin("#e8573f"), lin("#ffd24d"), lin("#5dc0f0")]
    for i in range(17):  # string lights between the towers, sagging
        tt = i / 16
        x = -0.31 + 0.62 * tt
        bulb(b, (x, -0.02, 0.38 - 0.07 * math.sin(PI * tt)), cols[i % 3], 0.01)
    for sx in (-1, 1):  # ticket booths
        x = sx * 0.30
        b.box((x, 0.20, 0.10), (0.16, 0.12, 0.20), CREAM)
        hull(b, [(x - 0.1, 0.13, 0.20), (x + 0.1, 0.13, 0.20), (x - 0.1, 0.27, 0.20), (x + 0.1, 0.27, 0.20), (x - 0.03, 0.20, 0.27), (x + 0.03, 0.20, 0.27)], RED)  # gabled roof
        quad(b, [(x - 0.05, 0.1395, 0.11), (x + 0.05, 0.1395, 0.11), (x + 0.05, 0.1395, 0.17), (x - 0.05, 0.1395, 0.17)], lin("#2a3946"))
        for k in range(4):  # striped awning
            b.box((x - 0.06 + k * 0.04, 0.115, 0.185), (0.04, 0.05, 0.008), RED if k % 2 == 0 else WHITE)
        b.box((x, 0.134, 0.095), (0.12, 0.02, 0.012), WOOD)  # counter
    return b.finish("fair_gate", BUDGET["fair_gate"], 0.25)


def quad(b: Builder, pts, color) -> None:
    b._paint([b.bm.faces.new([b.bm.verts.new(p) for p in pts])], color)


def fair_ferris_frame() -> bpy.types.Object:
    """The two lattice A-frames and base rails that carry the wheel's axle (photo: Wiener Riesenrad, riveted cream-grey steel
    trusses widening to the foot, a bearing housing at the apex). Same x extent (1.0) as the wheel, axle at height 0.5, frames
    at y = +-0.075; tie bars between the frames, base rails, a boarding platform with steps, rails and a ticket kiosk."""
    b = Builder()
    steel, dark = lin("#cbc7ba"), lin("#76797e")
    for side in (-1, 1):
        y = side * 0.075
        for sx in (-1, 1):
            truss_leg(b, (sx * 0.36, y, 0.0), (sx * 0.02, y, 0.49), 0.075, 0.04, steel, braces=8)
        rod(b, (-0.30, y, 0.14), (0.30, y, 0.14), 0.006, steel, 4)
        rod(b, (-0.22, y, 0.26), (0.22, y, 0.26), 0.005, steel, 4)
        rod(b, (-0.30, y, 0.14), (0.22, y, 0.26), 0.004, dark)
        rod(b, (0.30, y, 0.14), (-0.22, y, 0.26), 0.004, dark)
        b.box((0, y, 0.012), (1.0, 0.03, 0.024), lin("#8c3b32"))  # base rail, flush with the wheel's width
        b.box((0, y, 0.49), (0.09, 0.04, 0.06), dark)  # bearing block
        b.cylinder((0, y, 0.5), (0, y * 1.4, 0.5), 0.034, 0.034, dark, seg=10)  # hub cap
    for z in (0.14, 0.30, 0.45):
        w = 0.36 * (1 - z / 0.5) + 0.03
        for sx in (-1, 1):
            rod(b, (sx * w * 0.9, -0.075, z), (sx * w * 0.9, 0.075, z), 0.005, steel, 4)  # ties between the two frames
    b.cylinder((0, -0.09, 0.5), (0, 0.09, 0.5), 0.012, 0.012, dark, seg=6)  # axle
    b.box((0.30, 0, 0.012), (0.16, 0.22, 0.03), lin("#8a8a86"))  # boarding platform
    for k in range(3):
        b.box((0.42 + k * 0.03, 0, 0.012 + k * 0.01), (0.04, 0.14, 0.012), lin("#76766f"))
    for y in (-0.105, 0.105):  # platform rails
        for x in (0.24, 0.30, 0.36):
            rod(b, (x, y, 0.03), (x, y, 0.07), 0.003, STEEL_DARK)
        rod(b, (0.24, y, 0.07), (0.36, y, 0.07), 0.003, STEEL_DARK)
    b.box((0.37, -0.135, 0.06), (0.07, 0.05, 0.08), RED)  # kiosk
    b.box((0.37, -0.135, 0.108), (0.09, 0.07, 0.012), WHITE)
    return b.finish("fair_ferris_frame", BUDGET["fair_ferris_frame"], 0.25)


def fair_ferris_wheel() -> bpy.types.Object:
    """The turning part (Riesenrad style): two rims 0.09 apart, an inner ring, twenty-four crossing tangent spokes each side
    like the cables of the Prater wheel, diagonal ties between the rims, a hub drum with end caps, twelve gondola pins on the
    rim (where the gondolas hang) and a string of bulbs round the outer rim. Diameter 1.0, axle at height 0.5."""
    b = Builder()
    rim, spoke = lin("#d9d3c2"), lin("#9aa0a7")
    n = 28
    for side in (-1, 1):
        y = side * 0.045
        ring(b, y, 0.5, 0.49, n, 0.0085, rim, 5)
        ring(b, y, 0.5, 0.32, 20, 0.005, STEEL, 4)
        for k in range(24):  # tangent spokes: each leaves the hub flange and meets the rim a little further round
            a = 2 * PI * k / 24
            a2 = a + 0.5
            rod(b, (math.cos(a) * 0.04, y, 0.5 + math.sin(a) * 0.04), (math.cos(a2) * 0.49, y, 0.5 + math.sin(a2) * 0.49), 0.0028, spoke)
        for k in range(12):  # short radial struts between the rings
            a = 2 * PI * (k + 0.5) / 12
            rod(b, (math.cos(a) * 0.32, y, 0.5 + math.sin(a) * 0.32), (math.cos(a) * 0.49, y, 0.5 + math.sin(a) * 0.49), 0.004, rim)
    for k in range(24):  # diagonal ties between the two rims
        a, a2 = 2 * PI * k / 24, 2 * PI * (k + 1) / 24
        rod(b, (math.cos(a) * 0.49, -0.045, 0.5 + math.sin(a) * 0.49), (math.cos(a2) * 0.49, 0.045, 0.5 + math.sin(a2) * 0.49), 0.0035, STEEL)
    for k in range(12):  # gondola pins on the rim, red blocks with a lamp
        a = 2 * PI * k / 12
        c = (math.cos(a) * 0.49, 0, 0.5 + math.sin(a) * 0.49)
        b.box(c, (0.02, 0.1, 0.02), lin("#8c3b32"))
    for k in range(48):  # bulbs on both rims
        a = 2 * PI * (k + 0.5) / 48
        bulb(b, (math.cos(a) * 0.497, (-0.045 if k % 2 else 0.045), 0.5 + math.sin(a) * 0.497), BULB, 0.0085)
    b.cylinder((0, -0.07, 0.5), (0, 0.07, 0.5), 0.04, 0.04, lin("#555a60"), seg=12)  # hub drum
    b.cylinder((0, -0.075, 0.5), (0, 0.075, 0.5), 0.022, 0.022, STEEL, seg=8)
    return b.finish("fair_ferris_wheel", BUDGET["fair_ferris_wheel"], 0.15)


def fair_ferris_gondola() -> bpy.types.Object:
    """A Riesenrad gondola (photo: the red wooden cabin no. 24): a boxy red-painted timber body (0.12 x 0.09 x 0.07) with a
    band of four white-framed windows on each long side, a door panel at each end, a pale barrel roof of riveted zinc,
    and two grey hanger plates (on the y faces, where the two rims are) meeting at the pin above the roof. Total height 0.85 of its
    length, so it hangs from the rim exactly as the engine hangs it. Floor at z = 0."""
    b = Builder()
    wood, roof, plate, glass = lin("#b13a2f"), lin("#b7bcc2"), lin("#8d9298"), lin("#3a2a20")
    b.box((0, 0, 0.037), (0.12, 0.09, 0.074), wood)  # body
    b.box((0, 0, 0.006), (0.126, 0.096, 0.012), lin("#6e2c25"))  # floor edge
    for s in (-1, 1):  # windows along x on each long (y) face
        for k in range(4):
            x = -0.045 + k * 0.03
            quad(b, [(x - 0.013, s * 0.0452, 0.04), (x + 0.013, s * 0.0452, 0.04), (x + 0.013, s * 0.0452, 0.062), (x - 0.013, s * 0.0452, 0.062)][::s], WHITE)
            quad(b, [(x - 0.0105, s * 0.0456, 0.0425), (x + 0.0105, s * 0.0456, 0.0425), (x + 0.0105, s * 0.0456, 0.0595), (x - 0.0105, s * 0.0456, 0.0595)][::s], glass)
        quad(b, [(-0.012, s * 0.0452, 0.012), (0.012, s * 0.0452, 0.012), (0.012, s * 0.0452, 0.026), (-0.012, s * 0.0452, 0.026)][::s], WHITE)  # number plate
        quad(b, [(s * 0.0602, -0.02, 0.012), (s * 0.0602, 0.02, 0.012), (s * 0.0602, 0.02, 0.058), (s * 0.0602, -0.02, 0.058)][::-s], lin("#7a2d26"))  # end door
    pts = []
    for sy in (-0.052, 0.052):
        for k in range(6):  # barrel roof arc over the width, ridge along x
            a = -0.9 + 1.8 * k / 5
            pts += [(-0.064, sy * 0 + math.sin(a) * 0.058, 0.074 + math.cos(a) * 0.012 - 0.0045), (0.064, math.sin(a) * 0.058, 0.074 + math.cos(a) * 0.012 - 0.0045)]
        break
    hull(b, pts + [(-0.064, -0.05, 0.074), (0.064, -0.05, 0.074), (-0.064, 0.05, 0.074), (0.064, 0.05, 0.074)], roof)
    for s in (-1, 1):  # hanger arms up to the pin, one pair over each rim
        for dx in (-1, 1):
            rod(b, (dx * 0.05, s * 0.046, 0.072), (0, s * 0.046, 0.1), 0.0045, plate, 4)
        b.box((0, s * 0.046, 0.1), (0.012, 0.01, 0.008), plate)
    rod(b, (0, -0.052, 0.1), (0, 0.052, 0.1), 0.004, STEEL_DARK, 5)  # pin
    return b.finish("fair_ferris_gondola", BUDGET["fair_ferris_gondola"], 0.2)


def horse(b: Builder, x: float, y: float, base: float, a: float, col, trim, lift: float) -> None:
    """A carousel horse in profile along the tangent of angle `a`: barrel, arched neck, head with snout and ears, mane, tail,
    four legs (front pair raised), a saddle and a brass pole."""
    ca, sa = math.cos(a + PI / 2), math.sin(a + PI / 2)  # tangent: the horse faces along it
    ra, rs = math.cos(a), math.sin(a)
    z0 = base + 0.17 + lift

    def P(u: float, v: float, z: float):
        return (x + ca * u + ra * v, y + sa * u + rs * v, z)

    ell(b, P(0, 0, z0), (0.072, 0.026, 0.034), col, rot=(0, 0, a + PI / 2), seg=7, rings=4)
    rod(b, P(0.05, 0, z0 + 0.008), P(0.085, 0, z0 + 0.06), 0.014, col, 4)  # neck
    ell(b, P(0.105, 0, z0 + 0.068), (0.032, 0.015, 0.016), col, rot=(0, 0, a + PI / 2), seg=6, rings=4)  # head
    ell(b, P(0.134, 0, z0 + 0.058), (0.012, 0.01, 0.01), lin("#d9b9a4"), seg=5, rings=3)  # muzzle
    rod(b, P(0.094, 0, z0 + 0.088), P(0.094, 0, z0 + 0.1), 0.004, col)  # ears
    rod(b, P(0.052, 0, z0 + 0.062), P(0.082, 0, z0 + 0.02), 0.01, trim, 3)  # mane
    rod(b, P(-0.068, 0, z0 + 0.012), P(-0.095, 0, z0 - 0.04), 0.011, trim, 3)  # tail
    b.box(P(0.0, 0, z0 + 0.035), (0.04, 0.036, 0.012), trim, rot_z=a + PI / 2)  # saddle
    for u, v, drop in ((0.05, 0.016, 0.45), (0.05, -0.016, 0.7), (-0.05, 0.016, 0.1), (-0.05, -0.016, 0.1)):
        front = u > 0
        end = P(u + (0.028 if front else -0.01), v, z0 - 0.055 * (1 - drop) - 0.02 - (0 if front else 0.02) * drop)
        rod(b, P(u, v, z0 - 0.015), end, 0.0075, col, 3)
    rod(b, (x, y, base + 0.055), (x, y, base + 0.62), 0.0055, GOLD, 4)  # brass pole


def fair_carousel() -> bpy.types.Object:
    """Carousel (photos: gilt carousel with red-and-white striped tent top and lit rounding boards): a round plank platform
    edged in red and gold, a central column of alternating red panels and mirrors, two rings of painted horses (cream, dapple
    grey, chestnut, bay, black; red, blue and gold saddles) on brass poles bobbing at different heights, a gilded rounding board
    with panel medallions and a row of bulbs, a striped tent canopy of 16 red and cream wedges and a red crown with a gold spire."""
    b = Builder()
    b.cylinder((0, 0, 0.0), (0, 0, 0.04), 0.5, 0.5, lin("#8b6a45"), seg=20)  # plank floor
    b.cylinder((0, 0, 0.04), (0, 0, 0.05), 0.5, 0.5, lin("#c9a97a"), seg=20)
    b.cylinder((0, 0, 0.0), (0, 0, 0.032), 0.51, 0.51, RED, seg=20)  # red skirt
    b.cylinder((0, 0, 0.032), (0, 0, 0.044), 0.512, 0.512, GOLD, seg=20)
    for k in range(8):  # column of red panels and mirrors
        a0, a1 = 2 * PI * k / 8, 2 * PI * (k + 1) / 8
        h = 0.07
        hull(b, [(math.cos(a0) * h, math.sin(a0) * h, 0.05), (math.cos(a1) * h, math.sin(a1) * h, 0.05), (math.cos(a0) * h * 0.92, math.sin(a0) * h * 0.92, 0.66), (math.cos(a1) * h * 0.92, math.sin(a1) * h * 0.92, 0.66), (0, 0, 0.05), (0, 0, 0.66)], RED if k % 2 == 0 else lin("#cfdbe3"))
    b.cylinder((0, 0, 0.05), (0, 0, 0.09), 0.1, 0.075, GOLD, seg=12)
    b.cylinder((0, 0, 0.62), (0, 0, 0.67), 0.075, 0.1, GOLD, seg=12)
    horse_cols = [lin("#f1ece0"), lin("#8c8f93"), lin("#8a4a2a"), lin("#5a3a26"), lin("#2b2724"), lin("#d9b878")]
    trims = [RED, BLUE, GOLD, lin("#2f8a5a"), RED, BLUE]
    for rad, count, off in ((0.385, 8, 0.0), (0.225, 5, 0.3)):
        for k in range(count):
            a = 2 * PI * k / count + off
            lift = 0.035 * math.sin(k * 1.9 + rad * 9) + 0.02
            horse(b, math.cos(a) * rad, math.sin(a) * rad, 0.05, a, horse_cols[(k + int(rad * 10)) % 6], trims[(k * 5 + 1) % 6], lift)
    # canopy: 16 striped wedges and the gilded rounding board
    N = 16
    for k in range(N):
        a0, a1 = 2 * PI * k / N, 2 * PI * (k + 1) / N
        col = RED if k % 2 == 0 else WHITE
        r0, z0, r1, z1 = 0.55, 0.74, 0.12, 0.88
        hull(b, [(math.cos(a0) * r0, math.sin(a0) * r0, z0), (math.cos(a1) * r0, math.sin(a1) * r0, z0), (math.cos(a0) * r1, math.sin(a0) * r1, z1), (math.cos(a1) * r1, math.sin(a1) * r1, z1), (0, 0, z1 + 0.01), (math.cos(a0) * r0 * 0.97, math.sin(a0) * r0 * 0.97, z0 - 0.015), (math.cos(a1) * r0 * 0.97, math.sin(a1) * r0 * 0.97, z0 - 0.015)], col)
        # rounding board panel below the eave
        am = (a0 + a1) / 2
        hull(b, [(math.cos(a0) * 0.545, math.sin(a0) * 0.545, 0.74), (math.cos(a1) * 0.545, math.sin(a1) * 0.545, 0.74), (math.cos(a0) * 0.535, math.sin(a0) * 0.535, 0.665), (math.cos(a1) * 0.535, math.sin(a1) * 0.535, 0.665)] + [(math.cos(a0) * 0.51, math.sin(a0) * 0.51, 0.74), (math.cos(a1) * 0.51, math.sin(a1) * 0.51, 0.74)], lin("#9c2b24") if k % 2 == 0 else lin("#ecd9a8"))
        b.sphere((math.cos(am) * 0.552, math.sin(am) * 0.552, 0.70), (0.026, 0.026, 0.02), GOLD, seg=5, rings=3)  # medallion
        for j in range(1):
            aa = a0 + (a1 - a0) * (j + 0.5) / 1
            bulb(b, (math.cos(aa) * 0.55, math.sin(aa) * 0.55, 0.664), BULB, 0.009)
    b.cylinder((0, 0, 0.735), (0, 0, 0.75), 0.56, 0.56, GOLD, seg=20)  # gilt eave ring
    b.cylinder((0, 0, 0.87), (0, 0, 0.93), 0.085, 0.065, RED, seg=12)  # crown
    b.cylinder((0, 0, 0.93), (0, 0, 0.945), 0.075, 0.075, GOLD, seg=12)
    b.cylinder((0, 0, 0.945), (0, 0, 1.03), 0.04, 0.006, lin("#a8271f"), seg=10)  # red spire
    bulb(b, (0, 0, 1.035), GOLD, 0.014)
    return b.finish("fair_carousel", BUDGET["fair_carousel"], 0.25)


def _catmull(points, per=7):
    """A closed Catmull-Rom loop through `points`, `per` samples between each pair."""
    n = len(points)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = points[(i - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]
        for s in range(per):
            t = s / per
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3) for k in range(3)))
    return out


def fair_coaster() -> bpy.types.Object:
    """Wooden roller coaster (photos: the Coney Island Cyclone, white-painted timber lattice, red trim): station, a lift hill, a
    first drop, two camel humps and a banked turn round. The track is one solid timber bed (weathered wood top, white sides,
    two steel rails) lofted along the path; the supports are pairs of white posts with X bracing every bent and
    a horizontal ledger per level; a red train near the top of the lift."""
    b = Builder()
    ctrl = [(-.42, -.32, .06), (-.2, -.32, .06), (0, -.32, .45), (.15, -.32, .86), (.30, -.30, .40), (.40, -.20, .12), (.43, .0, .32), (.38, .2, .12), (.25, .34, .46), (.05, .38, .14), (-.15, .34, .50), (-.32, .25, .18), (-.43, .05, .34), (-.46, -.15, .12)]
    path = _catmull(ctrl, 5)
    n = len(path)
    wood, white, rail = lin("#8f7150"), lin("#ece8dd"), lin("#7c828a")
    frames = []
    for i in range(n):
        p, q, o = path[i], path[(i + 1) % n], path[(i - 1) % n]
        t = [q[k] - o[k] for k in range(3)]
        h = math.hypot(t[0], t[1]) or 1.0
        s = (-t[1] / h, t[0] / h, 0.0)  # sideways (horizontal)
        frames.append((p, s))
    W, H = 0.027, 0.014
    rings = []
    for p, s in frames:
        rings.append([(p[0] + s[0] * sx * W, p[1] + s[1] * sx * W, p[2] + dz) for sx, dz in ((-1, 0.0), (1, 0.0), (1, -H), (-1, -H))])
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        cols = (wood, white, lin("#b8bcc0"), white)
        for k in range(4):
            tri(b, [r0[k], r0[(k + 1) % 4], r1[(k + 1) % 4]], cols[k])
            tri(b, [r0[k], r1[(k + 1) % 4], r1[k]], cols[k])
        if i % 2 == 0:  # the rails on the bed
            for sx in (-1, 1):
                p, s = frames[i]
                q, s2 = frames[(i + 1) % n]
                rod(b, (p[0] + s[0] * sx * 0.014, p[1] + s[1] * sx * 0.014, p[2] + 0.004), (q[0] + s2[0] * sx * 0.014, q[1] + s2[1] * sx * 0.014, q[2] + 0.004), 0.0045, rail)
    # supports: bents every 3rd sample, posts either side of the bed, X braces and ledgers each level
    for i in range(0, n, 3):
        p, s = frames[i]
        top = p[2] - H
        if top < 0.07:
            continue
        a = (p[0] + s[0] * 0.03, p[1] + s[1] * 0.03)
        c = (p[0] - s[0] * 0.03, p[1] - s[1] * 0.03)
        rod(b, (a[0], a[1], 0.0), (a[0], a[1], top), 0.006, white, 4)
        rod(b, (c[0], c[1], 0.0), (c[0], c[1], top), 0.006, white, 4)
        levels = max(1, int(top / 0.13))
        for k in range(levels):
            z0, z1 = top * k / levels, top * (k + 1) / levels
            rod(b, (a[0], a[1], z0), (c[0], c[1], z1), 0.0035, white)
            rod(b, (c[0], c[1], z0), (a[0], a[1], z1), 0.0035, white)
            rod(b, (a[0], a[1], z1), (c[0], c[1], z1), 0.004, white)
    # lift hill ladder (anti-roll-back rack) and the train
    for i in range(14, 36):
        p, s = frames[i]
        if p[2] > 0.15 and i % 2 == 0:
            rod(b, (p[0] + s[0] * 0.012, p[1] + s[1] * 0.012, p[2] + 0.002), (p[0] - s[0] * 0.012, p[1] - s[1] * 0.012, p[2] + 0.002), 0.003, STEEL_DARK)
    for k in range(3):
        p, s = frames[(9 + k * 2 - 4) % n]
        q = frames[(10 + k * 2 - 4) % n][0]
        yaw = math.atan2(q[1] - p[1], q[0] - p[0])
        b.box((p[0], p[1], p[2] + 0.022), (0.045, 0.034, 0.03), RED if k else GOLD, rot_z=yaw)
        b.box((p[0], p[1], p[2] + 0.04), (0.035, 0.03, 0.006), WHITE, rot_z=yaw)  # the lap bars
    b.box((-0.30, -0.32, 0.02), (0.22, 0.10, 0.04), lin("#9a9a94"))  # station platform
    for sx in (-0.39, -0.21):
        for sy in (-0.37, -0.27):
            rod(b, (sx, sy, 0.04), (sx, sy, 0.11), 0.005, white, 4)
    hull(b, [(-0.42, -0.38, 0.11), (-0.18, -0.38, 0.11), (-0.42, -0.26, 0.11), (-0.18, -0.26, 0.11), (-0.40, -0.34, 0.14), (-0.20, -0.34, 0.14), (-0.40, -0.30, 0.14), (-0.20, -0.30, 0.14)], RED)  # station roof
    return b.finish("fair_coaster", BUDGET["fair_coaster"], 0.2)


def fair_drop_tower() -> bpy.types.Object:
    """Drop tower (photos: tower ride at the CNE, Parachute Jump): a square lattice mast of four corner chords tapering from 0.14
    to 0.10 wide, with X bracing and a ring in every 0.1 panel, red and white painted chord sections, a wide base plinth with a
    ticket gate, a lit machinery head with a gantry and an aircraft light on a mast. The seat ring is its own model (`fair_drop_seats`)
    that rides the mast. Width 0.30, height 2.0."""
    b = Builder()
    b.cylinder((0, 0, 0.0), (0, 0, 0.03), 0.17, 0.17, lin("#8a8a86"), seg=14)
    b.cylinder((0, 0, 0.03), (0, 0, 0.045), 0.12, 0.12, STEEL_DARK, seg=12)
    panels = 19
    for k in range(panels):
        z0, z1 = 0.045 + k * 0.1, 0.045 + (k + 1) * 0.1
        w0, w1 = 0.07 - 0.02 * z0 / 1.95, 0.07 - 0.02 * z1 / 1.95
        for sx in (-1, 1):
            for sy in (-1, 1):
                rod(b, (sx * w0, sy * w0, z0), (sx * w1, sy * w1, z1), 0.0105, RED if (k // 3) % 2 == 0 else WHITE, 5)
        for s in (-1, 1):  # four faces: X braces
            rod(b, (-w0, s * w0, z0), (w1, s * w1, z1), 0.0032, STEEL)
            rod(b, (w0, s * w0, z0), (-w1, s * w1, z1), 0.0032, STEEL)
            rod(b, (s * w0, -w0, z0), (s * w1, w1, z1), 0.0032, STEEL)
            rod(b, (s * w0, w0, z0), (s * w1, -w1, z1), 0.0032, STEEL)
        if k % 2 == 0:  # ring ties
            for s in (-1, 1):
                rod(b, (-w1, s * w1, z1), (w1, s * w1, z1), 0.004, STEEL)
                rod(b, (s * w1, -w1, z1), (s * w1, w1, z1), 0.004, STEEL)
    b.box((0, 0, 1.935), (0.17, 0.17, 0.04), STEEL_DARK)  # gantry deck
    b.cylinder((0, 0, 1.955), (0, 0, 2.03), 0.095, 0.08, RED, seg=12)  # machinery head
    b.cylinder((0, 0, 2.03), (0, 0, 2.045), 0.1, 0.1, WHITE, seg=12)
    for k in range(10):  # lit ring round the head
        a = 2 * PI * k / 10
        bulb(b, (math.cos(a) * 0.093, math.sin(a) * 0.093, 1.995), lin("#ffcf4d"), 0.011)
    rod(b, (0, 0, 2.045), (0, 0, 2.13), 0.004, STEEL, 4)
    bulb(b, (0, 0, 2.135), lin("#ff3b30"), 0.012)
    for s in (-1, 1):  # ticket gate
        b.box((s * 0.13, 0.0, 0.07), (0.03, 0.1, 0.07), STEEL_DARK)
    b.box((0, -0.19, 0.04), (0.06, 0.05, 0.08), RED)
    return b.finish("fair_drop_tower", BUDGET["fair_drop_tower"], 0.25)


def fair_drop_seats() -> bpy.types.Object:
    """The moving part of the drop tower: a hollow ring carriage round the mast with ten outward-facing bench seats, each
    with a padded back, a seat cushion, a lap restraint bar and a foot plate; modelled at its low position (z = 1.25 in the tower
    frame, the tower model keeps the mast); the engine lifts and drops it along the mast."""
    b = Builder()
    z = 1.25
    pad = lin("#2b3a52")
    for k in range(16):  # the ring: top and bottom frames
        a0, a1 = 2 * PI * k / 16, 2 * PI * (k + 1) / 16
        for zz in (z + 0.05, z - 0.012):
            rod(b, (math.cos(a0) * 0.14, math.sin(a0) * 0.14, zz), (math.cos(a1) * 0.14, math.sin(a1) * 0.14, zz), 0.008, BLUE, 4)
    for k in range(4):  # arms to the mast guides
        a = PI / 4 + k * PI / 2
        rod(b, (math.cos(a) * 0.06, math.sin(a) * 0.06, z + 0.02), (math.cos(a) * 0.14, math.sin(a) * 0.14, z + 0.02), 0.01, BLUE, 4)
    for k in range(10):
        a = 2 * PI * k / 10
        ca, sa = math.cos(a), math.sin(a)
        b.box((ca * 0.155, sa * 0.155, z - 0.005), (0.048, 0.034, 0.02), pad, rot_z=a)  # cushion
        b.box((ca * 0.142, sa * 0.142, z + 0.03), (0.046, 0.012, 0.06), pad, rot_z=a)  # back
        b.box((ca * 0.185, sa * 0.185, z - 0.03), (0.04, 0.025, 0.006), STEEL_DARK, rot_z=a)  # foot plate
        rod(b, (ca * 0.17 - sa * 0.02, sa * 0.17 + ca * 0.02, z + 0.04), (ca * 0.17 + sa * 0.02, sa * 0.17 - ca * 0.02, z + 0.04), 0.004, GOLD)  # restraint bar
        rod(b, (ca * 0.17, sa * 0.17, z + 0.04), (ca * 0.16, sa * 0.16, z + 0.0), 0.004, GOLD)
    return b.finish("fair_drop_seats", BUDGET["fair_drop_seats"], 0.25)


def fair_big_top() -> bpy.types.Object:
    """Circus big top (photos: striped fairground tent): 16 striped wall panels with a scalloped valance, a lower roof ring and a
    steeper upper cone of red and cream wedges, a central mast with a gold ball and a pennant, eight guy ropes to stakes, flags on the
    rim, a gabled striped entrance porch with a dark doorway and boarded steps, and a lamp string at the eave. Width 1.0."""
    b = Builder()
    N, wall_h = 16, 0.22
    for k in range(N):
        a0, a1 = 2 * PI * k / N, 2 * PI * (k + 1) / N
        col = RED if k % 2 == 0 else WHITE
        r = 0.5
        hull(b, [(math.cos(a0) * r, math.sin(a0) * r, 0.0), (math.cos(a1) * r, math.sin(a1) * r, 0.0), (math.cos(a0) * 0.51, math.sin(a0) * 0.51, wall_h), (math.cos(a1) * 0.51, math.sin(a1) * 0.51, wall_h), (math.cos(a0) * 0.485, math.sin(a0) * 0.485, 0.0), (math.cos(a1) * 0.485, math.sin(a1) * 0.485, 0.0)], col)
        hull(b, [(math.cos(a0) * 0.51, math.sin(a0) * 0.51, wall_h), (math.cos(a1) * 0.51, math.sin(a1) * 0.51, wall_h), (math.cos(a0) * 0.30, math.sin(a0) * 0.30, wall_h + 0.11), (math.cos(a1) * 0.30, math.sin(a1) * 0.30, wall_h + 0.11), (math.cos(a0) * 0.48, math.sin(a0) * 0.48, wall_h - 0.01), (math.cos(a1) * 0.48, math.sin(a1) * 0.48, wall_h - 0.01)], col)  # lower roof
        hull(b, [(math.cos(a0) * 0.30, math.sin(a0) * 0.30, wall_h + 0.11), (math.cos(a1) * 0.30, math.sin(a1) * 0.30, wall_h + 0.11), (0, 0, wall_h + 0.30), (math.cos(a0) * 0.28, math.sin(a0) * 0.28, wall_h + 0.1), (math.cos(a1) * 0.28, math.sin(a1) * 0.28, wall_h + 0.1)], RED if k % 2 else WHITE)  # upper cone
        tri(b, [(math.cos(a0) * 0.51, math.sin(a0) * 0.51, wall_h - 0.0), (math.cos(a1) * 0.51, math.sin(a1) * 0.51, wall_h), (math.cos((a0 + a1) / 2) * 0.512, math.sin((a0 + a1) / 2) * 0.512, wall_h - 0.035)], GOLD if k % 2 else RED_DARK)  # valance scallop
    b.cylinder((0, 0, wall_h + 0.3), (0, 0, 0.62), 0.008, 0.005, lin("#a8754a"), seg=5)  # mast tip
    bulb(b, (0, 0, 0.625), GOLD, 0.014)
    hull(b, [(0, 0, 0.60), (0.1, 0, 0.585), (0, 0, 0.56), (0, 0.003, 0.60), (0.1, 0.003, 0.585), (0, 0.003, 0.56)], GOLD)  # pennant
    for k in range(8):
        a = 2 * PI * (k + 0.5) / 8
        rod(b, (math.cos(a) * 0.51, math.sin(a) * 0.51, wall_h - 0.02), (math.cos(a) * 0.62, math.sin(a) * 0.62, 0.0), 0.0035, lin("#8a7a62"))  # guy rope
        b.cylinder((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.0), (math.cos(a) * 0.62, math.sin(a) * 0.62, 0.03), 0.006, 0.006, STEEL_DARK, seg=4)
        rod(b, (math.cos(a) * 0.51, math.sin(a) * 0.51, wall_h), (math.cos(a) * 0.51, math.sin(a) * 0.51, wall_h + 0.1), 0.003, STEEL)
        hull(b, [(math.cos(a) * 0.51, math.sin(a) * 0.51, wall_h + 0.1), (math.cos(a) * 0.51 - math.sin(a) * 0.05, math.sin(a) * 0.51 + math.cos(a) * 0.05, wall_h + 0.085), (math.cos(a) * 0.51, math.sin(a) * 0.51, wall_h + 0.07)], [RED, GOLD, BLUE][k % 3])  # flags
    for k in range(32):  # lamps along the eave
        a = 2 * PI * (k + 0.5) / 32
        bulb(b, (math.cos(a) * 0.512, math.sin(a) * 0.512, wall_h - 0.05), BULB, 0.007)
    # porch on the -Y side
    b.box((0.0, -0.545, 0.095), (0.24, 0.12, 0.19), lin("#d8cdb0"))
    hull(b, [(-0.13, -0.60, 0.19), (0.13, -0.60, 0.19), (-0.13, -0.49, 0.19), (0.13, -0.49, 0.19), (0, -0.60, 0.27), (0, -0.49, 0.27)], RED)  # gable
    for k in range(5):
        b.box((-0.1 + k * 0.05, -0.607, 0.09), (0.025, 0.006, 0.17), RED if k % 2 == 0 else WHITE)
    b.box((0.0, -0.607, 0.07), (0.1, 0.008, 0.13), lin("#1c1a1c"))  # doorway
    b.box((0.0, -0.64, 0.012), (0.22, 0.10, 0.024), lin("#8a6a46"))  # boarding
    for x in (-0.11, 0.11):
        rod(b, (x, -0.60, 0.0), (x, -0.60, 0.19), 0.006, lin("#a8754a"), 4)
    return b.finish("fair_big_top", BUDGET["fair_big_top"], 0.25)


FAIR = {
    "fair_gate": fair_gate,
    "fair_ferris_frame": fair_ferris_frame,
    "fair_ferris_wheel": fair_ferris_wheel,
    "fair_ferris_gondola": fair_ferris_gondola,
    "fair_carousel": fair_carousel,
    "fair_coaster": fair_coaster,
    "fair_drop_tower": fair_drop_tower,
    "fair_drop_seats": fair_drop_seats,
    "fair_big_top": fair_big_top,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(FAIR)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = FAIR[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:20s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

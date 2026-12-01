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
from build_ocean import lin  # noqa: E402
from build_village import rbox  # noqa: E402

PI = math.pi
BUDGET = {
    "fair_gate": 2600,
    "fair_ferris_frame": 1800,
    "fair_ferris_wheel": 3400,
    "fair_ferris_gondola": 500,
    "fair_carousel": 3800,
    "fair_coaster": 3800,
    "fair_drop_tower": 2600,
    "fair_drop_seats": 700,
    "fair_big_top": 3000,
}

RED = lin("#c8332b")
WHITE = lin("#ece8dc")
GOLD = lin("#d9a93a")
BLUE = lin("#2d6cdf")
STEEL = lin("#d6d9dc")
DARK = lin("#2a2b2f")


def ring(b: Builder, plane_y: float, cz: float, radius: float, n: int, r: float, color) -> None:
    """A circle in the XZ plane (a wheel rim) of `n` cylinder pieces, centre height `cz`, at y = `plane_y`."""
    for k in range(n):
        a0, a1 = 2 * PI * k / n, 2 * PI * (k + 1) / n
        b.cylinder((math.cos(a0) * radius, plane_y, cz + math.sin(a0) * radius), (math.cos(a1) * radius, plane_y, cz + math.sin(a1) * radius), r, r, color, seg=5)


def fair_gate() -> bpy.types.Object:
    """Entrance arch: two striped towers with conical roofs, a big sign beam, string lights and two ticket booths."""
    b = Builder()
    for sx in (-1, 1):
        x = sx * 0.40
        for k in range(8):
            b.box((x, 0, 0.035 + k * 0.07), (0.12, 0.12, 0.07), RED if k % 2 == 0 else WHITE, bevel=0.004)
        b.cylinder((x, 0, 0.56), (x, 0, 0.78), 0.10, 0.012, GOLD, seg=8)
        b.sphere((x, 0, 0.80), (0.018, 0.018, 0.018), GOLD, seg=6, rings=4)
    b.box((0, 0, 0.50), (0.74, 0.07, 0.20), RED, bevel=0.006)
    b.box((0, -0.04, 0.50), (0.62, 0.012, 0.13), lin("#f2c84b"))  # sign plate
    for i in range(7):  # bulbs on the sign face
        b.sphere((-0.27 + i * 0.09, -0.052, 0.585), (0.012, 0.012, 0.012), lin("#fff3b8"), seg=5, rings=3)
    for i in range(13):  # string lights between the towers, sagging
        t = i / 12
        x = -0.34 + 0.68 * t
        b.sphere((x, -0.01, 0.39 - 0.07 * math.sin(PI * t)), (0.012, 0.012, 0.012), [lin("#ff6a4d"), lin("#ffd24d"), lin("#5dd0ff")][i % 3], seg=5, rings=3)
    for sx in (-1, 1):  # ticket booths
        b.box((sx * 0.30, 0.20, 0.10), (0.16, 0.12, 0.20), WHITE, bevel=0.005)
        b.box((sx * 0.30, 0.20, 0.215), (0.19, 0.15, 0.03), RED)
        b.box((sx * 0.30, 0.134, 0.12), (0.10, 0.012, 0.07), lin("#2a3946"))
    b.box((0, 0.02, 0.01), (0.7, 0.30, 0.02), lin("#b9b2a2"))  # paving
    return b.finish("fair_gate", BUDGET["fair_gate"], 0.25)


def fair_ferris_frame() -> bpy.types.Object:
    """The two A-frames and base rails that carry the wheel's axle. Same x extent (1.0) as the wheel, axle at height 0.5."""
    b = Builder()
    for side in (-1, 1):
        y = side * 0.075
        for sx in (-1, 1):
            b.cylinder((sx * 0.34, y, 0.0), (0, y, 0.5), 0.017, 0.013, STEEL, seg=6)
        b.cylinder((-0.34, y, 0.17), (0.34, y, 0.17), 0.008, 0.008, STEEL, seg=4)
        b.box((0, y, 0.012), (1.0, 0.03, 0.024), RED)  # base rail, flush with the wheel's width
        b.cylinder((0, y, 0.5), (0, y * 1.35, 0.5), 0.03, 0.03, DARK, seg=8)  # hub cap
    b.cylinder((0, -0.075, 0.5), (0, 0.075, 0.5), 0.012, 0.012, DARK, seg=6)  # axle
    b.box((0.30, 0, 0.012), (0.16, 0.2, 0.03), lin("#8a8a86"))  # boarding platform
    for k in range(3):
        b.box((0.40 + k * 0.03, 0, 0.012 + k * 0.01), (0.04, 0.12, 0.012), lin("#76766f"))
    return b.finish("fair_ferris_frame", BUDGET["fair_ferris_frame"], 0.25)


def fair_ferris_wheel() -> bpy.types.Object:
    """The turning part: two rims joined by cross ties, sixteen spokes each side, a hub and twelve lamp points. Diameter 1.0."""
    b = Builder()
    n = 28
    for side in (-1, 1):
        y = side * 0.045
        ring(b, y, 0.5, 0.49, n, 0.008, BLUE)
        ring(b, y, 0.5, 0.31, 18, 0.005, STEEL)
        for k in range(16):
            a = 2 * PI * k / 16
            b.cylinder((0, y, 0.5), (math.cos(a) * 0.49, y, 0.5 + math.sin(a) * 0.49), 0.004, 0.004, WHITE, seg=4)
    for k in range(24):  # cross ties between the two rims
        a = 2 * PI * k / 24
        b.cylinder((math.cos(a) * 0.49, -0.045, 0.5 + math.sin(a) * 0.49), (math.cos(a) * 0.49, 0.045, 0.5 + math.sin(a) * 0.49), 0.004, 0.004, STEEL, seg=4)
    for k in range(12):  # attachment points for the gondolas, and lamps
        a = 2 * PI * k / 12
        b.sphere((math.cos(a) * 0.49, 0, 0.5 + math.sin(a) * 0.49), (0.014, 0.014, 0.014), lin("#ffe9a8"), seg=5, rings=3)
    b.cylinder((0, -0.07, 0.5), (0, 0.07, 0.5), 0.035, 0.035, DARK, seg=10)
    return b.finish("fair_ferris_wheel", BUDGET["fair_ferris_wheel"], 0.15)


def fair_ferris_gondola() -> bpy.types.Object:
    """A hanging gondola: hanger, roof, glazed body with a seat bench inside. White: the instance colour paints it."""
    b = Builder()
    b.cylinder((0, 0, 0.0), (0, 0, 0.05), 0.006, 0.006, DARK, seg=5)
    b.box((0, 0, 0.056), (0.12, 0.10, 0.012), shade(WHITE, 0.8))
    b.box((0, 0, 0.045), (0.11, 0.09, 0.02), WHITE, bevel=0.003)
    b.box((0, 0, 0.0), (0.10, 0.085, 0.07), WHITE, bevel=0.004)
    b.box((0, -0.044, 0.0), (0.08, 0.004, 0.04), lin("#26323c"))
    b.box((0, 0.044, 0.0), (0.08, 0.004, 0.04), lin("#26323c"))
    b.box((0, 0, -0.025), (0.09, 0.075, 0.012), shade(WHITE, 0.7))
    return b.finish("fair_ferris_gondola", BUDGET["fair_ferris_gondola"], 0.2)


def fair_carousel() -> bpy.types.Object:
    """Carousel: striped round canopy on a gold crown, a platform with two rings of horses on brass poles, mirrors and lamps."""
    b = Builder()
    b.cylinder((0, 0, 0.0), (0, 0, 0.045), 0.5, 0.5, shade(WHITE, 0.85), seg=24)
    b.cylinder((0, 0, 0.045), (0, 0, 0.055), 0.5, 0.5, RED, seg=24)
    b.cylinder((0, 0, 0.0), (0, 0, 0.66), 0.07, 0.07, GOLD, seg=10)  # centre column
    horse_cols = [lin("#f3efe6"), lin("#8a5a38"), lin("#d9d4c8"), lin("#4a3326")]
    for rad, count, off in ((0.38, 10, 0.0), (0.22, 7, 0.3)):
        for k in range(count):
            a = 2 * PI * k / count + off
            x, y = math.cos(a) * rad, math.sin(a) * rad
            lift = 0.20 + 0.05 * math.sin(k * 1.7)
            b.cylinder((x, y, 0.055), (x, y, 0.62), 0.007, 0.007, GOLD, seg=4)
            col = horse_cols[k % 4]
            ca, sa = math.cos(a + PI / 2), math.sin(a + PI / 2)
            b.sphere((x, y, 0.30 + lift * 0.3), (0.075, 0.030, 0.038), col, seg=6, rings=4, rot=(0, 0, a + PI / 2))  # body
            b.sphere((x + ca * 0.065, y + sa * 0.065, 0.36 + lift * 0.3), (0.028, 0.022, 0.032), col, seg=5, rings=4)  # head
            b.cylinder((x + ca * 0.045, y + sa * 0.045, 0.31 + lift * 0.3), (x + ca * 0.065, y + sa * 0.065, 0.37 + lift * 0.3), 0.014, 0.012, col, seg=4)  # neck
            for lg in (-1, 1):
                b.cylinder((x - ca * lg * 0.04, y - sa * lg * 0.04, 0.29 + lift * 0.3), (x - ca * lg * 0.04, y - sa * lg * 0.04, 0.24 + lift * 0.3), 0.007, 0.005, col, seg=4)
    b.cylinder((0, 0, 0.66), (0, 0, 0.70), 0.54, 0.54, GOLD, seg=24)  # canopy rim
    for k in range(12):  # striped canopy: alternate wedges of the cone as tilted boxes
        a = 2 * PI * k / 12
        rbox(b, (math.cos(a) * 0.30, math.sin(a) * 0.30, 0.78), (0.46, 0.17, 0.014), RED if k % 2 == 0 else WHITE, rot=(0, math.atan2(0.14, 0.45), a))
    b.cylinder((0, 0, 0.84), (0, 0, 0.93), 0.05, 0.01, GOLD, seg=8)
    b.sphere((0, 0, 0.945), (0.02, 0.02, 0.02), RED, seg=6, rings=4)
    for k in range(12):  # lamps under the rim
        a = 2 * PI * k / 12
        b.sphere((math.cos(a) * 0.52, math.sin(a) * 0.52, 0.64), (0.012, 0.012, 0.012), lin("#fff2b0"), seg=4, rings=3)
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
    """Steel roller coaster: station, a lift hill, a first drop, two camel humps and a banked turn round, on white
    supports, with a red train near the top of the lift."""
    b = Builder()
    ctrl = [(-.42, -.32, .06), (-.2, -.32, .06), (0, -.32, .45), (.15, -.32, .86), (.30, -.30, .40), (.40, -.20, .12), (.43, .0, .32), (.38, .2, .12), (.25, .34, .46), (.05, .38, .14), (-.15, .34, .50), (-.32, .25, .18), (-.43, .05, .34), (-.46, -.15, .12)]
    path = _catmull(ctrl, 6)
    n = len(path)
    for i in range(n):
        p, q = path[i], path[(i + 1) % n]
        dx, dy = q[0] - p[0], q[1] - p[1]
        ln = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / ln * 0.014, dx / ln * 0.014
        for s in (-1, 1):  # the two rails
            b.cylinder((p[0] + s * nx, p[1] + s * ny, p[2]), (q[0] + s * nx, q[1] + s * ny, q[2]), 0.0065, 0.0065, RED, seg=4)
        b.cylinder((p[0], p[1], p[2] - 0.012), (q[0], q[1], q[2] - 0.012), 0.007, 0.007, STEEL, seg=4)  # spine
        if i % 2 == 0:  # ties
            b.cylinder((p[0] + nx, p[1] + ny, p[2]), (p[0] - nx, p[1] - ny, p[2]), 0.004, 0.004, STEEL, seg=4)
        if i % 4 == 0 and p[2] > 0.1:  # supports
            b.cylinder((p[0], p[1], 0.0), (p[0], p[1], p[2] - 0.012), 0.010, 0.010, WHITE, seg=4)
            if p[2] > 0.5:
                b.cylinder((p[0] + 0.03, p[1], 0.0), (p[0], p[1], p[2] * 0.55), 0.006, 0.006, WHITE, seg=4)
    for k in range(3):  # a train of three cars at the top of the lift
        t = path[(3 * 6 - 2 + k) % n]
        b.box((t[0], t[1], t[2] + 0.02), (0.05, 0.035, 0.03), RED if k else GOLD, bevel=0.004)
    b.box((-0.30, -0.32, 0.02), (0.22, 0.10, 0.04), lin("#9a9a94"))  # station platform
    b.box((-0.30, -0.32, 0.10), (0.24, 0.12, 0.03), RED)  # station roof
    return b.finish("fair_coaster", BUDGET["fair_coaster"], 0.2)


def fair_drop_tower() -> bpy.types.Object:
    """Drop tower: a lattice mast with horizontal ties, a lit top
    cap (the seat ring is its own model, `fair_drop_seats`, so it can ride the mast) and a mast light. Width 0.30, height 2.0."""
    b = Builder()
    b.cylinder((0, 0, 0.0), (0, 0, 0.03), 0.17, 0.17, lin("#8a8a86"), seg=12)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cylinder((sx * 0.07, sy * 0.07, 0.03), (sx * 0.05, sy * 0.05, 1.9), 0.012, 0.009, RED if sx * sy > 0 else WHITE, seg=5)
    for k in range(1, 38):
        z = 0.03 + k * 0.05
        w = 0.07 - 0.02 * z / 1.9
        b.box((0, 0, z), (2 * w + 0.01, 2 * w + 0.01, 0.006), STEEL)
        if k % 2 == 0:
            for s in (-1, 1):
                b.cylinder((-w, s * w, z - 0.05), (w, s * w, z), 0.004, 0.004, STEEL, seg=4)
                b.cylinder((s * w, -w, z - 0.05), (s * w, w, z), 0.004, 0.004, STEEL, seg=4)
    b.cylinder((0, 0, 1.90), (0, 0, 1.97), 0.09, 0.07, RED, seg=8)
    for k in range(3):
        b.sphere((0, 0, 1.99 + k * 0.012), (0.016, 0.016, 0.01), lin("#ffcf4d"), seg=5, rings=3)
    b.cylinder((0, 0, 2.0), (0, 0, 2.1), 0.006, 0.003, STEEL, seg=4)
    b.sphere((0, 0, 2.105), (0.011, 0.011, 0.011), lin("#ff3b30"), seg=5, rings=3)
    return b.finish("fair_drop_tower", BUDGET["fair_drop_tower"], 0.25)


def fair_drop_seats() -> bpy.types.Object:
    """The moving part of the drop tower: a ring of ten outward-facing seats with restraint bars, modelled at its low
    position (z = 1.25 in the tower frame, the tower model keeps the mast); the engine lifts and drops it along the mast."""
    b = Builder()
    z = 1.25
    b.cylinder((0, 0, z), (0, 0, z + 0.05), 0.15, 0.15, BLUE, seg=16)  # seat ring
    for k in range(10):
        a = 2 * PI * k / 10
        b.box((math.cos(a) * 0.145, math.sin(a) * 0.145, z - 0.02), (0.045, 0.03, 0.06), GOLD, rot_z=a)
        b.cylinder((math.cos(a) * 0.145, math.sin(a) * 0.145, z - 0.03), (math.cos(a) * 0.145, math.sin(a) * 0.145, z + 0.1), 0.004, 0.004, DARK, seg=4)
    return b.finish("fair_drop_seats", BUDGET["fair_drop_seats"], 0.25)


def fair_big_top() -> bpy.types.Object:
    """Circus big top: striped walls, a two-level striped roof with a pennant on the central mast and flags on the rim, an
    entrance with a dark doorway and a wooden boarding."""
    b = Builder()
    wall_h = 0.22
    for k in range(16):
        a = 2 * PI * k / 16
        b.box((math.cos(a) * 0.49, math.sin(a) * 0.49, wall_h / 2), (0.01 + 0.2, 0.02, wall_h), RED if k % 2 == 0 else WHITE, rot_z=a + PI / 2)
    for k in range(16):  # lower roof ring
        a = 2 * PI * k / 16
        rbox(b, (math.cos(a) * 0.40, math.sin(a) * 0.40, wall_h + 0.05), (0.26, 0.21, 0.012), RED if k % 2 == 0 else WHITE, rot=(0, math.atan2(0.10, 0.2), a))
    for k in range(16):  # upper cone
        a = 2 * PI * k / 16
        rbox(b, (math.cos(a) * 0.20, math.sin(a) * 0.20, wall_h + 0.22), (0.40, 0.13, 0.012), RED if k % 2 == 1 else WHITE, rot=(0, math.atan2(0.24, 0.3), a))
    b.cylinder((0, 0, 0.5), (0, 0, 0.74), 0.012, 0.006, lin("#a8754a"), seg=5)
    rbox(b, (0.05, 0, 0.72), (0.11, 0.004, 0.06), GOLD, rot=(0, 0, 0))  # pennant
    for k in range(8):  # flags on the rim of the lower roof
        a = 2 * PI * (k + 0.5) / 8
        b.cylinder((math.cos(a) * 0.5, math.sin(a) * 0.5, wall_h), (math.cos(a) * 0.5, math.sin(a) * 0.5, wall_h + 0.11), 0.004, 0.004, STEEL, seg=4)
        b.box((math.cos(a) * 0.5, math.sin(a) * 0.5, wall_h + 0.10), (0.04, 0.004, 0.025), [RED, GOLD, BLUE][k % 3], rot_z=a)
    b.box((0.0, -0.505, 0.10), (0.14, 0.025, 0.2), lin("#1c1a1c"))  # doorway
    b.box((0.0, -0.53, 0.012), (0.2, 0.10, 0.024), lin("#8a6a46"))  # boarding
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

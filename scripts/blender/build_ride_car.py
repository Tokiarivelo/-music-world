"""Build the car of the ride view headlessly with Blender (bpy 5): an open two-seat roadster, top down, with a full cockpit.

    ~/.venvs/bpy/bin/python scripts/blender/build_ride_car.py [--out apps/web/public/models]

The ride view (V01, phase R7.3) puts the passenger in the driver's seat of one street car. A closed car shows only its
outer shell, which is invisible from inside, so the driver saw neither the wheel, the dashboard nor the seats. This car is
open: the cabin is a real tub (floor, door cards, firewall, rear bulkhead, tunnel) with the dashboard, the gauges, the
steering wheel, two bucket seats, the gear lever, pedals, the windscreen frame, mirrors and the roll hoops.

Read from photos for proportions and colours only (docs/reference/vehicles/convertible and interior_car, Wikimedia Commons,
git-ignored, licences in their sources.json): a Mazda MX-5 ND / 1967 Mustang convertible style roadster, 3.95 x 1.74 m,
wheelbase 2.31 m, belt 0.86 m, windscreen top 1.2 m; deep red paint, black dashboard and tunnel, tan leather seats
(Jaguar F-Type photo), black hood folded behind the seats (BMW E30 Baur photo), cream dials, alloy wheels.

Metres, nose toward -Y, ground at z = 0, left-hand drive: the driver sits at x = +0.36 (left, looking toward -Y),
eye 1.1 m above the road, 0.35 m behind the middle of the car (`DRIVER_EYE` below, read by `xr/views/ride-cockpit.ts`).
One mesh, raw vertex colours (the app draws it with its own material, not the instanced car shader).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
import bmesh  # noqa: E402
from build_cars import Car, body_faces, interp  # noqa: E402,F401
from build_models import Builder, add_faces, bpy  # noqa: E402
from build_ocean import ell, lin  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

NAME = "ride_roadster"
BUDGET = 11000
DRIVER_EYE = (0.36, 0.35, 1.1)  # x (left), y (behind the middle), z (up); keep in step with ride-cockpit.ts

RED = lin("#a3141c")
RED_DARK = lin("#7a0f15")
TRIM = lin("#26272b")
CARPET = lin("#3a3c42")
DASH = lin("#33353b")
DASH_SOFT = lin("#474a52")
LEATHER = lin("#a2653b")
LEATHER_DARK = lin("#7c4a2a")
STITCH = lin("#d8c3a0")
DIAL = lin("#ece6d2")
NEEDLE = lin("#d6382c")
ALLOY = lin("#c3c8ce")
CHROME = lin("#e2e5ea")
TYRE = lin("#141414")
HOOD = lin("#202124")
HEAD = lin("#f3f0e4")
TAIL = lin("#b3141c")
AMBER = lin("#e08a2a")
GLASS = lin("#3a4c5a")

L = 3.95
Y0 = -L / 2
CAB0, CAB1 = 1.52, 2.8  # the cockpit opening, metres from the nose
HALF_IN = 0.7  # inner half width of the tub
BELT = 0.86


def u(y: float) -> float:
    return y - Y0


def yy(uu: float) -> float:
    return Y0 + uu


def tilt(b: Builder, verts, centre, angle: float, axis: str = "X") -> None:
    bmesh.ops.transform(b.bm, matrix=Matrix.Translation(centre) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-Vector(centre)), verts=verts)


def body(b: Builder) -> Car:
    """The lofted shell, then the top faces over the cockpit cut away (top down)."""
    car = Car(dict(
        L=L, W=1.74, fo=0.84, wb=2.31, r=0.31, arch=0.37, tumble=0.0, bulge=1.01,
        top=[(0.0, 0.52), (0.12, 0.68), (0.5, 0.78), (1.5, 0.89), (3.4, 0.9), (3.8, 0.86), (3.95, 0.66)],
        belt=[(0.0, 0.5), (0.12, 0.65), (0.5, 0.75), (1.5, 0.855), (3.4, 0.865), (3.8, 0.83), (3.95, 0.63)],
        bottom=[(0.0, 0.26), (0.35, 0.16), (3.6, 0.16), (3.95, 0.3)],
        ws=(0, 0), rear=(9, 9), plan_front=4.0, plan_rear=5.0,
    ))

    def classify(c, n):
        z0 = car.bottom(c.y)
        if c.z < z0 + 0.09 and abs(n.x) > 0.35:
            return TRIM
        if abs(n.x) > 0.6 and abs(c.z - (car.belt(c.y) - 0.16)) < 0.012:
            return RED_DARK  # the crease along the flank
        return RED

    faces = []
    for coords, col in body_faces(car, classify):
        cx = sum(p[0] for p in coords) / len(coords)
        cy = sum(p[1] for p in coords) / len(coords)
        cz = sum(p[2] for p in coords) / len(coords)
        if CAB0 < u(cy) < CAB1 and abs(cx) < HALF_IN + 0.02 and cz > BELT - 0.06:
            continue  # the open cockpit
        faces.append((coords, col))
    add_faces(b, faces)
    return car


def wheel(b: Builder, x: float, y: float) -> None:
    r, w = 0.31, 0.21
    side = 1 if x > 0 else -1
    b.cylinder((x - w / 2, y, r), (x + w / 2, y, r), r, r, TYRE, seg=22)
    face = x + side * (w / 2 + 0.004)
    b.cylinder((face - side * 0.02, y, r), (face, y, r), r * 0.7, r * 0.68, ALLOY, seg=20)
    b.cylinder((face - side * 0.021, y, r), (face - side * 0.019, y, r), r * 0.62, r * 0.62, TRIM, seg=18)
    for k in range(5):
        a = k * 2 * math.pi / 5
        p0 = (face + side * 0.004, y + r * 0.12 * math.cos(a), r + r * 0.12 * math.sin(a))
        p1 = (face - side * 0.006, y + r * 0.64 * math.cos(a), r + r * 0.64 * math.sin(a))
        b.cylinder(p0, p1, r * 0.09, r * 0.07, ALLOY, seg=4)
    b.cylinder((face, y, r), (face + side * 0.012, y, r), r * 0.14, r * 0.12, CHROME, seg=10)
    b.cylinder((x - side * 0.25, y, r), (x + side * 0.05, y, r), 0.37, 0.37, TRIM, seg=18)  # the dark arch liner


def tub(b: Builder) -> None:
    """Floor, door cards, firewall, rear bulkhead and tunnel: the faces the driver sees, pointing into the cabin."""
    y0, y1 = yy(CAB0), yy(CAB1)
    cy, ly = (y0 + y1) / 2, y1 - y0
    b.box((0, cy, 0.24), (2 * HALF_IN, ly, 0.06), CARPET)  # the floor
    for s in (-1, 1):
        b.box((s * (HALF_IN + 0.03), cy, 0.55), (0.06, ly, 0.62), DASH_SOFT)  # the door card
        b.box((s * (HALF_IN - 0.005), cy, BELT - 0.015), (0.08, ly, 0.035), RED)  # the painted top of the door
        b.box((s * (HALF_IN - 0.03), cy + 0.1, 0.66), (0.06, 0.4, 0.04), LEATHER_DARK)  # the armrest
        b.box((s * (HALF_IN - 0.012), cy - 0.25, 0.73), (0.02, 0.1, 0.03), CHROME)  # the door pull
        b.box((s * (HALF_IN - 0.01), cy, 0.38), (0.02, ly * 0.9, 0.12), lin("#323338"))  # the speaker panel
        b.cylinder((s * (HALF_IN - 0.02), cy - 0.3, 0.4), (s * (HALF_IN - 0.025), cy - 0.3, 0.4), 0.06, 0.06, lin("#444650"), seg=12)  # speaker
    b.box((0, y0 - 0.03, 0.5), (2 * HALF_IN + 0.12, 0.06, 0.6), CARPET)  # the firewall under the dashboard
    b.box((0, y1 + 0.03, 0.55), (2 * HALF_IN + 0.12, 0.06, 0.7), CARPET)  # the rear bulkhead
    b.box((0, cy - 0.05, 0.36), (0.26, ly - 0.2, 0.2), DASH)  # the transmission tunnel
    b.box((0, cy + 0.25, 0.48), (0.22, 0.45, 0.06), DASH_SOFT)  # the console with the cup holders
    for dy in (0.15, 0.27):
        b.cylinder((0.0, cy + dy, 0.512), (0.0, cy + dy, 0.5), 0.04, 0.04, TRIM, seg=10)


def dashboard(b: Builder) -> None:
    y0 = yy(CAB0)
    x_d = DRIVER_EYE[0]
    # the dash: a soft top rolling toward the driver, a lower panel, a glovebox on the passenger side
    hull_pts = [(sx * (HALF_IN + 0.04), y, z) for sx in (-1, 1) for y, z in ((y0 - 0.12, 0.56), (y0 - 0.12, 0.88), (y0 + 0.2, 0.86), (y0 + 0.3, 0.78), (y0 + 0.26, 0.58))]
    verts = [b.bm.verts.new(p) for p in hull_pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    b._paint([g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)], DASH)
    b.box((0, y0 + 0.24, 0.84), (2 * HALF_IN, 0.06, 0.02), DASH_SOFT)  # the padded lip
    for k in range(3):
        b.box((-0.06 + k * 0.06, y0 + 0.31, 0.7), (0.05, 0.02, 0.04), TRIM)  # centre vents
    b.box((0, y0 + 0.315, 0.62), (0.22, 0.02, 0.1), lin("#2f3a46"))  # the radio / screen
    b.box((0, y0 + 0.32, 0.62), (0.2, 0.01, 0.08), lin("#3d6d8f"))
    b.box((-0.42, y0 + 0.3, 0.66), (0.4, 0.02, 0.14), DASH_SOFT)  # the glovebox
    b.box((-0.42, y0 + 0.31, 0.7), (0.1, 0.02, 0.015), CHROME)
    b.box((-0.62, y0 + 0.3, 0.76), (0.08, 0.03, 0.06), TRIM)  # side vents
    b.box((0.62, y0 + 0.3, 0.76), (0.08, 0.03, 0.06), TRIM)
    # the binnacle in front of the driver with two big dials and two small
    b.box((x_d, y0 + 0.2, 0.86), (0.42, 0.18, 0.08), DASH)  # its hood
    b.box((x_d, y0 + 0.24, 0.79), (0.4, 0.04, 0.12), TRIM)  # its face
    for dx, rad in ((-0.1, 0.06), (0.1, 0.06), (-0.2, 0.028), (0.2, 0.028)):
        b.cylinder((x_d + dx, y0 + 0.262, 0.79), (x_d + dx, y0 + 0.27, 0.79), rad, rad, DIAL, seg=16)
        b.box((x_d + dx + rad * 0.3, y0 + 0.272, 0.79 + rad * 0.3), (rad * 0.9, 0.004, 0.006), NEEDLE)
        b.cylinder((x_d + dx, y0 + 0.258, 0.79), (x_d + dx, y0 + 0.266, 0.79), rad + 0.006, rad + 0.006, CHROME, seg=16)
    # the steering wheel: a rim, three spokes, a hub with the badge, the column into the dash
    wy, wz = y0 + 0.47, 0.76
    verts = b.torus((x_d, wy, wz), 0.185, 0.017, TRIM, axis="Y", seg=28, ring=6)
    hub = b.cylinder((x_d, wy - 0.02, wz), (x_d, wy + 0.03, wz), 0.06, 0.055, DASH_SOFT, seg=12)
    spokes = []
    for a in (0.0, math.pi, -math.pi / 2):
        spokes += b.box((x_d + 0.09 * math.cos(a), wy, wz + 0.09 * math.sin(a)), (0.18 if a in (0.0, math.pi) else 0.04, 0.02, 0.04 if a in (0.0, math.pi) else 0.18), lin("#55585f"))
    badge = b.cylinder((x_d, wy + 0.03, wz), (x_d, wy + 0.035, wz), 0.022, 0.022, CHROME, seg=10)
    tilt(b, list(verts) + list(hub or []) + spokes + list(badge or []), (x_d, wy, wz), -0.38)  # leaning back toward the driver
    b.cylinder((x_d, wy - 0.02, wz - 0.01), (x_d, y0 + 0.15, 0.68), 0.035, 0.045, DASH_SOFT, seg=10)  # the column
    b.box((x_d + 0.1, wy - 0.1, wz - 0.04), (0.08, 0.02, 0.015), TRIM)  # stalks
    b.box((x_d - 0.1, wy - 0.1, wz - 0.04), (0.08, 0.02, 0.015), TRIM)
    for dx in (-0.1, 0.0, 0.1):
        b.box((x_d + dx - 0.02, y0 + 0.12, 0.33), (0.07, 0.03, 0.1), CHROME)  # pedals


def seats(b: Builder) -> None:
    y_s = DRIVER_EYE[1]
    for s in (-1, 1):
        x = s * DRIVER_EYE[0]
        b.box((x, y_s - 0.05, 0.36), (0.5, 0.52, 0.12), LEATHER)  # the cushion
        for e in (-1, 1):
            b.box((x + e * 0.22, y_s - 0.05, 0.42), (0.07, 0.5, 0.1), LEATHER_DARK)  # its side bolsters
        back = []
        back += b.box((x, y_s + 0.24, 0.66), (0.5, 0.11, 0.56), LEATHER)
        for e in (-1, 1):
            back += b.box((x + e * 0.22, y_s + 0.22, 0.66), (0.08, 0.15, 0.52), LEATHER_DARK)
        for k in range(4):
            back += b.box((x, y_s + 0.183, 0.48 + k * 0.1), (0.36, 0.006, 0.008), STITCH)  # quilted lines
        back += b.box((x, y_s + 0.26, 1.03), (0.28, 0.1, 0.17), LEATHER)  # the headrest
        tilt(b, back, (x, y_s + 0.24, 0.4), -0.2)  # reclined
        b.box((x, y_s - 0.05, 0.27), (0.4, 0.4, 0.06), TRIM)  # the runners
    b.cylinder((0.0, y_s - 0.25, 0.46), (0.0, y_s - 0.2, 0.6), 0.012, 0.012, CHROME, seg=6)  # the gear lever
    ell(b, (0.0, y_s - 0.2, 0.62), (0.03, 0.03, 0.03), TRIM, seg=10, rings=6)
    b.box((0.0, y_s - 0.25, 0.465), (0.1, 0.12, 0.02), TRIM)  # its boot
    b.box((0.08, y_s + 0.02, 0.48), (0.03, 0.22, 0.03), TRIM)  # the handbrake


def windscreen(b: Builder) -> None:
    yb, zb = yy(CAB0) - 0.12, BELT + 0.02
    yt, zt = yy(CAB0) + 0.14, 1.27
    for s in (-1, 1):
        b.cylinder((s * 0.72, yb, zb), (s * 0.66, yt, zt), 0.028, 0.024, TRIM, seg=8)  # the A pillar
        b.box((s * 0.82, yb + 0.25, BELT + 0.07), (0.05, 0.03, 0.06), TRIM)  # the mirror arm
        b.box((s * 0.9, yb + 0.24, BELT + 0.1), (0.16, 0.05, 0.1), RED)  # the mirror housing
        b.box((s * 0.9, yb + 0.27, BELT + 0.1), (0.14, 0.01, 0.08), GLASS)  # its glass, facing the driver
    b.cylinder((-0.66, yt, zt), (0.66, yt, zt), 0.026, 0.026, TRIM, seg=8)  # the header
    b.box((0, yb, zb), (1.44, 0.05, 0.03), TRIM)  # the scuttle
    b.box((0.0, yt + 0.04, zt - 0.06), (0.22, 0.02, 0.06), TRIM)  # the rear-view mirror
    b.box((0.0, yt + 0.051, zt - 0.06), (0.2, 0.004, 0.05), GLASS)
    b.box((0.0, yt + 0.02, zt - 0.02), (0.02, 0.03, 0.05), TRIM)
    for x in (-0.35, 0.3):
        b.box((x, yb - 0.08, zb - 0.01), (0.5, 0.02, 0.012), TRIM)  # wipers lying on the scuttle


def rear(b: Builder) -> None:
    y1 = yy(CAB1)
    for s in (-1, 1):  # the roll hoops behind the headrests
        x = s * DRIVER_EYE[0]
        b.cylinder((x - 0.2, y1 + 0.04, BELT), (x - 0.18, y1 + 0.06, 1.12), 0.022, 0.022, CHROME, seg=8)
        b.cylinder((x + 0.2, y1 + 0.04, BELT), (x + 0.18, y1 + 0.06, 1.12), 0.022, 0.022, CHROME, seg=8)
        b.cylinder((x - 0.18, y1 + 0.06, 1.12), (x + 0.18, y1 + 0.06, 1.12), 0.022, 0.022, CHROME, seg=8)
    b.box((0, y1 + 0.25, BELT + 0.06), (1.38, 0.4, 0.1), HOOD)  # the folded hood
    b.box((0, y1 + 0.25, BELT + 0.115), (1.3, 0.34, 0.02), lin("#2b2c30"))


def lamps(b: Builder, car: Car) -> None:
    for s in (-1, 1):
        yf = car.nose_y(0.55) + 0.06
        ell(b, (s * 0.55, yf, 0.66), (0.17, 0.07, 0.06), TRIM, seg=12, rings=6)
        ell(b, (s * 0.55, yf - 0.02, 0.66), (0.15, 0.06, 0.05), HEAD, seg=12, rings=6)
        ell(b, (s * 0.72, yf + 0.04, 0.62), (0.04, 0.05, 0.03), AMBER, seg=8, rings=4)
        yr = car.tail_y(0.55) - 0.06
        ell(b, (s * 0.56, yr, 0.74), (0.2, 0.08, 0.05), TAIL, seg=12, rings=6)
    y = car.nose_y(0.3)
    b.box((0, y + 0.03, 0.42), (0.9, 0.06, 0.18), TRIM, bevel=0.02)  # the grille
    b.box((0, y + 0.0, 0.44), (0.2, 0.02, 0.06), CHROME)  # the badge
    b.box((0, car.tail_y(0.3) - 0.01, 0.5), (0.52, 0.02, 0.11), lin("#eee6cf"))  # the plate
    b.cylinder((0.4, car.tail_y(0.4) - 0.02, 0.27), (0.4, car.tail_y(0.4) + 0.05, 0.27), 0.04, 0.04, CHROME, seg=10)


def ride_roadster() -> bpy.types.Object:
    b = Builder()
    car = body(b)
    for wy in car.wheels_y:
        for s in (-1, 1):
            wheel(b, s * (car.hw(wy) - 0.12), wy)
    tub(b)
    dashboard(b)
    seats(b)
    windscreen(b)
    rear(b)
    lamps(b, car)
    return b.finish(NAME, BUDGET, 0.22)


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = ride_roadster()
    obj.name = NAME
    tris, size = bm.export(obj, args.out)
    print(f"{NAME} {tris} triangles {size / 1024:.1f} KB {'ok' if tris <= BUDGET else 'OVER BUDGET'}")
    return 0 if tris <= BUDGET else 1


if __name__ == "__main__":
    raise SystemExit(main())

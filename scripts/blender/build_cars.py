"""Build realistic city cars headlessly with Blender (bpy 5), from side-profile photographs of real cars
(`docs/reference/05_car/real`, Wikimedia Commons, read for proportions and colours only).

    ~/.venvs/bpy/bin/python scripts/blender/build_cars.py [--out apps/web/public/models] [--only car_sedan]

Models (all in metres, nose toward -Y, ground at z = 0, then scaled like the other cars):
- `car`       five-door compact hatchback (Volkswagen Golf VII): 4.26 x 1.80 x 1.45 m, wheelbase 2.62 m.
- `car_sedan` four-door saloon (Toyota Corolla E210): 4.63 x 1.78 x 1.43 m, wheelbase 2.70 m, fastback roof, short boot.
- `car_suv`   compact SUV (Toyota RAV4 XA50): 4.60 x 1.86 x 1.69 m, wheelbase 2.69 m, high bonnet, black arch cladding, roof rails.
- `car_city`  three-door city car (Fiat 500, 2007): 3.55 x 1.63 x 1.49 m, wheelbase 2.30 m, round nose, tall cabin.

The body is a loft through about sixty sections computed from the car's profile functions (roof line, belt line, plan
width, sill and the wheel arches cut round each wheel), so the silhouette follows the photo. Colours are a contract with
the runtime car shader (`apps/web/src/xr/shapes/polished-materials.ts`, `CAR_SHADER`):
  magenta `#ff00ff` body paint (the instance gives the real colour: white, black, silver, red, blue...),
  dark blue-black glass, near-black rubber and plastic, light grey alloy and chrome,
  pure yellow `#ffff00` headlamps and pure red `#ff0000` tail lamps (both glow).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, add_faces  # noqa: E402
from build_ocean import lin  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Vector  # noqa: E402

PI = math.pi
CAR_SCALE = 0.45  # the same as `build_models.CAR_SCALE`: the app fits the model to the car footprint anyway
BUDGET = {"car": 10800, "car_sedan": 10800, "car_suv": 10800, "car_city": 10800}  # the asset test caps a model at 10800

PAINT = lin("#ff00ff")
GLASS = lin("#0e141c")
TRIM = lin("#1b1c1f")
TYRE = lin("#111111")
ALLOY = lin("#c9cdd3")
CHROME = lin("#dfe3e8")
HEAD = lin("#ffff00")
TAIL = lin("#ff0000")
AMBER = lin("#ff8a1a")
PLATE = lin("#eee6cf")
INK = lin("#26282c")
DISC = lin("#3a3b3e")


def interp(points, y: float) -> float:
    """Smooth (cosine) interpolation of a list of (y, value) key points, sorted by y."""
    if y <= points[0][0]:
        return points[0][1]
    for (y0, v0), (y1, v1) in zip(points, points[1:]):
        if y <= y1:
            t = (y - y0) / max(1e-6, y1 - y0)
            t = 0.5 - 0.5 * math.cos(PI * t)
            return v0 + (v1 - v0) * t
    return points[-1][1]


class Car:
    """Profile functions of a car. Key points are (distance from the nose in metres, height in metres)."""

    def __init__(self, s: dict):
        self.s = s
        self.L, self.W = s["L"], s["W"]
        self.y0 = -self.L / 2
        self.wheels_y = [self.y0 + s["fo"], self.y0 + s["fo"] + s["wb"]]

    def u(self, y: float) -> float:
        return y - self.y0

    def top(self, y: float) -> float:
        return interp(self.s["top"], self.u(y))

    def belt(self, y: float) -> float:
        return min(interp(self.s["belt"], self.u(y)), self.top(y) - 0.03)

    def hw(self, y: float) -> float:
        t = min(1.0, abs((self.u(y) - self.L / 2) / (self.L / 2)))
        p = self.s.get("plan", 5.0)
        front = self.u(y) < self.L / 2
        p = self.s.get("plan_front", p) if front else self.s.get("plan_rear", p)
        return self.W / 2 * max(0.0, 1 - t ** p) ** (1 / p)

    def bottom(self, y: float) -> float:
        u = self.u(y)
        z = interp(self.s["bottom"], u)
        r, ra = self.s["r"], self.s["arch"]
        for wy in self.wheels_y:
            d = abs(y - wy)
            if d < ra:
                z = max(z, r + math.sqrt(ra * ra - d * d))
        return min(z, self.belt(y) - 0.05)

    def ring(self, y: float):
        hw = max(self.hw(y), 0.02)
        z0, zb, zt = self.bottom(y), self.belt(y), self.top(y)
        tumble = self.s.get("tumble", 0.16)
        glass_h = zt - zb
        rw = max(0.02, hw - tumble * min(1.0, glass_h / 0.3) - 0.04)  # glass top half-width (tumblehome)
        mid = (z0 + zb) / 2
        bulge = self.s.get("bulge", 1.012)
        right = [
            (0.0, z0),
            (hw * 0.82, z0),
            (hw * 0.95, z0 + 0.035),
            (hw * 0.995, z0 + min(0.12, (zb - z0) * 0.3)),
            (hw * bulge, mid - 0.02),
            (hw * 0.985, mid + (zb - mid) * 0.45),
            (hw * 1.004, zb - min(0.11, (zb - z0) * 0.22)),  # shoulder crease (the character line of the door)
            (hw * 0.972, zb - min(0.045, (zb - z0) * 0.1)),
            (hw * 0.958, zb),
            (hw * 0.955, zb + 0.012),
            (rw + 0.55 * (hw * 0.955 - rw), zb + 0.45 * glass_h),
            (rw + 0.08 * (hw - rw), zt - 0.12 * glass_h),
            (rw * 0.93, zt - 0.03),
            (rw * 0.55, zt - 0.006),
            (0.0, zt),
        ]
        left = [(-x, z) for x, z in reversed(right[1:-1])]
        return [(x, y, z) for x, z in right + left]

    def stations(self, n: int = 88):
        # Denser at the nose and the tail, where the shape turns fastest.
        ys = []
        for i in range(n):
            t = i / (n - 1)
            ys.append(self.y0 + self.L * (0.5 - 0.5 * math.cos(PI * t)))
        return ys

    def nose_y(self, x: float) -> float:
        """Distance along y of the body surface at half-width x, at the front (first station that is wide enough)."""
        for y in self.stations(200):
            if self.hw(y) >= abs(x):
                return y
        return self.y0

    def tail_y(self, x: float) -> float:
        for y in reversed(self.stations(200)):
            if self.hw(y) >= abs(x):
                return y
        return -self.y0


def body_faces(car: Car, classify):
    """The lofted body as (coords, colour) faces, closed at both ends."""
    rings = [car.ring(y) for y in car.stations()]
    n = len(rings[0])
    faces = []
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            quad = [r0[i], r0[j], r1[j], r1[i]]
            faces.append(quad)
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        c = (0.0, ring[0][1], sum(p[2] for p in ring) / n)
        for i in range(n):
            j = (i + 1) % n
            faces.append([ring[j], ring[i], c] if flip else [ring[i], ring[j], c])
    out = []
    for f in faces:
        c = Vector([sum(p[k] for p in f) / len(f) for k in range(3)])
        a, b2, c2 = Vector(f[0]), Vector(f[1]), Vector(f[2])
        nrm = (b2 - a).cross(c2 - a)
        nrm = nrm.normalized() if nrm.length > 1e-9 else Vector((0, 0, 1))
        if nrm.dot(Vector((c.x, 0, c.z - 0.6))) < 0:  # outward (the loft winding is not guaranteed)
            nrm = -nrm
        out.append((f, classify(c, nrm)))
    return out


def standard_classify(car: Car):
    s = car.s
    ws0, ws1 = car.y0 + s["ws"][0], car.y0 + s["ws"][1]  # windscreen: base and top
    rg0, rg1 = car.y0 + s["rear"][0], car.y0 + s["rear"][1]  # rear glass: top and base
    pillars = [(car.y0 + c, w, col) for c, w, col in s.get("pillars", [])]
    cladding = s.get("cladding", 0.0)

    def classify(c, n):
        y = c.y
        zb, zt, z0 = car.belt(y), car.top(y), car.bottom(y)
        for wy in car.wheels_y:  # the folded edge of the wing round each arch
            d = math.hypot(y - wy, c.z - car.s["r"])
            if car.s["arch"] - 0.012 < d < car.s["arch"] + 0.03 and c.z > car.s["r"] - 0.02 and abs(n.x) > 0.3:
                return TRIM
        if c.z < z0 + 0.1 + cladding and abs(n.x) > 0.35:
            return TRIM  # sill (and the plastic cladding of an SUV)
        if cladding and c.z < z0 + 0.06 and c.z < 0.75:
            return TRIM
        if c.z <= zb + 0.004:
            return PAINT
        if c.z < zb + 0.022 and abs(n.x) > 0.5:
            return TRIM  # window seal along the belt line
        side = abs(n.x) > 0.45
        if n.z > 0.86 and ws1 < y < rg0:
            return PAINT  # roof
        if ws0 <= y <= ws1 and not side and c.z > zb + 0.03:
            return GLASS  # windscreen
        if rg0 <= y <= rg1 and not side and c.z > zb + 0.03:
            return GLASS  # rear window
        if side:
            h = min(1.0, max(0.0, (c.z - zb) / max(0.05, zt - zb)))
            a_line = ws0 + (ws1 - ws0) * h
            if y < a_line + 0.04:
                # A pillar: a thin painted strip along the raked windscreen edge; ahead of it the glass wraps round the corner
                return GLASS if (y < a_line - 0.05 and y > ws0) else PAINT
            c_line = rg1 - (rg1 - rg0) * h
            if y > c_line - 0.05:
                return GLASS if (y > c_line + 0.05 and y < rg1) else PAINT  # C pillar strip, rear glass wrap
            for pc, pw, col in pillars:
                if abs(y - pc) < pw / 2:
                    return col
            if c.z > zt - 0.045:
                return PAINT  # roof edge over the doors
            return GLASS
        return PAINT

    return classify


def wheel(b: Builder, x: float, y: float, r: float, width: float, style: str) -> None:
    """Tyre with a rounded sidewall, a brake disc and caliper behind the rim, an alloy rim of `style` spokes, centre cap."""
    side = 1 if x > 0 else -1
    z = r
    hw = width / 2
    b.cylinder((x - hw * 0.8, y, z), (x + hw * 0.8, y, z), r, r, TYRE, seg=18)  # tread
    for s_ in (-1, 1):  # rounded shoulders and sidewalls
        b.cylinder((x + s_ * hw * 0.8, y, z), (x + s_ * hw, y, z), r * 0.985, r * 0.9, TYRE, seg=18)
    b.cylinder((x + side * hw, y, z), (x + side * (hw + 0.004), y, z), r * 0.9, r * 0.74, TYRE, seg=18)  # bead
    b.cylinder((x - side * hw * 0.2, y, z), (x + side * hw * 0.6, y, z), r * 0.5, r * 0.5, DISC, seg=16)  # brake disc
    b.box((x + side * hw * 0.55, y + r * 0.2, z + r * 0.28), (0.05, 0.1, 0.08), lin("#8a1c1c") if style == "sport" else DISC)  # caliper
    face = x + side * (hw + 0.006)
    b.cylinder((face - side * 0.03, y, z), (face, y, z), r * 0.74, r * 0.72, ALLOY, seg=18)  # rim lip
    b.cylinder((face - side * 0.031, y, z), (face - side * 0.029, y, z), r * 0.7, r * 0.7, TRIM, seg=20)  # dark rim well between spokes
    n = 10 if style in ("sport", "ten") else 5
    for k in range(n):
        a = k * 2 * PI / n
        w = r * (0.05 if n == 10 else 0.11)
        p0 = (face + side * 0.006, y + r * 0.14 * math.cos(a), z + r * 0.14 * math.sin(a))
        p1 = (face - side * 0.004, y + r * 0.7 * math.cos(a), z + r * 0.7 * math.sin(a))
        b.cylinder(p0, p1, w, w * 0.8, ALLOY, seg=4)
    b.cylinder((face, y, z), (face + side * 0.012, y, z), r * 0.16, r * 0.14, ALLOY, seg=12)  # hub
    b.cylinder((face + side * 0.012, y, z), (face + side * 0.016, y, z), r * 0.08, r * 0.08, CHROME, seg=10)  # centre cap


def arch_liners(b: Builder, car: Car) -> None:
    """Black wheel-arch liners: the dark recess seen above each tyre."""
    r, ra = car.s["r"], car.s["arch"]
    for wy in car.wheels_y:
        hw = car.hw(wy)
        for side in (-1, 1):
            b.cylinder((side * (hw - 0.32), wy, r), (side * (hw - 0.03), wy, r), ra - 0.005, ra - 0.005, TRIM, seg=20)


def arch_lips(b: Builder, car: Car) -> None:
    """A thin dark lip round each wheel arch (the folded edge of the wing), so the arch reads as a cut in the panel."""
    r, ra = car.s["r"], car.s["arch"]
    for wy in car.wheels_y:
        hw = car.hw(wy)
        for side in (-1, 1):
            b.torus((side * (hw - 0.005), wy, r), ra + 0.012, 0.014, TRIM, axis="X", seg=28, ring=4)


def plate(b: Builder, x: float, y: float, z: float, facing: int, eu: bool = True) -> None:
    """Number plate on the bumper: white plate, blue EU band, dark characters."""
    w = 0.52 if eu else 0.31
    b.box((x, y, z), (w, 0.012, 0.11 if eu else 0.155), PLATE)
    if eu:
        b.box((x - w / 2 + 0.025, y + facing * 0.007, z), (0.04, 0.004, 0.1), lin("#1f4fa8"))
    for k in range(6):
        b.box((x - w * 0.32 + k * w * 0.12, y + facing * 0.008, z), (w * 0.07, 0.004, 0.06), INK)


def mirrors(b: Builder, car: Car, y: float) -> None:
    zb = car.belt(y)
    hw = car.hw(y)
    for side in (-1, 1):
        b.box((side * (hw - 0.01), y + 0.03, zb + 0.05), (0.09, 0.07, 0.05), TRIM)  # sail on the door
        b.sphere((side * (hw + 0.07), y + 0.05, zb + 0.09), (0.1, 0.055, 0.065), PAINT, seg=10, rings=6)  # housing
        b.box((side * (hw + 0.07), y + 0.1, zb + 0.09), (0.15, 0.01, 0.08), GLASS)  # mirror glass


def doors(b: Builder, car: Car, cuts, handles) -> None:
    """Shut lines (thin dark seams) and door handles on both sides."""
    for side in (-1, 1):
        for yc in cuts:
            y = car.y0 + yc
            z0, zb = car.bottom(y), car.belt(y)
            hw = car.hw(y) * 1.01
            b.box((side * hw, y, (z0 + zb) / 2 + 0.03), (0.01, 0.008, zb - z0 - 0.06), INK)
        for yc in handles:
            y = car.y0 + yc
            zb = car.belt(y)
            hw = car.hw(y) * 1.005
            b.box((side * (hw + 0.006), y, zb - 0.09), (0.02, 0.16, 0.03), CHROME if car.s.get("chrome_handles") else PAINT, bevel=0.006)


def lamps_front(b: Builder, car: Car, x: float, z: float, w: float, h: float) -> None:
    for side in (-1, 1):
        y = car.nose_y(x) + 0.05
        b.sphere((side * x, y + 0.01, z), (w, 0.04, h), TRIM, seg=14, rings=6)  # housing
        b.sphere((side * x, y - 0.005, z), (w * 0.92, 0.035, h * 0.78), HEAD, seg=14, rings=6)  # lens (glows)
        b.sphere((side * (x + w * 0.6), y + 0.02, z), (w * 0.25, 0.05, h * 0.45), AMBER, seg=8, rings=5)  # indicator


def lamps_rear(b: Builder, car: Car, x: float, z: float, w: float, h: float) -> None:
    for side in (-1, 1):
        y = car.tail_y(x) - 0.06
        b.sphere((side * x, y, z), (w * 1.6, 0.05, h * 1.2), TAIL, seg=14, rings=6)  # lamp cluster, wrapping round the corner
        b.sphere((side * (x - w * 0.9), y + 0.03, z - h * 0.3), (w * 0.35, 0.07, h * 0.4), lin("#f2f2f2"), seg=8, rings=4)  # reversing lamp
        b.box((side * x, y + 0.07, z + h * 1.1), (w * 2.6, 0.02, 0.012), TRIM)


def finish(b: Builder, name: str) -> bpy.types.Object:
    bmesh.ops.scale(b.bm, vec=(CAR_SCALE, CAR_SCALE, CAR_SCALE), verts=b.bm.verts)
    return b.finish(name, BUDGET[name], 0.3)


def hatchback() -> bpy.types.Object:
    """Volkswagen Golf VII: short bonnet rising into a raked windscreen, long flat roof, near-vertical hatch with a roof
    spoiler, thick C pillar, black B pillar, a crease along the doors, slim headlamps joined by the black grille."""
    car = Car(dict(
        L=4.26, W=1.80, fo=0.86, wb=2.62, r=0.32, arch=0.38, tumble=0.17,
        top=[(0.0, 0.55), (0.06, 0.76), (0.2, 0.86), (0.75, 0.96), (1.17, 1.03), (1.95, 1.44), (2.4, 1.46), (3.3, 1.45), (3.85, 1.40), (4.0, 1.18), (4.18, 1.0), (4.26, 0.62)],
        belt=[(0.0, 0.55), (0.2, 0.84), (1.17, 1.0), (3.8, 1.06), (4.26, 0.9)],
        bottom=[(0.0, 0.28), (0.35, 0.18), (3.9, 0.18), (4.26, 0.3)],
        ws=(1.17, 1.97), rear=(3.82, 4.05), pillars=[(2.72, 0.09, TRIM)], plan_front=4.5, plan_rear=6.0,
    ))
    b = Builder()
    add_faces(b, body_faces(car, standard_classify(car)))
    arch_liners(b, car)
    for wy in car.wheels_y:
        for side in (-1, 1):
            wheel(b, side * (car.hw(wy) - 0.13), wy, 0.32, 0.22, "five")
    lamps_front(b, car, 0.58, 0.74, 0.2, 0.055)
    lamps_rear(b, car, 0.66, 0.98, 0.15, 0.06)
    y = car.nose_y(0.3)
    b.box((0, y + 0.02, 0.73), (0.82, 0.05, 0.07), TRIM, bevel=0.01)  # upper grille between the lamps
    b.box((0, y + 0.01, 0.43), (1.1, 0.06, 0.17), TRIM, bevel=0.02)  # lower intake
    b.cylinder((0, y - 0.005, 0.73), (0, y - 0.02, 0.73), 0.055, 0.055, CHROME, seg=12)  # badge
    plate(b, 0, car.nose_y(0.26) - 0.01, 0.48, -1)
    plate(b, 0, car.tail_y(0.26) + 0.01, 0.86, 1)
    mirrors(b, car, car.y0 + 1.25)
    doors(b, car, cuts=[1.28, 2.46, 3.4], handles=[2.1, 3.15])
    for side in (-1, 1):  # crease along the doors (tornado line)
        for yc in (1.6, 2.2, 2.8, 3.4):
            y = car.y0 + yc
            b.box((side * car.hw(y) * 1.0, y, car.belt(y) - 0.13), (0.012, 0.6, 0.012), PAINT)
    b.box((0, car.y0 + 3.86, 1.43), (1.2, 0.22, 0.04), PAINT, bevel=0.012)  # roof spoiler
    b.box((0, car.y0 + 4.16, 0.32), (1.4, 0.12, 0.12), TRIM, bevel=0.03)  # rear diffuser
    b.cylinder((0.45, car.y0 + 4.2, 0.27), (0.45, car.y0 + 4.27, 0.27), 0.04, 0.04, CHROME, seg=10)  # exhaust
    b.box((0, car.y0 + 1.2, 1.02), (1.0, 0.04, 0.015), TRIM)  # wipers
    b.box((0, car.y0 + 3.2, 1.47), (0.06, 0.16, 0.06), TRIM, bevel=0.02)  # shark-fin antenna
    return finish(b, "car")


def sedan() -> bpy.types.Object:
    """Toyota Corolla E210 saloon: long low bonnet, very raked windscreen, a fastback roof falling into a short high boot
    with a lip, six-light glasshouse (small quarter window), chrome window line, slim swept lamps, wide trapezoid grille."""
    car = Car(dict(
        L=4.63, W=1.78, fo=0.92, wb=2.70, r=0.31, arch=0.37, tumble=0.2, chrome_handles=True,
        top=[(0.0, 0.5), (0.08, 0.72), (0.3, 0.82), (1.1, 0.92), (1.35, 0.98), (2.15, 1.40), (2.9, 1.43), (3.55, 1.30), (3.95, 1.05), (4.4, 1.0), (4.55, 0.95), (4.63, 0.62)],
        belt=[(0.0, 0.5), (0.3, 0.8), (1.35, 0.95), (3.9, 1.02), (4.63, 0.92)],
        bottom=[(0.0, 0.26), (0.4, 0.17), (4.2, 0.18), (4.63, 0.3)],
        ws=(1.35, 2.17), rear=(3.5, 3.97), pillars=[(2.83, 0.08, TRIM), (3.38, 0.06, PAINT)], plan_front=4.0, plan_rear=5.0,
    ))
    b = Builder()
    add_faces(b, body_faces(car, standard_classify(car)))
    arch_liners(b, car)
    for wy in car.wheels_y:
        for side in (-1, 1):
            wheel(b, side * (car.hw(wy) - 0.12), wy, 0.31, 0.21, "ten")
    lamps_front(b, car, 0.6, 0.7, 0.22, 0.045)
    lamps_rear(b, car, 0.6, 0.93, 0.2, 0.05)
    y = car.nose_y(0.4)
    b.box((0, y + 0.02, 0.45), (1.15, 0.06, 0.2), TRIM, bevel=0.03)  # wide lower grille
    b.cylinder((0, y + 0.0, 0.66), (0, y - 0.015, 0.66), 0.06, 0.06, CHROME, seg=12)
    plate(b, 0, car.nose_y(0.26) - 0.01, 0.44, -1)
    plate(b, 0, car.tail_y(0.26) + 0.01, 0.78, 1)
    mirrors(b, car, car.y0 + 1.42)
    doors(b, car, cuts=[1.4, 2.62, 3.62], handles=[2.25, 3.35])
    for side in (-1, 1):  # chrome window line
        b.box((side * car.hw(car.y0 + 2.6) * 0.975, car.y0 + 2.6, car.belt(car.y0 + 2.6) + 0.006), (0.012, 2.2, 0.012), CHROME)
    b.box((0, car.y0 + 4.5, 1.0), (1.3, 0.06, 0.02), PAINT)  # boot lip
    b.cylinder((-0.5, car.y0 + 4.56, 0.28), (-0.5, car.y0 + 4.63, 0.28), 0.04, 0.04, CHROME, seg=10)
    b.box((0, car.y0 + 1.38, 0.97), (1.0, 0.04, 0.015), TRIM)
    return finish(b, "car_sedan")


def suv() -> bpy.types.Object:
    """Toyota RAV4 XA50: tall square bonnet, upright windscreen, long roof with rails, square D pillar, black plastic
    cladding round the arches and along the sills, chunky lamps, big hexagon grille, high ground clearance."""
    car = Car(dict(
        L=4.60, W=1.86, fo=0.93, wb=2.69, r=0.36, arch=0.43, tumble=0.12, cladding=0.12,
        top=[(0.0, 0.62), (0.08, 0.9), (0.3, 1.02), (1.2, 1.12), (1.35, 1.16), (2.05, 1.66), (3.9, 1.69), (4.35, 1.62), (4.5, 1.3), (4.6, 0.75)],
        belt=[(0.0, 0.62), (0.3, 1.0), (1.35, 1.14), (4.35, 1.2), (4.6, 1.05)],
        bottom=[(0.0, 0.36), (0.4, 0.22), (4.2, 0.22), (4.6, 0.38)],
        ws=(1.35, 2.07), rear=(4.3, 4.52), pillars=[(2.78, 0.1, TRIM), (3.7, 0.12, PAINT)], plan_front=6.0, plan_rear=7.0, bulge=1.008,
    ))
    b = Builder()
    add_faces(b, body_faces(car, standard_classify(car)))
    arch_liners(b, car)
    for wy in car.wheels_y:
        for side in (-1, 1):
            wheel(b, side * (car.hw(wy) - 0.13), wy, 0.36, 0.24, "five")
            hw = car.hw(wy)
    lamps_front(b, car, 0.6, 0.86, 0.22, 0.06)
    lamps_rear(b, car, 0.72, 1.12, 0.14, 0.07)
    y = car.nose_y(0.45)
    b.box((0, y + 0.02, 0.72), (1.05, 0.06, 0.22), TRIM, bevel=0.03)  # grille
    b.box((0, y + 0.03, 0.42), (1.5, 0.07, 0.16), TRIM, bevel=0.03)  # lower bumper
    b.cylinder((0, y - 0.01, 0.8), (0, y - 0.03, 0.8), 0.065, 0.065, CHROME, seg=12)
    plate(b, 0, car.nose_y(0.26) - 0.02, 0.58, -1)
    plate(b, 0, car.tail_y(0.26) + 0.01, 0.95, 1)
    mirrors(b, car, car.y0 + 1.45)
    doors(b, car, cuts=[1.45, 2.7, 3.72], handles=[2.35, 3.45])
    for side in (-1, 1):  # roof rails
        x = car.hw(car.y0 + 3.0) - 0.25
        for y0, y1 in ((2.2, 2.9), (2.9, 3.6), (3.6, 4.2)):
            b.box((side * x, car.y0 + (y0 + y1) / 2, 1.73), (0.04, y1 - y0, 0.035), TRIM)
        for yc in (2.2, 4.2):
            b.box((side * x, car.y0 + yc, 1.71), (0.05, 0.08, 0.05), TRIM)
    b.box((0, car.y0 + 4.52, 1.62), (1.3, 0.16, 0.04), PAINT, bevel=0.012)
    b.box((0, car.y0 + 4.55, 0.45), (1.6, 0.1, 0.14), TRIM, bevel=0.03)
    b.box((0, car.y0 + 1.4, 1.13), (1.1, 0.04, 0.015), TRIM)
    return finish(b, "car_suv")


def city() -> bpy.types.Object:
    """Fiat 500 (2007): a round nose with round lamps, a short dome bonnet, tall upright cabin, two doors, chrome
    handles and moustache badge, a rounded hatch, wheels at the corners."""
    car = Car(dict(
        L=3.55, W=1.63, fo=0.62, wb=2.30, r=0.3, arch=0.35, tumble=0.18, chrome_handles=True,
        top=[(0.0, 0.62), (0.1, 0.84), (0.35, 0.94), (0.8, 1.02), (1.0, 1.06), (1.6, 1.47), (2.3, 1.49), (3.05, 1.45), (3.4, 1.2), (3.5, 1.0), (3.55, 0.7)],
        belt=[(0.0, 0.62), (0.35, 0.92), (1.0, 1.02), (3.1, 1.08), (3.55, 0.95)],
        bottom=[(0.0, 0.3), (0.3, 0.17), (3.2, 0.17), (3.55, 0.32)],
        ws=(1.0, 1.62), rear=(3.1, 3.42), pillars=[(2.5, 0.08, PAINT)], plan_front=3.0, plan_rear=4.0,
    ))
    b = Builder()
    add_faces(b, body_faces(car, standard_classify(car)))
    arch_liners(b, car)
    for wy in car.wheels_y:
        for side in (-1, 1):
            wheel(b, side * (car.hw(wy) - 0.12), wy, 0.3, 0.19, "five")
    for side in (-1, 1):  # round headlamps in chrome rings, round lamps lower in the bumper
        y = car.nose_y(0.55) + 0.04
        b.sphere((side * 0.55, y, 0.82), (0.11, 0.06, 0.09), CHROME, seg=12, rings=6)
        b.sphere((side * 0.55, y - 0.02, 0.82), (0.095, 0.05, 0.075), HEAD, seg=12, rings=6)
        b.sphere((side * 0.56, car.nose_y(0.56) + 0.02, 0.55), (0.07, 0.05, 0.07), HEAD, seg=10, rings=6)
    lamps_rear(b, car, 0.58, 0.98, 0.07, 0.11)
    y = car.nose_y(0.2)
    b.box((0, y + 0.01, 0.78), (0.38, 0.04, 0.03), CHROME, bevel=0.01)  # moustache
    b.cylinder((0, y - 0.005, 0.78), (0, y - 0.02, 0.78), 0.05, 0.05, CHROME, seg=12)
    b.box((0, y + 0.02, 0.42), (0.7, 0.05, 0.12), TRIM, bevel=0.02)
    plate(b, 0, car.nose_y(0.26) - 0.01, 0.42, -1)
    plate(b, 0, car.tail_y(0.26) + 0.01, 0.66, 1)
    mirrors(b, car, car.y0 + 1.08)
    doors(b, car, cuts=[1.06, 2.42], handles=[2.2])
    b.box((0, car.y0 + 3.15, 0.68), (1.3, 0.08, 0.05), CHROME)  # chrome strip on the hatch
    b.box((0, car.y0 + 1.04, 1.03), (0.9, 0.04, 0.015), TRIM)
    return finish(b, "car_city")


CARS = {"car": hatchback, "car_sedan": sedan, "car_suv": suv, "car_city": city}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(CARS)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = CARS[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:10s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

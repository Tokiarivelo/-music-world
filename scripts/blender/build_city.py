"""Build realistic city buildings headlessly with Blender (bpy 5), modelled from real towers (`docs/reference/buildings`).

    ~/.venvs/bpy/bin/python scripts/blender/build_city.py [--out apps/web/public/models] [--only city_skyscraper]

`city_skyscraper`: a tapered, X-braced black tower in the manner of the John Hancock Center (Chicago): a wide glazed
podium, a rectangular shaft that narrows by about 40 % over its height, five stacked giant X-braces on every face with
heavy belts where they meet, corner columns, spandrel belts every floor group, a mechanical crown and twin red-lit
antennas. Windows are drawn by the city shader over the dark walls; this file models the architecture only.
"""

from __future__ import annotations

import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
from build_ocean import lin  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

BUDGET = {"city_skyscraper": 3600}


def frustum(b: Builder, z0: float, z1: float, w0: float, d0: float, w1: float, d1: float, color, cx: float = 0.0, cy: float = 0.0):
    """A rectangular tower section: bottom w0 x d0 at z0, top w1 x d1 at z1 (width along x, depth along y)."""
    verts = b._add(bmesh.ops.create_cube, Matrix.Identity(4), color, size=2.0)
    for v in verts:
        top = v.co.z > 0
        w, d = (w1, d1) if top else (w0, d0)
        v.co.x = cx + (w / 2 if v.co.x > 0 else -w / 2)
        v.co.y = cy + (d / 2 if v.co.y > 0 else -d / 2)
        v.co.z = z1 if top else z0
    return verts


def city_skyscraper() -> bpy.types.Object:
    b = Builder()
    glass = lin("#262c33")
    bronze = lin("#3a322b")
    steel = lin("#1b1a1a")
    belt = lin("#4a4038")
    podium = lin("#3b3a3c")
    shop_glass = lin("#2a3946")
    red = lin("#d8301f")

    z_base, z_top = 0.20, 4.10
    w0, d0, w1, d1 = 1.0, 0.64, 0.62, 0.40  # shaft: base and top plan (taper of about 38 %)

    def span(z: float) -> tuple[float, float]:
        t = (z - z_base) / (z_top - z_base)
        return w0 + (w1 - w0) * t, d0 + (d1 - d0) * t

    # Podium: two-storey stone base with a dark shop-front band and a flat canopy
    b.box((0, 0, 0.10), (1.34, 0.98, 0.20), podium, bevel=0.01)
    b.box((0, 0, 0.075), (1.36, 1.00, 0.10), shop_glass)
    b.box((0, -0.52, 0.17), (1.1, 0.10, 0.03), shade(podium, 1.4))  # canopy over the entrance
    for sx in (-0.5, -0.25, 0.0, 0.25, 0.5):
        b.box((sx, -0.5, 0.075), (0.025, 0.02, 0.15), steel)

    # Shaft: dark glazed core, then a slightly proud skin (the shader paints the windows on both)
    frustum(b, z_base, z_top, w0, d0, w1, d1, glass)

    # Corner columns and spandrel belts every floor group
    for sx in (-1, 1):
        for sy in (-1, 1):
            x0, y0 = sx * (w0 / 2 + 0.012), sy * (d0 / 2 + 0.012)
            x1, y1 = sx * (w1 / 2 + 0.012), sy * (d1 / 2 + 0.012)
            b.cylinder((x0, y0, z_base), (x1, y1, z_top), 0.034, 0.024, bronze, seg=4)
    floors = 22
    for k in range(1, floors):
        z = z_base + (z_top - z_base) * k / floors
        w, d = span(z)
        frustum(b, z - 0.010, z + 0.010, w + 0.012, d + 0.012, w + 0.012, d + 0.012, belt)

    # Five stacked X-braces on each face, diminishing with the taper; heavy belts where the diagonals meet
    levels = [z_base + (z_top - z_base) * i / 5 for i in range(6)]
    for z in levels[1:-1]:
        w, d = span(z)
        frustum(b, z - 0.030, z + 0.030, w + 0.04, d + 0.04, w + 0.04, d + 0.04, steel)
    for i in range(5):
        za, zb = levels[i], levels[i + 1]
        for face in ("x+", "x-", "y+", "y-"):
            def corner(z: float, side: int):
                w, d = span(z)
                off = 0.022
                if face[0] == "y":
                    s = 1 if face[1] == "+" else -1
                    return (side * w / 2, s * (d / 2 + off), z)
                s = 1 if face[1] == "+" else -1
                return (s * (w / 2 + off), side * d / 2, z)
            r = 0.026 - 0.0025 * i
            b.cylinder(corner(za, -1), corner(zb, 1), r, r, steel, seg=4)
            b.cylinder(corner(za, 1), corner(zb, -1), r, r, steel, seg=4)

    # Setback crown: mechanical floors, parapet, roof plant
    wt, dt = span(z_top)
    b.box((0, 0, z_top + 0.05), (wt + 0.05, dt + 0.05, 0.10), bronze, bevel=0.01)
    b.box((0, 0, z_top + 0.17), (wt * 0.82, dt * 0.80, 0.14), steel, bevel=0.01)
    b.box((0.05, 0, z_top + 0.30), (wt * 0.5, dt * 0.5, 0.12), belt, bevel=0.008)
    for k in range(5):  # louvres of the mechanical floor
        b.box((0, (k - 2) * dt * 0.17, z_top + 0.17), (wt * 0.84, 0.012, 0.09), shade(belt, 1.3))

    # Twin antennas on the crown: stepped masts with a red beacon each
    for sx, hh in ((-0.16, 0.95), (0.16, 0.78)):
        z = z_top + 0.36
        b.cylinder((sx, 0, z), (sx, 0, z + hh * 0.32), 0.030, 0.020, shade(belt, 1.5), seg=8)
        b.cylinder((sx, 0, z + hh * 0.32), (sx, 0, z + hh * 0.66), 0.020, 0.013, shade(belt, 1.7), seg=6)
        b.cylinder((sx, 0, z + hh * 0.66), (sx, 0, z + hh), 0.013, 0.006, shade(belt, 1.9), seg=6)
        b.sphere((sx, 0, z + hh + 0.01), (0.016, 0.016, 0.016), red, seg=6, rings=4)

    return b.finish("city_skyscraper", BUDGET["city_skyscraper"], 0.25)


CITY = {"city_skyscraper": city_skyscraper}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(CITY)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = CITY[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:16s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

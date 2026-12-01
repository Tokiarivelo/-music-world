"""Build realistic city buildings headlessly with Blender (bpy 5), modelled from real towers (`docs/reference/buildings`).

    ~/.venvs/bpy/bin/python scripts/blender/build_city.py [--out apps/web/public/models] [--only city_skyscraper]

`city_artdeco`, `city_brick_apartment`, `city_shop`, `city_glass_tower`: see their docstrings.
`city_skyscraper`: a tapered, X-braced black tower in the manner of the John Hancock Center (Chicago): a wide glazed
podium, a rectangular shaft that narrows by about 40 % over its height, five stacked giant X-braces on every face with
heavy belts where they meet, corner columns, spandrel belts every floor group, a mechanical crown and twin red-lit
antennas. Windows are drawn by the city shader over the dark walls; this file models the architecture only.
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
import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

BUDGET = {"city_skyscraper": 3600, "city_artdeco": 3800, "city_brick_apartment": 3800, "city_shop": 3000, "city_glass_tower": 3400}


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


def face_boxes(b: Builder, w: float, d: float, faces, z_levels, cols, ww, wh, color, t=0.012, sill=None, lintel=None, margin=0.12):
    """Window boxes (and sills / lintels) on the faces of a w x d prism: `cols` per face along its width."""
    for face in faces:
        along = w if face[0] == "y" else d
        s = 1 if face[1] == "+" else -1
        for z in z_levels:
            for c in range(cols):
                u = (c + 0.5) / cols - 0.5
                u *= along - 2 * margin
                for (dz, hh, col, dep, wide) in [(0.0, wh, color, t, ww)] + ([(-wh / 2 - 0.012, 0.02, sill, t + 0.012, ww * 1.25)] if sill else []) + ([(wh / 2 + 0.014, 0.025, lintel, t + 0.008, ww * 1.2)] if lintel else []):
                    if face[0] == "y":
                        b.box((u, s * (d / 2 + dep / 2 - 0.002), z + dz), (wide, dep, hh), col)
                    else:
                        b.box((s * (w / 2 + dep / 2 - 0.002), u, z + dz), (dep, wide, hh), col)


def water_tank(b: Builder, x: float, y: float, z: float, scale: float = 1.0):
    """Wooden rooftop water tank on a steel trestle (New York)."""
    wood = lin("#7a4a28")
    iron = lin("#2b2b2b")
    r, h = 0.12 * scale, 0.20 * scale
    for a in range(4):
        px, py = x + math.cos(a * math.pi / 2 + math.pi / 4) * r * 0.8, y + math.sin(a * math.pi / 2 + math.pi / 4) * r * 0.8
        b.cylinder((px, py, z), (px, py, z + 0.16 * scale), 0.008 * scale, 0.008 * scale, iron, seg=4)
    b.box((x, y, z + 0.16 * scale), (r * 2.1, r * 2.1, 0.012 * scale), iron)
    b.cylinder((x, y, z + 0.17 * scale), (x, y, z + 0.17 * scale + h), r, r, wood, seg=12)
    for k in range(3):
        zz = z + 0.17 * scale + h * (k + 0.5) / 3
        b.cylinder((x, y, zz - 0.004), (x, y, zz + 0.004), r * 1.04, r * 1.04, iron, seg=12)
    b.cylinder((x, y, z + 0.17 * scale + h), (x, y, z + 0.17 * scale + h + 0.07 * scale), r * 1.08, 0.01, shade(wood, 0.8), seg=12)


def fire_escape(b: Builder, x_face: float, y0: float, width: float, z_levels, floor_h: float):
    """Black iron fire escape on the +x face: a landing per floor, a zigzag stair between them, rails."""
    iron = lin("#1d1d1f")
    for i, z in enumerate(z_levels):
        b.box((x_face + 0.05, y0, z - floor_h * 0.45), (0.10, width, 0.012), iron)
        b.box((x_face + 0.10, y0, z - floor_h * 0.45 + 0.04), (0.008, width, 0.07), iron)
        if i + 1 < len(z_levels):
            sy = -width * 0.35 if i % 2 == 0 else width * 0.35
            b.cylinder((x_face + 0.05, y0 + sy, z - floor_h * 0.45), (x_face + 0.05, y0 - sy, z - floor_h * 0.45 + floor_h), 0.012, 0.012, iron, seg=4)


def city_artdeco() -> bpy.types.Object:
    """Setback art-deco tower (Empire State Building): limestone piers and dark spandrels, five setbacks, tiered
    crown with corner pinnacles and a mast. Plan 1.0 x 1.0 at the base."""
    b = Builder()
    stone = lin("#bfb7a6")
    dark = lin("#1e2328")
    metal = lin("#c9cfd3")
    lamp = lin("#f2d9a0")
    # (z0, z1, half width) of the tiers, bottom to top
    tiers = [(0.0, 0.9, 0.50), (0.9, 2.5, 0.40), (2.5, 3.3, 0.30), (3.3, 3.9, 0.22), (3.9, 4.3, 0.15)]
    for z0, z1, hw in tiers:
        b.box((0, 0, (z0 + z1) / 2), (2 * hw, 2 * hw, z1 - z0), dark, bevel=0.006)
        n = max(3, int(hw * 12))
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * hw, sy * hw, (z0 + z1) / 2), (0.05, 0.05, z1 - z0 + 0.01), stone)
        for i in range(n + 1):
            u = -hw + 2 * hw * i / n
            for s in (-1, 1):
                b.box((u, s * (hw + 0.004), (z0 + z1) / 2), (0.026, 0.012, z1 - z0), stone)
                b.box((s * (hw + 0.004), u, (z0 + z1) / 2), (0.012, 0.026, z1 - z0), stone)
        b.box((0, 0, z1), (2 * hw + 0.06, 2 * hw + 0.06, 0.035), stone, bevel=0.006)  # set-back cornice
    # Stainless crown: stepped drum, lit lantern, then the mast
    b.box((0, 0, 4.30), (0.26, 0.26, 0.22), metal, bevel=0.01)
    b.box((0, 0, 4.50), (0.20, 0.20, 0.20), lamp, bevel=0.008)
    b.cylinder((0, 0, 4.60), (0, 0, 4.95), 0.09, 0.04, metal, seg=8)
    b.cylinder((0, 0, 4.95), (0, 0, 5.55), 0.03, 0.008, metal, seg=6)
    for z0, z1, hw in tiers[1:3]:  # corner pinnacles at two setbacks
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.cylinder((sx * (hw - 0.03), sy * (hw - 0.03), z1), (sx * (hw - 0.03), sy * (hw - 0.03), z1 + 0.14), 0.03, 0.006, metal, seg=4)
    # Lit vertical fins at the base (ground floor arcade)
    for u in (-0.36, -0.18, 0.0, 0.18, 0.36):
        b.box((u, -0.505, 0.20), (0.10, 0.012, 0.34), lamp)
    return b.finish("city_artdeco", BUDGET["city_artdeco"], 0.25)


def city_brick_apartment() -> bpy.types.Object:
    """Brick walk-up with stone lintels and sills, cornice, wooden roof water tank, fire escape, rooftop plant, vertical
    projecting sign and air conditioners (Manhattan side street). Plan 1.0 x 0.8, six floors."""
    b = Builder()
    brick = lin("#a14d38")
    stone = lin("#d8cfbe")
    glass = lin("#25303a")
    paint = lin("#e8e2d4")
    w, d, fh, floors = 1.0, 0.8, 0.40, 6
    top = floors * fh + 0.30
    b.box((0, 0, 0.15), (w + 0.02, d + 0.02, 0.30), shade(stone, 0.8), bevel=0.01)  # stone base with the shop fronts
    b.box((0, 0, 0.30 + (top - 0.30) / 2), (w, d, top - 0.30), brick, bevel=0.005)
    zs = [0.30 + fh * (k + 0.5) + 0.03 for k in range(floors)]
    face_boxes(b, w, d, ("y-",), zs, 4, 0.12, 0.22, glass, sill=stone, lintel=stone, margin=0.10)
    face_boxes(b, w, d, ("y+",), zs, 4, 0.12, 0.22, glass, sill=stone, margin=0.10)
    face_boxes(b, w, d, ("x-",), zs, 3, 0.12, 0.22, glass, sill=stone, margin=0.12)
    face_boxes(b, w, d, ("x+",), zs, 3, 0.12, 0.22, glass, margin=0.12)
    for sx in (-0.30, 0.0, 0.30):  # shop fronts
        b.box((sx, -d / 2 - 0.004, 0.15), (0.24, 0.012, 0.20), lin("#f1c27a"))
    for k in range(1, floors):  # string course
        b.box((0, 0, 0.30 + fh * k), (w + 0.015, d + 0.015, 0.012), shade(brick, 0.82))
    b.box((0, 0, top + 0.02), (w + 0.06, d + 0.06, 0.05), stone, bevel=0.006)  # cornice
    b.box((0, 0, top + 0.07), (w + 0.01, d + 0.01, 0.04), brick)  # parapet
    water_tank(b, -0.22, 0.05, top + 0.05, 1.3)
    b.box((0.25, -0.15, top + 0.16), (0.16, 0.16, 0.22), paint, bevel=0.005)  # stair bulkhead
    b.sphere((0.30, 0.20, top + 0.14), (0.09, 0.09, 0.07), lin("#3d6b3a"), seg=7, rings=4)  # roof garden
    fire_escape(b, w / 2, 0.0, 0.24, zs[1:], fh)
    for z in zs[1:4]:  # window air conditioners
        b.box((-0.30, -d / 2 - 0.035, z - 0.06), (0.10, 0.07, 0.06), lin("#b8bcc0"))
    b.box((w / 2 - 0.02, -d / 2 + 0.03, 0.30 + fh * 2.5), (0.05, 0.12, 0.56), lin("#1f5a3b"), bevel=0.004)  # projecting sign
    b.box((-w / 2 + 0.02, -d / 2 + 0.03, 0.30 + fh * 3.5), (0.05, 0.12, 0.50), lin("#b32a2a"), bevel=0.004)
    return b.finish("city_brick_apartment", BUDGET["city_brick_apartment"], 0.30)


def city_shop() -> bpy.types.Object:
    """Corner coffee house: glazed storefront in dark-green frames, striped canvas awning, sign band, brick upper floors
    with a balcony and planters, chimney. Plan 1.0 x 0.8, three floors."""
    b = Builder()
    brick = lin("#8f3f30")
    green = lin("#1f4a35")
    cream = lin("#efe6c8")
    glass = lin("#2c3a44")
    warm = lin("#f1c27a")
    stone = lin("#d8cfbe")
    w, d = 1.0, 0.8
    b.box((0, 0, 0.03), (w + 0.04, d + 0.04, 0.06), shade(stone, 0.7), bevel=0.01)
    b.box((0, 0, 0.80), (w, d, 1.5), brick, bevel=0.005)
    b.box((0, 0, 0.36), (w + 0.01, d + 0.01, 0.62), green, bevel=0.006)  # ground floor shell
    for sx in (-0.34, 0.0, 0.34):
        b.box((sx, -d / 2 - 0.006, 0.34), (0.26, 0.014, 0.44), warm)  # lit shop window
        b.box((sx, -d / 2 - 0.012, 0.34), (0.285, 0.010, 0.025), green)
        b.box((sx, -d / 2 - 0.012, 0.56), (0.285, 0.010, 0.025), green)
    b.box((0.5 + 0.006, 0, 0.34), (0.014, 0.5, 0.44), warm)
    b.box((0, -d / 2 - 0.01, 0.70), (w + 0.02, 0.022, 0.10), green)  # sign band
    b.box((0, -d / 2 - 0.022, 0.70), (0.72, 0.012, 0.06), cream)
    for i in range(9):  # striped awning, sloping out
        col = green if i % 2 == 0 else cream
        x = -0.48 + i * 0.12
        b.box((x, -d / 2 - 0.10, 0.62), (0.12, 0.22, 0.02), col)
    for k, z in enumerate((0.92, 1.30)):
        face_boxes(b, w, d, ("y-",), [z], 4, 0.14, 0.26, glass, sill=stone, lintel=stone, margin=0.10)
        face_boxes(b, w, d, ("x+",), [z], 3, 0.14, 0.26, glass, sill=stone, lintel=stone, margin=0.12)
    b.box((0, -d / 2 - 0.07, 0.80), (0.5, 0.12, 0.02), lin("#1d1d1f"))  # balcony
    b.box((0, -d / 2 - 0.13, 0.86), (0.5, 0.008, 0.10), lin("#1d1d1f"))
    for x in (-0.18, 0.0, 0.18):
        b.sphere((x, -d / 2 - 0.10, 0.88), (0.05, 0.04, 0.04), lin("#3f7a3a"), seg=6, rings=4)
    b.box((0, 0, 1.58), (w + 0.04, d + 0.04, 0.05), stone, bevel=0.006)  # cornice
    b.box((-0.30, 0.2, 1.74), (0.16, 0.16, 0.28), shade(brick, 0.85), bevel=0.005)  # chimney
    b.box((0.3, 0, 1.64), (0.20, 0.20, 0.10), lin("#b8bcc0"))  # rooftop unit
    return b.finish("city_shop", BUDGET["city_shop"], 0.30)


def city_glass_tower() -> bpy.types.Object:
    """Blue curtain-wall office tower with gold-bronze spandrel bands, two setbacks, a glazed crown and a spire (the
    stepped towers of photos 1 and 3). Plan 0.8 x 0.8 base."""
    b = Builder()
    blue = lin("#2f6580")
    deep = lin("#1d3f55")
    gold = lin("#b58a3c")
    steel = lin("#9aa7b0")
    tiers = [(0.0, 2.6, 0.40, 0.36), (2.6, 3.6, 0.33, 0.30), (3.6, 4.2, 0.24, 0.22)]
    for z0, z1, hx, hy in tiers:
        b.box((0, 0, (z0 + z1) / 2), (2 * hx, 2 * hy, z1 - z0), blue, bevel=0.006)
        floors = int((z1 - z0) / 0.12)
        for k in range(floors + 1):
            z = z0 + (z1 - z0) * k / floors
            b.box((0, 0, z), (2 * hx + 0.012, 2 * hy + 0.012, 0.014), gold if k % 3 == 0 else deep)
        for u in range(-3, 4):
            ux, uy = hx * u / 3.4, hy * u / 3.4
            for s in (-1, 1):
                b.box((ux, s * (hy + 0.005), (z0 + z1) / 2), (0.012, 0.010, z1 - z0), steel)
                b.box((s * (hx + 0.005), uy, (z0 + z1) / 2), (0.010, 0.012, z1 - z0), steel)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * hx, sy * hy, (z0 + z1) / 2), (0.03, 0.03, z1 - z0 + 0.01), gold)
        b.box((0, 0, z1), (2 * hx + 0.04, 2 * hy + 0.04, 0.03), shade(gold, 0.9))
    b.box((0, 0, 4.32), (0.30, 0.30, 0.24), lin("#7fb4d0"), bevel=0.008)  # glazed lantern
    b.cylinder((0, 0, 4.44), (0, 0, 4.95), 0.025, 0.006, steel, seg=6)
    b.box((0, 0, 0.14), (0.86, 0.80, 0.14), deep)  # dark lobby band
    return b.finish("city_glass_tower", BUDGET["city_glass_tower"], 0.25)


CITY = {
    "city_skyscraper": city_skyscraper,
    "city_artdeco": city_artdeco,
    "city_brick_apartment": city_brick_apartment,
    "city_shop": city_shop,
    "city_glass_tower": city_glass_tower,
}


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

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

BUDGET = {"city_mall": 3800, "city_retail_row": 2600, "city_skyscraper": 3600, "city_artdeco": 3800, "city_brick_apartment": 3800, "city_shop": 3000, "city_glass_tower": 3400, "city_brownstone": 3000, "city_hotel": 3800, "city_loft": 3600, "city_chrysler": 3800, "statue_of_liberty": 3600, "city_bank": 3400, "city_church": 3000, "city_glass_slab": 3200, "city_balcony_block": 3800, "city_tenement": 3400, "city_stepped_tower": 3600, "city_garage": 3600, "city_townhouse_row": 3000, "city_curved_tower": 3800, "city_round_tower": 3800, "city_oval_block": 3600, "city_lit_apartment": 3800, "city_crown_tower": 3800, "city_prism_tower": 3600}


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


def city_brownstone() -> bpy.types.Object:
    """New York brownstone: four storeys of warm sandstone, a high stoop to an arched door, tall lintelled windows and a
    bracketed cornice. Plan 1.0 x 0.8."""
    b = Builder()
    stone = lin("#7c4b3b")
    light = lin("#c9b79b")
    glass = lin("#232c34")
    door = lin("#2a1b14")
    iron = lin("#1c1c1e")
    w, d, fh = 1.0, 0.8, 0.40
    b.box((0, 0, 0.12), (w + 0.03, d + 0.03, 0.24), shade(stone, 0.8), bevel=0.008)  # rusticated basement
    b.box((0, 0, 0.24 + 0.72), (w, d, 1.44), stone, bevel=0.005)
    zs = [0.24 + fh * (k + 0.5) + 0.06 for k in range(1, 4)]
    face_boxes(b, w, d, ("y-",), zs, 3, 0.15, 0.28, glass, sill=light, lintel=light, margin=0.14)
    face_boxes(b, w, d, ("y+",), zs, 3, 0.15, 0.28, glass, sill=light, margin=0.14)
    face_boxes(b, w, d, ("x+", "x-"), zs, 2, 0.14, 0.26, glass, margin=0.2)
    b.box((-0.28, -d / 2 - 0.006, 0.12), (0.18, 0.012, 0.16), glass)  # basement window
    for k in range(4):  # stoop
        b.box((0.30 - 0.0, -d / 2 - 0.05 - k * 0.07, 0.04 + k * 0.05 + 0.0), (0.26, 0.07, 0.08 + k * 0.10), light)
    b.box((0.30, -d / 2 - 0.004, 0.24 + 0.17), (0.17, 0.012, 0.27), door)  # door
    b.cylinder((0.30, -d / 2 - 0.004, 0.24 + 0.30), (0.30, -d / 2 - 0.016, 0.24 + 0.30), 0.085, 0.085, door, seg=10)  # arch
    for sx in (0.19, 0.41):
        b.box((sx, -d / 2 - 0.22, 0.30), (0.01, 0.01, 0.20), iron)  # stoop rail
    for i in range(10):  # cornice brackets
        b.box((-0.45 + i * 0.1, -d / 2 - 0.03, 1.64), (0.04, 0.06, 0.08), light)
    b.box((0, 0, 1.70), (w + 0.10, d + 0.10, 0.07), light, bevel=0.006)
    b.box((0, 0, 1.76), (w + 0.02, d + 0.02, 0.05), stone)
    b.box((-0.30, 0.18, 1.90), (0.14, 0.14, 0.26), shade(stone, 0.8), bevel=0.005)  # chimney
    return b.finish("city_brownstone", BUDGET["city_brownstone"], 0.30)


def city_hotel() -> bpy.types.Object:
    """Mid-rise painted-brick hotel: teal facade with cream window surrounds, striped entrance awning, a tall vertical
    HOTEL blade sign, fire escape and rooftop plant. Plan 1.0 x 0.8, eight floors."""
    b = Builder()
    teal = lin("#3f7a74")
    cream = lin("#e6dcc2")
    glass = lin("#22303a")
    red = lin("#b3262a")
    w, d, fh, floors = 1.0, 0.8, 0.36, 8
    top = 0.34 + floors * fh
    b.box((0, 0, 0.17), (w + 0.02, d + 0.02, 0.34), shade(cream, 0.85), bevel=0.008)
    b.box((0, 0, 0.34 + (top - 0.34) / 2), (w, d, top - 0.34), teal, bevel=0.005)
    zs = [0.34 + fh * (k + 0.5) + 0.02 for k in range(floors)]
    face_boxes(b, w, d, ("y-",), zs, 4, 0.13, 0.20, glass, sill=cream, lintel=cream, margin=0.10)
    face_boxes(b, w, d, ("y+",), zs, 4, 0.13, 0.20, glass, margin=0.10)
    face_boxes(b, w, d, ("x+",), zs, 3, 0.13, 0.20, glass, margin=0.12)
    for i in range(7):  # entrance awning stripes
        b.box((-0.30 + i * 0.10, -d / 2 - 0.09, 0.26), (0.10, 0.20, 0.02), red if i % 2 == 0 else cream)
    b.box((0, -d / 2 - 0.004, 0.14), (0.62, 0.012, 0.18), lin("#f1c27a"))
    b.box((w / 2 + 0.03, -d / 2 + 0.05, 0.34 + fh * 4.5), (0.05, 0.13, 1.0), red, bevel=0.005)  # blade sign
    b.box((w / 2 + 0.058, -d / 2 + 0.05, 0.34 + fh * 4.5), (0.012, 0.09, 0.9), cream)
    for k in range(1, floors, 2):
        b.box((0, 0, 0.34 + fh * k), (w + 0.012, d + 0.012, 0.014), cream)
    b.box((0, 0, top + 0.03), (w + 0.07, d + 0.07, 0.06), cream, bevel=0.006)
    water_tank(b, 0.22, 0.12, top + 0.06, 1.0)
    fire_escape(b, w / 2, 0.15, 0.22, zs[1:], fh)
    b.box((-0.25, -0.1, top + 0.15), (0.2, 0.2, 0.18), lin("#b8bcc0"))
    return b.finish("city_hotel", BUDGET["city_hotel"], 0.30)


def city_loft() -> bpy.types.Object:
    """Converted brick loft: three storeys of tall arched steel windows, a loading-dock canopy, a water tank and a
    chimney stack. Plan 1.0 x 0.8."""
    b = Builder()
    brick = lin("#8a4f3c")
    glass = lin("#2b3842")
    stone = lin("#cfc4af")
    steel = lin("#2a2a2c")
    w, d = 1.0, 0.8
    b.box((0, 0, 0.06), (w + 0.03, d + 0.03, 0.12), shade(stone, 0.7), bevel=0.008)
    b.box((0, 0, 0.12 + 0.62), (w, d, 1.24), brick, bevel=0.005)
    for z in (0.50, 0.92, 1.30):
        for face, along in (("y-", w), ("y+", w), ("x+", d), ("x-", d)):
            n = 5 if along == w else 4
            for c in range(n):
                u = ((c + 0.5) / n - 0.5) * (along - 0.2)
                if face[0] == "y":
                    sgn = 1 if face[1] == "+" else -1
                    b.box((u, sgn * (d / 2 + 0.004), z), (0.11, 0.012, 0.22), glass)
                    b.cylinder((u, sgn * (d / 2 + 0.004), z + 0.11), (u, sgn * (d / 2 + 0.014), z + 0.11), 0.055, 0.055, glass, seg=8)
                    b.box((u, sgn * (d / 2 + 0.01), z - 0.12), (0.14, 0.016, 0.02), stone)
                else:
                    sgn = 1 if face[1] == "+" else -1
                    b.box((sgn * (w / 2 + 0.004), u, z), (0.012, 0.11, 0.22), glass)
                    b.cylinder((sgn * (w / 2 + 0.004), u, z + 0.11), (sgn * (w / 2 + 0.014), u, z + 0.11), 0.055, 0.055, glass, seg=8)
    b.box((-0.25, -d / 2 - 0.10, 0.42), (0.5, 0.20, 0.03), steel)  # loading-dock canopy
    for sx in (-0.48, -0.02):
        b.cylinder((sx, -d / 2 - 0.19, 0.12), (sx, -d / 2 - 0.19, 0.41), 0.01, 0.01, steel, seg=4)
    b.box((-0.25, -d / 2 - 0.004, 0.24), (0.36, 0.014, 0.26), lin("#d9a441"))  # roll-up door
    b.box((0, 0, 1.40), (w + 0.06, d + 0.06, 0.06), stone, bevel=0.006)
    water_tank(b, 0.20, -0.05, 1.43, 1.2)
    b.cylinder((-0.34, 0.2, 1.43), (-0.34, 0.2, 1.88), 0.07, 0.055, shade(brick, 0.8), seg=10)  # chimney stack
    return b.finish("city_loft", BUDGET["city_loft"], 0.30)


def city_chrysler() -> bpy.types.Object:
    """Art-deco tower with a stainless-steel terraced crown of sunburst arches and a spire (Chrysler Building). Plan
    1.0 x 1.0, brick-and-stone shaft with corner setbacks."""
    b = Builder()
    brick = lin("#b9ad98")
    dark = lin("#242a30")
    steel = lin("#d3d8dc")
    shine = lin("#eef1f3")
    for z0, z1, hw in [(0.0, 1.6, 0.50), (1.6, 2.7, 0.42), (2.7, 3.3, 0.34)]:
        b.box((0, 0, (z0 + z1) / 2), (2 * hw, 2 * hw, z1 - z0), brick, bevel=0.006)
        n = int(hw * 11)
        for i in range(n + 1):
            u = -hw + 2 * hw * i / n
            for s in (-1, 1):
                b.box((u, s * (hw + 0.004), (z0 + z1) / 2), (0.05, 0.010, z1 - z0 - 0.06), dark)
                b.box((s * (hw + 0.004), u, (z0 + z1) / 2), (0.010, 0.05, z1 - z0 - 0.06), dark)
        b.box((0, 0, z1), (2 * hw + 0.05, 2 * hw + 0.05, 0.03), shade(brick, 1.1))
    for sx in (-1, 1):  # eagle gargoyles on the corners of the last setback
        for sy in (-1, 1):
            b.box((sx * 0.35, sy * 0.35, 3.0), (0.07, 0.07, 0.10), steel, rot_z=0.8)
            b.cylinder((sx * 0.35, sy * 0.35, 3.05), (sx * 0.43, sy * 0.43, 3.12), 0.025, 0.008, steel, seg=4)
    # Crown: seven receding terraces of arched steel, each a ring of flattened bulbs, then the needle
    z = 3.33
    for k, r in enumerate((0.30, 0.26, 0.22, 0.18, 0.14, 0.10, 0.06)):
        b.cylinder((0, 0, z), (0, 0, z + 0.16), r * 1.12, r, steel if k % 2 == 0 else shine, seg=8)
        for a in range(8):  # triangular arch windows
            ang = a * math.pi / 4
            b.box((math.cos(ang) * r * 1.02, math.sin(ang) * r * 1.02, z + 0.08), (0.03, 0.03, 0.07), dark, rot_z=ang)
        z += 0.17
    b.cylinder((0, 0, z), (0, 0, z + 0.9), 0.04, 0.006, shine, seg=6)
    b.box((0, 0, 0.12), (1.04, 1.04, 0.24), dark)
    return b.finish("city_chrysler", BUDGET["city_chrysler"], 0.25)


def statue_of_liberty() -> bpy.types.Object:
    """Statue of Liberty: verdigris copper figure in a flowing robe with the raised torch, the tablet and the seven-ray
    crown, on a stepped granite pedestal and star fort base. The monument of the New York template."""
    b = Builder()
    green = lin("#5f9c8a")
    dark_green = lin("#4a8272")
    gold = lin("#e7b343")
    flame = lin("#ffb02e")
    granite = lin("#8f8a80")
    window = lin("#f2b45a")
    # Fort base: a low star-shaped plinth and two granite tiers
    for a in range(8):
        ang = a * math.pi / 4 + math.pi / 8
        b.box((math.cos(ang) * 0.55, math.sin(ang) * 0.55, 0.05), (0.40, 0.16, 0.10), shade(granite, 0.85), rot_z=ang)
    b.box((0, 0, 0.06), (1.20, 1.20, 0.12), shade(granite, 0.9), bevel=0.01)
    for z0, z1, hw in [(0.12, 0.34, 0.50), (0.34, 0.60, 0.40), (0.60, 1.02, 0.31)]:
        b.box((0, 0, (z0 + z1) / 2), (2 * hw, 2 * hw, z1 - z0), granite, bevel=0.008)
        b.box((0, 0, z1), (2 * hw + 0.06, 2 * hw + 0.06, 0.03), shade(granite, 1.15))
    for i in range(6):  # granite courses and the lit windows of the pedestal
        b.box((0, -0.312, 0.66 + i * 0.06), (0.62, 0.012, 0.012), shade(granite, 0.7))
    for sx in (-0.16, 0.0, 0.16):
        b.box((sx, -0.316, 0.86), (0.07, 0.012, 0.12), window)
    for sx in (-0.26, -0.09, 0.09, 0.26):  # colonnade
        b.cylinder((sx, -0.32, 0.64), (sx, -0.32, 0.98), 0.014, 0.014, shade(granite, 1.2), seg=6)
    b.box((0, 0, 1.06), (0.74, 0.74, 0.06), shade(granite, 1.2), bevel=0.006)
    # Figure: robe (a cone with drapery folds), torso, head, crown
    zb = 1.08
    b.cylinder((0, 0, zb), (0, 0, zb + 1.0), 0.36, 0.20, green, seg=14)
    for a in range(10):
        ang = a * math.pi * 2 / 10
        b.cylinder((math.cos(ang) * 0.36, math.sin(ang) * 0.36, zb), (math.cos(ang) * 0.20, math.sin(ang) * 0.20, zb + 0.95), 0.04, 0.022, dark_green, seg=5)
    b.cylinder((0, 0, zb + 0.95), (0, 0, zb + 1.30), 0.20, 0.15, green, seg=12)  # torso
    b.sphere((0, 0, zb + 1.42), (0.12, 0.12, 0.13), green, seg=10, rings=6)  # head
    for a in range(7):  # the seven rays
        ang = math.pi * 0.15 + a * math.pi * 0.7 / 6 - math.pi / 2 + math.pi
        dx, dy = math.cos(ang) * 0.20, math.sin(ang) * 0.20
        b.cylinder((0, 0, zb + 1.50), (dx * 1.1, dy * 1.1, zb + 1.50 + 0.10 + abs(math.sin(a * 0.9)) * 0.03), 0.014, 0.004, shade(green, 1.2), seg=4)
    # Raised right arm and torch
    b.cylinder((0.02, 0.12, zb + 1.30), (-0.04, 0.17, zb + 1.72), 0.045, 0.040, green, seg=8)
    b.cylinder((-0.04, 0.17, zb + 1.72), (-0.04, 0.16, zb + 1.98), 0.040, 0.030, green, seg=8)
    b.cylinder((-0.04, 0.16, zb + 1.97), (-0.04, 0.16, zb + 2.12), 0.028, 0.022, green, seg=8)  # torch grip
    b.cylinder((-0.04, 0.16, zb + 2.11), (-0.04, 0.16, zb + 2.15), 0.085, 0.065, gold, seg=10)  # balcony
    b.cylinder((-0.04, 0.16, zb + 2.15), (-0.04, 0.16, zb + 2.20), 0.050, 0.060, gold, seg=10)
    b.sphere((-0.04, 0.16, zb + 2.30), (0.045, 0.045, 0.095), flame, seg=8, rings=5)  # flame
    # Left arm with the tablet
    b.cylinder((0.0, -0.12, zb + 1.28), (0.06, -0.20, zb + 1.0), 0.040, 0.036, green, seg=8)
    b.box((0.10, -0.22, zb + 0.95), (0.20, 0.06, 0.30), dark_green, rot_z=0.2, bevel=0.006)
    return b.finish("statue_of_liberty", BUDGET["statue_of_liberty"], 0.30)


def city_bank() -> bpy.types.Object:
    """Neoclassical bank: stepped stone base, a portico of six fluted columns under a pediment, a frieze, deep cornice and a
    low dome. Plan 1.0 x 0.8."""
    b = Builder()
    stone = lin("#d3cbb9")
    shade_s = shade(stone, 0.8)
    glass = lin("#232a31")
    bronze = lin("#6b5a3a")
    w, d = 1.0, 0.8
    for k in range(4):  # steps
        b.box((0, -d / 2 - 0.03 - 0.05 * (3 - k), 0.02 + 0.02 * k), (0.9, 0.1 + 0.05 * (3 - k) * 0, 0.04 + 0.04 * k), stone, bevel=0.004)
    b.box((0, 0, 0.45), (w, d, 0.9), stone, bevel=0.006)
    for c in range(6):  # portico columns
        x = -0.38 + c * 0.152
        b.cylinder((x, -d / 2 - 0.10, 0.12), (x, -d / 2 - 0.10, 0.80), 0.032, 0.028, shade(stone, 1.1), seg=10)
        b.box((x, -d / 2 - 0.10, 0.82), (0.085, 0.085, 0.035), stone)
    b.box((0, -d / 2 - 0.10, 0.88), (0.98, 0.16, 0.07), stone)  # entablature
    for i in range(8):  # pediment as stacked bars
        t = (i + 0.5) / 8
        b.box((0, -d / 2 - 0.10, 0.92 + t * 0.17), (0.98 * (1 - t) + 0.05, 0.16, 0.022), shade_s)
    for sx in (-0.36, -0.12, 0.12, 0.36):  # tall bank windows
        b.box((sx, -d / 2 - 0.002, 0.45), (0.12, 0.012, 0.42), glass)
    b.box((0, -d / 2 - 0.004, 0.2), (0.22, 0.014, 0.28), bronze)  # bronze doors
    face_boxes(b, w, d, ("x+", "x-", "y+"), [0.3, 0.6], 3, 0.12, 0.24, glass, sill=stone, margin=0.18)
    b.box((0, 0, 0.93), (w + 0.04, d + 0.04, 0.05), stone, bevel=0.005)  # cornice
    b.sphere((0, 0.05, 1.0), (0.22, 0.22, 0.14), lin("#6f9d8e"), seg=12, rings=5)  # copper dome
    b.cylinder((0, 0.05, 1.12), (0, 0.05, 1.22), 0.03, 0.01, bronze, seg=6)
    return b.finish("city_bank", BUDGET["city_bank"], 0.30)


def city_church() -> bpy.types.Object:
    """Brick parish church: a gabled nave with pointed windows, a square bell tower with a tall copper spire, a rose window
    and stone buttresses. Plan 1.0 x 0.7 (tower at the front)."""
    b = Builder()
    brick = lin("#9a5340")
    stone = lin("#cfc6b3")
    glass = lin("#2b3a4a")
    copper = lin("#6f9d8e")
    slate = lin("#3d4048")
    b.box((0, 0.05, 0.25), (0.66, 0.9, 0.5), brick, bevel=0.005)  # nave
    for i in range(7):  # gable roof as stacked bars along y
        t = (i + 0.5) / 7
        b.box((0, 0.05, 0.5 + t * 0.26), (0.72 * (1 - t) + 0.04, 0.96, 0.04), slate)
    for y in (-0.2, 0.05, 0.3):  # pointed windows on both sides
        for s in (-1, 1):
            b.box((s * 0.331, y, 0.28), (0.012, 0.09, 0.2), glass)
            b.box((s * 0.331, y, 0.40), (0.012, 0.06, 0.06), glass)
            b.box((s * 0.34, y + 0.08, 0.2), (0.04, 0.025, 0.4), stone)  # buttress
    b.box((0, -0.62, 0.45), (0.38, 0.38, 0.9), brick, bevel=0.005)  # tower
    for s in (-1, 1):
        b.box((s * 0.19, -0.8, 0.45), (0.05, 0.05, 0.92), stone)
        b.box((s * 0.19, -0.44, 0.45), (0.05, 0.05, 0.92), stone)
    b.box((0, -0.62, 0.92), (0.42, 0.42, 0.05), stone)
    for i in range(8):  # belfry louvres
        b.box((0, -0.62 - 0.19, 0.74 + 0.02 * i), (0.14, 0.012, 0.01), slate)
    b.box((0, -0.62 - 0.19, 0.74), (0.14, 0.012, 0.16), glass)
    b.cylinder((0, -0.62, 0.95), (0, -0.62, 1.55), 0.20, 0.012, copper, seg=4)  # spire
    b.cylinder((0, -0.62, 1.55), (0, -0.62, 1.68), 0.008, 0.008, lin("#d8c27a"), seg=4)
    b.cylinder((0, -0.82, 0.56), (0, -0.84, 0.56), 0.075, 0.075, glass, seg=12)  # rose window
    b.box((0, -0.80, 0.18), (0.14, 0.02, 0.26), lin("#4a2f1f"))  # doors
    return b.finish("city_church", BUDGET["city_church"], 0.30)


def city_glass_slab() -> bpy.types.Object:
    """Modern glass office slab: a long curtain-wall block with a recessed lobby, a stepped crown and a roof plant, grey
    mullions every bay. Plan 1.0 x 0.5."""
    b = Builder()
    blue = lin("#3b7894")
    deep = lin("#1f4358")
    steel = lin("#a7b2ba")
    w, d, h = 1.0, 0.5, 3.4
    b.box((0, 0, 0.12), (w + 0.04, d + 0.04, 0.24), deep)
    b.box((0, 0, 0.24 + (h - 0.24) / 2), (w, d, h - 0.24), blue, bevel=0.004)
    for u in range(-6, 7):
        x = u * w / 13
        for s in (-1, 1):
            b.box((x, s * (d / 2 + 0.004), 0.24 + (h - 0.24) / 2), (0.012, 0.01, h - 0.24), steel)
    for k in range(1, 17):
        z = 0.24 + (h - 0.24) * k / 17
        b.box((0, 0, z), (w + 0.01, d + 0.01, 0.012), steel if k % 4 else deep)
    for s in (-1, 1):
        b.box((s * (w / 2 + 0.004), 0, 0.24 + (h - 0.24) / 2), (0.01, 0.012, h - 0.24), steel)
    b.box((0, 0, h + 0.05), (w * 0.74, d * 0.74, 0.1), steel, bevel=0.005)
    b.box((0, 0, h + 0.13), (w * 0.5, d * 0.5, 0.07), deep, bevel=0.005)
    b.box((0.15, 0, h + 0.22), (0.2, 0.14, 0.11), lin("#c4c9cd"))
    b.cylinder((-0.2, 0, h + 0.17), (-0.2, 0, h + 0.5), 0.012, 0.004, steel, seg=5)
    return b.finish("city_glass_slab", BUDGET["city_glass_slab"], 0.25)


def city_balcony_block() -> bpy.types.Object:
    """Mid-century apartment block: cream brick, a balcony and a window every bay on each floor, a flat roof with a
    parapet and a stair bulkhead. Plan 1.0 x 0.7, ten floors."""
    b = Builder()
    cream = lin("#d9ccb0")
    glass = lin("#26323c")
    rail = lin("#2a2a2c")
    slab = lin("#b8ac92")
    w, d, fh, floors = 1.0, 0.7, 0.3, 10
    top = 0.2 + floors * fh
    b.box((0, 0, top / 2), (w, d, top), cream, bevel=0.005)
    b.box((0, 0, 0.1), (w + 0.02, d + 0.02, 0.2), lin("#7a6e5a"))
    for f in range(floors):
        z = 0.2 + fh * (f + 0.5)
        for c in range(4):
            x = -0.36 + c * 0.24
            b.box((x, -d / 2 - 0.003, z + 0.02), (0.11, 0.012, 0.15), glass)
            if f % 2 == 1:  # balconies on alternate floors
                b.box((x, -d / 2 - 0.05, z - 0.07), (0.20, 0.10, 0.018), slab)
                b.box((x, -d / 2 - 0.098, z - 0.015), (0.20, 0.008, 0.09), rail)
        for y in (-0.16, 0.16):
            b.box((w / 2 + 0.003, y, z + 0.02), (0.012, 0.1, 0.15), glass)
    b.box((0, 0, top + 0.03), (w + 0.04, d + 0.04, 0.06), slab)
    b.box((-0.2, 0.1, top + 0.14), (0.24, 0.2, 0.16), lin("#c9bda3"))
    b.box((0.25, -0.1, top + 0.10), (0.18, 0.18, 0.08), lin("#9aa0a4"))
    return b.finish("city_balcony_block", BUDGET["city_balcony_block"], 0.30)


def city_tenement() -> bpy.types.Object:
    """Red-brick tenement: five narrow floors, heavy cornice, stone lintels, a fire escape on the face and a shop front.
    Plan 0.8 x 0.9 (a narrow lot)."""
    b = Builder()
    brick = lin("#a8472f")
    stone = lin("#d4cab6")
    glass = lin("#232d36")
    iron = lin("#1c1c1e")
    w, d, fh, floors = 0.8, 0.9, 0.34, 5
    top = 0.34 + floors * fh
    b.box((0, 0, top / 2), (w, d, top), brick, bevel=0.005)
    b.box((0, 0, 0.17), (w + 0.02, d + 0.02, 0.34), shade(stone, 0.82))
    for sx in (-0.2, 0.2):
        b.box((sx, -d / 2 - 0.004, 0.16), (0.24, 0.014, 0.22), lin("#e8b96a"))
    zs = [0.34 + fh * (k + 0.5) for k in range(floors)]
    face_boxes(b, w, d, ("y-",), zs, 3, 0.13, 0.22, glass, sill=stone, lintel=stone, margin=0.12)
    face_boxes(b, w, d, ("x+",), zs, 3, 0.13, 0.22, glass, margin=0.12)
    fire_escape(b, -w / 2 - 0.0, 0.0, 0.3, zs[1:], fh)
    for i in range(8):
        b.box((-0.35 + i * 0.1, -d / 2 - 0.035, top - 0.01), (0.05, 0.07, 0.07), stone)
    b.box((0, 0, top + 0.03), (w + 0.08, d + 0.08, 0.07), stone, bevel=0.005)
    b.box((0, 0, top + 0.09), (w, d, 0.05), brick)
    b.box((0.2, 0.2, top + 0.17), (0.14, 0.14, 0.2), shade(brick, 0.85))
    return b.finish("city_tenement", BUDGET["city_tenement"], 0.30)


def city_stepped_tower() -> bpy.types.Object:
    """Limestone setback tower (Rockefeller style): a broad podium, a slab with vertical piers, three setbacks and a flat
    lit crown. Plan 1.0 x 0.6."""
    b = Builder()
    lime = lin("#cfc7b4")
    dark = lin("#1f252b")
    lamp = lin("#f0d49a")
    tiers = [(0.0, 0.6, 0.50, 0.30), (0.6, 2.6, 0.42, 0.25), (2.6, 3.4, 0.32, 0.2), (3.4, 3.9, 0.2, 0.14)]
    for z0, z1, hx, hy in tiers:
        b.box((0, 0, (z0 + z1) / 2), (2 * hx, 2 * hy, z1 - z0), dark, bevel=0.005)
        n = int(hx * 12)
        for i in range(n + 1):
            x = -hx + 2 * hx * i / n
            for s in (-1, 1):
                b.box((x, s * (hy + 0.004), (z0 + z1) / 2), (0.032, 0.012, z1 - z0), lime)
        for s in (-1, 1):
            for j in range(3):
                b.box((s * (hx + 0.004), -hy * 0.6 + j * hy * 0.6, (z0 + z1) / 2), (0.012, 0.032, z1 - z0), lime)
        b.box((0, 0, z1), (2 * hx + 0.04, 2 * hy + 0.04, 0.03), lime)
    b.box((0, 0, 3.97), (0.3, 0.2, 0.1), lamp)
    b.cylinder((0, 0, 4.02), (0, 0, 4.45), 0.02, 0.004, lime, seg=5)
    return b.finish("city_stepped_tower", BUDGET["city_stepped_tower"], 0.25)


def city_garage() -> bpy.types.Object:
    """Open-deck parking garage: concrete floors and columns, a parapet band on each deck, ramps visible at the side and a
    few parked cars. Plan 1.0 x 0.8, six decks."""
    b = Builder()
    conc = lin("#a8a8a2")
    dark = lin("#5b5c5e")
    cars = [lin("#b33a3a"), lin("#e8e8e8"), lin("#2d4f78"), lin("#d9b73a"), lin("#222428")]
    w, d, dh, decks = 1.0, 0.8, 0.26, 6
    for k in range(decks + 1):
        b.box((0, 0, 0.02 + k * dh), (w, d, 0.04), conc)
    for sx in (-0.46, -0.23, 0.0, 0.23, 0.46):
        for sy in (-0.36, 0.0, 0.36):
            b.box((sx, sy, 0.02 + decks * dh / 2), (0.04, 0.04, decks * dh), dark)
    for k in range(decks):
        z = 0.04 + k * dh
        b.box((0, -d / 2 + 0.01, z + 0.05), (w, 0.02, 0.1), conc)
        b.box((0, d / 2 - 0.01, z + 0.05), (w, 0.02, 0.1), conc)
        for s in (-1, 1):
            b.box((s * (w / 2 - 0.01), 0, z + 0.05), (0.02, d, 0.1), conc)
        for c in range(4):
            col = cars[(k + c) % len(cars)]
            b.box((-0.33 + c * 0.22, -0.2, z + 0.04), (0.14, 0.08, 0.05), col, bevel=0.006)
            b.box((-0.33 + c * 0.22, 0.2, z + 0.04), (0.14, 0.08, 0.05), cars[(k + c + 2) % len(cars)], bevel=0.006)
    b.box((0, 0, decks * dh + 0.1), (0.3, 0.3, 0.14), dark)
    b.box((0, -d / 2 - 0.004, decks * dh + 0.02), (0.5, 0.012, 0.09), lin("#2a5da8"))
    return b.finish("city_garage", BUDGET["city_garage"], 0.30)


def city_townhouse_row() -> bpy.types.Object:
    """A terrace of four pastel townhouses: pink, teal, ochre and white, each with a bay window, a stoop, a cornice and
    a different roof line. Plan 1.0 x 0.55."""
    b = Builder()
    colours = [lin("#d9a3a0"), lin("#7fb0a4"), lin("#d8b66a"), lin("#e6e1d3")]
    stone = lin("#cfc6b3")
    glass = lin("#26323c")
    door = lin("#3a2a20")
    d = 0.55
    for i, col in enumerate(colours):
        cx = -0.375 + i * 0.25
        h = 0.78 + 0.07 * ((i * 3) % 4)
        b.box((cx, 0, h / 2), (0.25, d, h), col, bevel=0.004)
        b.box((cx, -d / 2 - 0.03, 0.34), (0.15, 0.06, 0.22), shade(col, 0.95))  # bay window
        b.box((cx, -d / 2 - 0.06, 0.34), (0.13, 0.012, 0.18), glass)
        for z in (0.58, 0.74)[: 2 if h > 0.85 else 1]:
            b.box((cx, -d / 2 - 0.003, z), (0.10, 0.012, 0.12), glass)
        b.box((cx + 0.06, -d / 2 - 0.03, 0.10), (0.1, 0.08, 0.20), stone)  # stoop
        b.box((cx + 0.06, -d / 2 - 0.003, 0.17), (0.06, 0.012, 0.13), door)
        b.box((cx, -d / 2 - 0.02, h + 0.015), (0.27, 0.06, 0.03), stone)  # cornice
        if i % 2 == 0:
            for t in range(3):
                b.box((cx, 0, h + 0.05 + t * 0.03), (0.22 - t * 0.06, d - t * 0.1, 0.03), lin("#5d4a43"))
    return b.finish("city_townhouse_row", BUDGET["city_townhouse_row"], 0.30)


# ---------------------------------------------------------------------------------------------------------------------
# Modern towers of a lit city at dusk and night (Paris La Défense, Lower Manhattan): curved and round glass, lit crowns.
# Colour contract with the city shader (`authoredBuildingMaterial`): bluish dark surfaces are glass (mirror by day, lit
# windows at night, grid follows the arc on curved facades); bright saturated surfaces ("lamp") glow at night; the
# warmth of the window light follows the glass hue (cool blue glass = offices, grey-teal glass = flats).
# ---------------------------------------------------------------------------------------------------------------------


def poly_prism(b: Builder, ring0, z0: float, ring1, z1: float, color) -> None:
    """A convex prism or frustum: `ring0` (x, y points) at z0 and `ring1` (same count) at z1, closed with fans."""
    n = len(ring0)
    bot = [b.bm.verts.new((x, y, z0)) for x, y in ring0]
    top = [b.bm.verts.new((x, y, z1)) for x, y in ring1]
    faces = [b.bm.faces.new((bot[i], bot[(i + 1) % n], top[(i + 1) % n], top[i])) for i in range(n)]
    for ring, z, flip in ((ring0, z0, True), (ring1, z1, False)):
        cx = sum(p[0] for p in ring) / n
        cy = sum(p[1] for p in ring) / n
        c = b.bm.verts.new((cx, cy, z))
        vs = bot if z == z0 and ring is ring0 else top
        for i in range(n):
            a, d = vs[i], vs[(i + 1) % n]
            faces.append(b.bm.faces.new((c, d, a) if flip else (c, a, d)))
    b._paint(faces, color)


def ellipse(rx: float, ry: float, n: int = 20, cx: float = 0.0, cy: float = 0.0, power: float = 2.0):
    """Points of a (super)ellipse: power 2 = ellipse, 4 = a rounded rectangle."""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        pts.append((cx + rx * math.copysign(abs(c) ** (2 / power), c), cy + ry * math.copysign(abs(s) ** (2 / power), s)))
    return pts


def chamfered(hx: float, hy: float, cut: float):
    """A rectangle with its four corners cut (octagon), counter-clockwise."""
    return [(hx - cut, -hy), (hx, -hy + cut), (hx, hy - cut), (hx - cut, hy), (-hx + cut, hy), (-hx, hy - cut), (-hx, -hy + cut), (-hx + cut, -hy)]


def scaled(ring, k: float, dz: float = 0.0):
    return [(x * k, y * k) for x, y in ring]


def arc_prism(b: Builder, cx: float, cy: float, r_out: float, r_in: float, a0: float, a1: float, z0: float, z1, color, seg: int = 14) -> None:
    """A bowed slab: the part of a ring between angles a0 and a1, from z0 to z1 (a number, or a function of the angle:
    the sloping roof of a curved tower). Closed: outer wall, inner wall, roof, floor and both ends."""
    top_at = z1 if callable(z1) else (lambda a, _z=z1: _z)
    angs = [a0 + (a1 - a0) * i / seg for i in range(seg + 1)]

    def ring(r, z_of):
        return [b.bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), z_of(a))) for a in angs]

    ob, ot = ring(r_out, lambda a: z0), ring(r_out, top_at)
    ib, it = ring(r_in, lambda a: z0), ring(r_in, top_at)
    fs = []
    for i in range(seg):
        fs.append(b.bm.faces.new((ob[i], ob[i + 1], ot[i + 1], ot[i])))
        fs.append(b.bm.faces.new((ib[i + 1], ib[i], it[i], it[i + 1])))
        fs.append(b.bm.faces.new((ot[i], ot[i + 1], it[i + 1], it[i])))
        fs.append(b.bm.faces.new((ob[i + 1], ob[i], ib[i], ib[i + 1])))
    fs.append(b.bm.faces.new((ob[0], ib[0], it[0], ot[0])))
    fs.append(b.bm.faces.new((ob[seg], ot[seg], it[seg], ib[seg])))
    b._paint(fs, color)


def city_curved_tower() -> bpy.types.Object:
    """A bowed glass office slab in the manner of the towers of La Défense (Paris): a long convex curtain wall on a
    circle of radius 0.62, horizontal steel bands every few floors, a sloping roof cut at an angle, a glazed podium and
    a roof plant. Plan about 0.95 x 0.5; the arc radius is half the footprint, as the shader's curved grid expects."""
    b = Builder()
    glass = lin("#2a6a96")
    deep = lin("#163f5c")
    steel = lin("#aab8c2")
    dark = lin("#1b2a36")
    R, T = 0.62, 0.30
    cy = -0.40
    a0, a1 = math.radians(40), math.radians(140)
    h = 5.2
    arc_prism(b, 0, cy, R + 0.05, R - T - 0.02, math.radians(32), math.radians(148), 0, 0.34, deep, seg=14)  # podium
    arc_prism(b, 0, cy, R + 0.05, R - T - 0.02, math.radians(32), math.radians(148), 0.34, 0.37, steel, seg=14)
    slope = lambda a: h - 0.55 * (a - a0) / (a1 - a0)  # the roof falls toward one end
    arc_prism(b, 0, cy, R, R - T, a0, a1, 0.37, slope, glass, seg=16)
    z = 0.37
    k = 0
    while z < h - 0.7:
        z += 0.34
        k += 1
        arc_prism(b, 0, cy, R + 0.014, R - 0.004, a0, a1, z, z + 0.022, steel if k % 3 else lin("#d6dde2"), seg=12)
    arc_prism(b, 0, cy, R + 0.02, R - T + 0.02, a0, a1, h - 0.62, h - 0.62 + 0.03, dark, seg=12)  # the last belt, deep shadow
    for a in (a0, a1):  # vertical end mullions, two fins of the curved wall
        b.box((R * math.cos(a), cy + R * math.sin(a), h / 2), (0.03, 0.03, h - 0.3), steel)
    b.box((0.05, cy + R - 0.14, h + 0.02), (0.36, 0.14, 0.14), lin("#c4c9cd"))  # roof plant
    b.cylinder((-0.18, cy + R - 0.12, h - 0.1), (-0.18, cy + R - 0.12, h + 0.55), 0.012, 0.004, steel, seg=5)
    b.box((0, cy + R - 0.02, 0.1), (0.5, 0.05, 0.2), lin("#ffd890"))  # lit lobby at the foot (a lamp)
    return b.finish("city_curved_tower", BUDGET["city_curved_tower"], 0.25)


def city_round_tower() -> bpy.types.Object:
    """A cylindrical glass tower: the round office towers of La Défense and the Hudson. Wide glazed podium, a round
    shaft of radius 0.44 that narrows a little near the top, steel bands every few floors, a domed glass crown, a lit
    ring and a mast with a red beacon. Plan 1.0 across (radius 0.5, as the shader's curved grid expects)."""
    b = Builder()
    glass = lin("#2c6f9c")
    deep = lin("#173f5a")
    steel = lin("#b0bcc6")
    ring0 = ellipse(0.5, 0.5, 22)
    poly_prism(b, ring0, 0, ring0, 0.4, deep)
    poly_prism(b, scaled(ring0, 1.02), 0.4, scaled(ring0, 1.02), 0.43, steel)
    shaft = scaled(ring0, 0.88)
    h = 5.4
    poly_prism(b, shaft, 0.43, scaled(ring0, 0.80), h, glass)
    z = 0.43
    k = 0
    while z < h - 0.6:
        z += 0.36
        k += 1
        t = (z - 0.43) / (h - 0.43)
        r = 0.88 - 0.08 * t
        poly_prism(b, scaled(ring0, r + 0.012), z, scaled(ring0, r + 0.012), z + 0.024, steel if k % 3 else lin("#dfe5e9"))
    poly_prism(b, scaled(ring0, 0.84), h - 0.04, scaled(ring0, 0.84), h + 0.06, steel)
    b.sphere((0, 0, h + 0.06), (0.30, 0.30, 0.14), lin("#4a8db8"), seg=16, rings=5)  # glazed dome
    poly_prism(b, scaled(ring0, 0.60), h + 0.06, scaled(ring0, 0.60), h + 0.1, lin("#ffe9a8"))  # lit ring (a lamp)
    b.cylinder((0, 0, h + 0.15), (0, 0, h + 0.85), 0.018, 0.004, steel, seg=6)
    b.sphere((0, 0, h + 0.87), (0.02, 0.02, 0.02), lin("#ff5a4a"), seg=6, rings=4)
    b.box((0, 0.46, 0.12), (0.34, 0.05, 0.22), lin("#ffd890"))  # lit lobby
    return b.finish("city_round_tower", BUDGET["city_round_tower"], 0.25)


def city_oval_block() -> bpy.types.Object:
    """A wide rounded glass office block (the oval building at the centre of La Défense): three oval tiers with
    horizontal bands, a service bay at the back, a lit entrance and a roof of plant. Plan 1.0 x 0.78."""
    b = Builder()
    glass = lin("#2f6f95")
    deep = lin("#183f58")
    steel = lin("#b3bfc8")
    tiers = [(0.0, 0.5, 0.5, 0.39), (0.5, 1.7, 0.47, 0.36), (1.7, 2.4, 0.41, 0.30)]
    for i, (z0, z1, rx, ry) in enumerate(tiers):
        ring = ellipse(rx, ry, 24, power=3.0)
        poly_prism(b, ring, z0, ring, z1, deep if i == 0 else glass)
        poly_prism(b, scaled(ring, 1.015), z1 - 0.03, scaled(ring, 1.015), z1, steel)
        if i:
            z = z0
            while z < z1 - 0.18:
                z += 0.2
                poly_prism(b, scaled(ring, 1.008), z, scaled(ring, 1.008), z + 0.016, steel)
    top = ellipse(0.30, 0.20, 18, power=3.0)
    poly_prism(b, top, 2.4, top, 2.52, lin("#c4c9cd"))
    b.box((0.08, -0.02, 2.62), (0.24, 0.14, 0.14), lin("#9aa4ac"))
    ring = ellipse(0.415, 0.305, 24, power=3.0)
    poly_prism(b, ring, 2.4, ring, 2.43, lin("#ffe2a0"))  # the lit parapet (a lamp)
    b.box((0, -0.40, 0.14), (0.42, 0.06, 0.24), lin("#ffd890"))  # lit entrance
    return b.finish("city_oval_block", BUDGET["city_oval_block"], 0.25)


def city_lit_apartment() -> bpy.types.Object:
    """A prewar brick apartment block of lower Manhattan: grey-teal glazing between brick piers and floor belts (the
    shader draws the windows, a warm light behind most of them at night), a stone base, a cornice, a stepped top floor
    with a wooden water tank. Plan 0.62 x 0.46."""
    b = Builder()
    brick = lin("#8d5a3d")
    brick_dark = lin("#6e422b")
    stone = lin("#b8aa94")
    glaze = lin("#3b5163")  # grey-teal: the shader lights it with warm windows
    w, d, h = 0.62, 0.46, 3.0
    b.box((0, 0, 0.16), (w + 0.03, d + 0.03, 0.32), stone)  # rusticated stone base
    b.box((0, 0, 0.32 + (h - 0.32) / 2), (w - 0.012, d - 0.012, h - 0.32), glaze)
    n_front, n_side = 9, 6
    for i in range(n_front + 1):
        x = -w / 2 + w * i / n_front
        for s in (-1, 1):
            b.box((x, s * (d / 2 + 0.002), 0.32 + (h - 0.32) / 2), (0.026 if 0 < i < n_front else 0.05, 0.016, h - 0.32), brick if i % 2 else brick_dark)
    for i in range(n_side + 1):
        y = -d / 2 + d * i / n_side
        for s in (-1, 1):
            b.box((s * (w / 2 + 0.002), y, 0.32 + (h - 0.32) / 2), (0.016, 0.026 if 0 < i < n_side else 0.05, h - 0.32), brick if i % 2 else brick_dark)
    floors = int((h - 0.32) / 0.2)
    for k in range(1, floors):
        z = 0.32 + (h - 0.32) * k / floors
        b.box((0, 0, z), (w + 0.012, d + 0.012, 0.018), brick_dark if k % 5 else stone)
    b.box((0, 0, h + 0.02), (w + 0.07, d + 0.07, 0.07), stone, bevel=0.008)  # cornice
    b.box((0, 0, h + 0.28), (w * 0.72, d * 0.7, 0.42), brick)  # stepped top floor
    b.box((0, 0, h + 0.28), (w * 0.72 - 0.012, d * 0.7 - 0.012, 0.36), glaze)
    b.box((0, 0, h + 0.5), (w * 0.76, d * 0.74, 0.04), stone)
    b.box((-0.12, -0.04, h + 0.55), (0.14, 0.12, 0.08), lin("#9a9a94"))
    water_tank(b, 0.12, 0.05, h + 0.52, 0.8)
    b.box((0, -d / 2 - 0.01, 0.16), (0.26, 0.03, 0.2), lin("#ffd890"))  # lit shopfront
    return b.finish("city_lit_apartment", BUDGET["city_lit_apartment"], 0.3)


def city_crown_tower() -> bpy.types.Object:
    """A limestone setback tower with a floodlit gold pyramid crown (the Municipal Building and the Woolworth-type towers
    of the lower Manhattan skyline): three tiers with glazed strips between stone piers, a lantern, a gold pyramid
    and a spire. The crown is a lamp: it glows at night. Plan 0.62 square."""
    b = Builder()
    stone = lin("#c8bca6")
    stone_dark = lin("#9d927e")
    glaze = lin("#3a5a72")
    gold = lin("#ffc247")
    tiers = [(0.0, 2.2, 0.31), (2.2, 3.5, 0.255), (3.5, 4.3, 0.2)]
    for z0, z1, hw in tiers:
        b.box((0, 0, (z0 + z1) / 2), (2 * hw, 2 * hw, z1 - z0), stone, bevel=0.006)
        b.box((0, 0, (z0 + z1) / 2), (2 * hw + 0.004, 2 * hw - 0.07, z1 - z0 - 0.1), glaze)
        b.box((0, 0, (z0 + z1) / 2), (2 * hw - 0.07, 2 * hw + 0.004, z1 - z0 - 0.1), glaze)
        n = 6
        for i in range(n + 1):
            u = -hw + 2 * hw * i / n
            for s in (-1, 1):
                b.box((u, s * (hw + 0.004), (z0 + z1) / 2), (0.03, 0.014, z1 - z0 - 0.04), stone_dark)
                b.box((s * (hw + 0.004), u, (z0 + z1) / 2), (0.014, 0.03, z1 - z0 - 0.04), stone_dark)
        k = int((z1 - z0) / 0.3)
        for j in range(1, k):
            b.box((0, 0, z0 + (z1 - z0) * j / k), (2 * hw + 0.012, 2 * hw + 0.012, 0.014), stone)
        b.box((0, 0, z1), (2 * hw + 0.05, 2 * hw + 0.05, 0.04), stone, bevel=0.008)
    b.box((0, 0, 4.42), (0.34, 0.34, 0.24), stone, bevel=0.01)  # the lantern drum
    b.box((0, 0, 4.42), (0.30, 0.30, 0.16), lin("#ffe9a8"))
    frustum(b, 4.54, 5.35, 0.36, 0.36, 0.03, 0.03, gold)  # the pyramid
    b.cylinder((0, 0, 5.3), (0, 0, 5.85), 0.02, 0.004, lin("#d9c9a0"), seg=5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cylinder((sx * 0.2, sy * 0.2, 4.3), (sx * 0.2, sy * 0.2, 4.55), 0.03, 0.006, gold, seg=4)
    b.box((0, -0.318, 0.14), (0.3, 0.03, 0.22), lin("#ffd890"))  # lit entrance
    return b.finish("city_crown_tower", BUDGET["city_crown_tower"], 0.3)


def city_prism_tower() -> bpy.types.Object:
    """A faceted glass tower with cut corners and a cyan-lit crown (the turquoise towers of the Financial District):
    a chamfered shaft in two steps, steel bands, a glowing crown band and a mast. Plan 0.7 x 0.52."""
    b = Builder()
    glass = lin("#2a7f9e")
    deep = lin("#184a60")
    steel = lin("#a9b8c2")
    glow = lin("#8ff3ff")
    base = chamfered(0.35, 0.26, 0.09)
    poly_prism(b, base, 0, base, 0.36, deep)
    poly_prism(b, scaled(base, 1.02), 0.36, scaled(base, 1.02), 0.39, steel)
    h1, h2 = 3.6, 4.7
    poly_prism(b, scaled(base, 0.94), 0.39, scaled(base, 0.94), h1, glass)
    z = 0.39
    k = 0
    while z < h1 - 0.3:
        z += 0.34
        k += 1
        poly_prism(b, scaled(base, 0.955), z, scaled(base, 0.955), z + 0.02, steel if k % 3 else lin("#d8e0e5"))
    poly_prism(b, scaled(base, 0.98), h1, scaled(base, 0.98), h1 + 0.04, steel)
    poly_prism(b, scaled(base, 0.7), h1 + 0.04, scaled(base, 0.7), h2, glass)
    z = h1 + 0.04
    while z < h2 - 0.3:
        z += 0.34
        poly_prism(b, scaled(base, 0.715), z, scaled(base, 0.715), z + 0.02, steel)
    poly_prism(b, scaled(base, 0.72), h2 - 0.22, scaled(base, 0.72), h2, glow)  # the lit crown band (a lamp)
    poly_prism(b, scaled(base, 0.5), h2, scaled(base, 0.3), h2 + 0.3, lin("#5fb3d0"))
    b.cylinder((0, 0, h2 + 0.3), (0, 0, h2 + 1.0), 0.016, 0.004, steel, seg=5)
    b.box((0, -0.262, 0.13), (0.3, 0.03, 0.2), lin("#ffd890"))
    return b.finish("city_prism_tower", BUDGET["city_prism_tower"], 0.25)


def city_mall() -> bpy.types.Object:
    """Regional shopping centre on its own block (a suburban mall such as Westfield or Parly 2): a long two-storey box of
    pale precast panels (about 150 x 70 m, 14 m high), a glazed barrel-vault atrium over the main entrance with a lit
    sign band and a deep canopy, two anchor stores at the ends with their own taller facades and coloured sign bands,
    a service yard at the back, rooftop air handlers and skylights, and in front a car park of painted bays with lamp
    posts, planted islands and parked cars. Plan 1.0 x 0.86 (building at the back, car park toward -y, the front)."""
    b = Builder()
    panel = lin("#cfc6b4")
    panel2 = lin("#bdb3a0")
    roof = lin("#9a9893")
    glass = lin("#2a6a96")
    steel = lin("#d4d6d8")
    asphalt = lin("#3e3c39")
    paint = lin("#e4e1d6")
    curb = lin("#b9b4a8")
    grass = lin("#4d7a3c")
    lamp = lin("#ffd890")
    sign_a = lin("#ffc247")
    sign_b = lin("#ff7a5c")
    sign_c = lin("#8ff3ff")
    cars = [lin("#b33a3a"), lin("#e8e8e8"), lin("#2d4f78"), lin("#d9b73a"), lin("#28292c"), lin("#7d8a92")]
    W, D = 1.0, 0.86
    # Ground: one asphalt slab under the whole block, a kerbed pavement round the building
    b.box((0, 0, 0.004), (W, D, 0.008), asphalt)
    by0, by1 = 0.02, 0.40  # building depth band (y), the car park is in front (y < by0)
    b.box((0, (by0 + by1) / 2, 0.010), (0.94, by1 - by0 + 0.06, 0.012), curb)
    h = 0.13
    # Main mall: two storeys, pale panels with a darker plinth band and a parapet
    b.box((0, (by0 + by1) / 2 + 0.01, h / 2 + 0.01), (0.62, by1 - by0, h), panel, bevel=0.003)
    b.box((0, by0 + 0.012, 0.035), (0.62, 0.006, 0.05), panel2)  # plinth band
    b.box((0, (by0 + by1) / 2 + 0.01, h + 0.016), (0.63, by1 - by0 + 0.01, 0.012), panel2)  # parapet
    # Shop windows along the front of the gallery (ground floor)
    for k in range(8):
        x = -0.27 + k * 0.077
        if abs(x) < 0.07:
            continue
        b.box((x, by0 + 0.008, 0.045), (0.055, 0.008, 0.045), glass)
    # Central atrium: glazed barrel vault on a glass box, canopy and sign band
    b.box((0, by0 + 0.05, 0.085), (0.15, 0.10, 0.15), glass)
    # Barrel vault: a glass half-cylinder along the gallery (its lower half is inside the roof), steel ribs across it
    b.cylinder((0, by0 + 0.0, h + 0.004), (0, by1 - 0.06, h + 0.004), 0.07, 0.07, glass, seg=14)
    for k in range(6):
        y = by0 + 0.01 + k * (by1 - by0 - 0.08) / 5
        b.cylinder((0, y - 0.003, h + 0.004), (0, y + 0.003, h + 0.004), 0.074, 0.074, steel, seg=14)
    b.box((0, by0 - 0.035, 0.115), (0.22, 0.07, 0.008), steel)  # entrance canopy
    for sx in (-0.1, 0.1):
        b.cylinder((sx, by0 - 0.065, 0.01), (sx, by0 - 0.065, 0.112), 0.004, 0.004, steel, seg=6)
    b.box((0, by0 - 0.002, 0.135), (0.16, 0.008, 0.022), sign_a)  # lit sign band over the doors
    # Anchor stores at both ends: taller, with their own facade and a coloured sign band
    for sx, col in ((-1, sign_b), (1, sign_c)):
        cx = sx * 0.39
        b.box((cx, (by0 + by1) / 2 + 0.01, 0.085), (0.18, by1 - by0 + 0.02, 0.17), panel2, bevel=0.003)
        b.box((cx, by0 - 0.002, 0.09), (0.10, 0.012, 0.08), glass)
        b.box((cx, by0 - 0.005, 0.15), (0.14, 0.010, 0.026), col)
        b.box((cx, (by0 + by1) / 2 + 0.01, 0.176), (0.185, by1 - by0 + 0.025, 0.010), panel)
    # Roof: air handlers, skylight strips
    for k in range(5):
        x = -0.24 + k * 0.12
        b.box((x, by1 - 0.08, h + 0.03), (0.05, 0.04, 0.03), roof, bevel=0.002)
    for sx in (-0.18, 0.18):
        b.box((sx, (by0 + by1) / 2 + 0.02, h + 0.014), (0.16, 0.04, 0.008), glass)
    # Service yard at the back: loading docks
    for k in range(4):
        b.box((-0.15 + k * 0.1, by1 + 0.012, 0.03), (0.06, 0.006, 0.05), lin("#5e5f61"))
    # Car park: painted bays, aisles, planted islands with low hedges, lamp posts and parked cars
    rows = (-0.10, -0.22, -0.34)
    for r, y in enumerate(rows):
        b.box((0, y, 0.0085), (0.86, 0.004, 0.001), paint)  # centre line of the double row
        for k in range(15):
            x = -0.42 + k * 0.06
            if abs(x) < 0.03:
                continue
            for s in (-1, 1):
                b.box((x, y + s * 0.03, 0.0085), (0.003, 0.05, 0.001), paint)
                if (k * 7 + r * 3 + (s + 1)) % 5 != 0:  # most bays are taken
                    col = cars[(k + r * 2 + s) % len(cars)]
                    cy = y + s * 0.03
                    b.box((x + 0.03, cy, 0.016), (0.026, 0.044, 0.014), col, bevel=0.003)
                    b.box((x + 0.03, cy, 0.026), (0.022, 0.024, 0.009), lin("#1e2a33"), bevel=0.002)
        b.box((0, y - 0.065, 0.011), (0.80, 0.014, 0.006), curb)  # island between two rows
        b.box((0, y - 0.065, 0.016), (0.78, 0.010, 0.008), grass)
        for x in (-0.36, 0.0, 0.36):
            b.cylinder((x, y - 0.065, 0.01), (x, y - 0.065, 0.11), 0.0035, 0.0025, steel, seg=6)
            b.box((x, y - 0.065, 0.112), (0.03, 0.006, 0.004), steel)
            b.box((x, y - 0.065, 0.109), (0.026, 0.005, 0.003), lamp)
    # Entrance road and kerbs on the front edge
    b.box((0, -D / 2 + 0.012, 0.011), (W, 0.008, 0.006), curb)
    return b.finish("city_mall", BUDGET["city_mall"], 0.25)


def city_retail_row() -> bpy.types.Object:
    """A one-storey row of neighbourhood stores (a high-street parade): five shop units under one flat roof, each with its
    own glazed front, coloured awning and lit fascia sign (bakery, pharmacy, grocer, florist, bookshop), brick party walls
    proud of the front, a stone cornice and rooftop units. Plan 1.0 x 0.6."""
    b = Builder()
    brick = lin("#8d5a3d")
    stone = lin("#c8bca6")
    glass = lin("#2f6f95")
    warm = lin("#f1c27a")
    roof = lin("#9a9893")
    awnings = [lin("#b0302a"), lin("#2f7a4a"), lin("#c88a22"), lin("#7a3f8a"), lin("#2a4f8a")]
    signs = [lin("#ffd890"), lin("#8fffb0"), lin("#ffc247"), lin("#ffb0e0"), lin("#8ff3ff")]
    w, d, h = 1.0, 0.6, 0.36
    b.box((0, 0, 0.02), (w + 0.04, d + 0.06, 0.04), shade(stone, 0.8), bevel=0.006)  # pavement
    b.box((0, 0.02, h / 2 + 0.03), (w, d - 0.04, h), brick, bevel=0.004)
    n = 5
    uw = w / n
    for k in range(n):
        x = -w / 2 + uw * (k + 0.5)
        fy = -d / 2 + 0.02
        b.box((x, fy - 0.004, 0.15), (uw * 0.80, 0.012, 0.21), warm)  # lit shop window
        b.box((x + uw * 0.28, fy - 0.006, 0.13), (uw * 0.16, 0.010, 0.17), glass)  # door
        b.box((x, fy - 0.008, 0.26), (uw * 0.86, 0.014, 0.012), stone)  # transom
        for j in range(4):  # sloping canvas awning: four strips stepping down and out, then a scalloped valance
            b.box((x, fy - 0.012 - j * 0.02, 0.272 - j * 0.012), (uw * 0.84, 0.022, 0.004), shade(awnings[k], 1.0 + 0.06 * (j % 2)))
        b.box((x, fy - 0.09, 0.225), (uw * 0.84, 0.004, 0.022), shade(awnings[k], 0.85))
        b.box((x, fy - 0.008, 0.325), (uw * 0.78, 0.010, 0.04), signs[k])  # fascia sign
    for k in range(n + 1):  # brick piers between the units
        x = -w / 2 + uw * k
        b.box((x, -d / 2 + 0.02, h / 2 + 0.03), (0.03, 0.03, h), shade(brick, 0.85))
    b.box((0, 0.02, h + 0.04), (w + 0.03, d - 0.01, 0.025), stone, bevel=0.004)  # cornice
    for x in (-0.3, 0.05, 0.32):
        b.box((x, 0.12, h + 0.08), (0.12, 0.1, 0.06), roof, bevel=0.004)
    return b.finish("city_retail_row", BUDGET["city_retail_row"], 0.30)


CITY = {
    "city_mall": city_mall,
    "city_retail_row": city_retail_row,
    "city_skyscraper": city_skyscraper,
    "city_artdeco": city_artdeco,
    "city_brick_apartment": city_brick_apartment,
    "city_shop": city_shop,
    "city_glass_tower": city_glass_tower,
    "city_brownstone": city_brownstone,
    "city_hotel": city_hotel,
    "city_loft": city_loft,
    "city_chrysler": city_chrysler,
    "statue_of_liberty": statue_of_liberty,
    "city_bank": city_bank,
    "city_church": city_church,
    "city_glass_slab": city_glass_slab,
    "city_balcony_block": city_balcony_block,
    "city_tenement": city_tenement,
    "city_stepped_tower": city_stepped_tower,
    "city_garage": city_garage,
    "city_townhouse_row": city_townhouse_row,
    "city_curved_tower": city_curved_tower,
    "city_round_tower": city_round_tower,
    "city_oval_block": city_oval_block,
    "city_lit_apartment": city_lit_apartment,
    "city_crown_tower": city_crown_tower,
    "city_prism_tower": city_prism_tower,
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

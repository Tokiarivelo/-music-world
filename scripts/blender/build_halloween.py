"""Build realistic Halloween 3D models headlessly with Blender (bpy 5).

    ~/.venvs/bpy/bin/python scripts/blender/build_halloween.py [--out apps/web/public/models]

Models: jack_o_lantern (10-lobed ribbed pumpkin), haunted_manor (Gothic Victorian mansion), halloween_ghost
(flowing draped shroud), halloween_monster (winged stone/shadow gargoyle), spooky_tree (gnarled dead oak + lantern),
gothic_tombstone (weathered cross + skull + glowing runes), witch_cauldron (iron pot + bubbling brew).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade  # noqa: E402
from build_ocean import chain, ell, lin, loft  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Euler, Matrix  # noqa: E402

PI = math.pi
BUDGET = {
    "jack_o_lantern": 1800,
    "haunted_manor": 3800,
    "halloween_ghost": 1800,
    "halloween_monster": 2600,
    "spooky_tree": 2400,
    "gothic_tombstone": 1400,
    "witch_cauldron": 1800,
}


def rbox(b: Builder, center, size, color, rot=(0.0, 0.0, 0.0), bevel=0.0):
    m = (
        Matrix.Translation(center)
        @ Euler(rot, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((size[0] / 2, size[1] / 2, size[2] / 2, 1.0))
    )
    verts = b._add(bmesh.ops.create_cube, m, color, size=2.0)
    if bevel > 0:
        edges = {e for v in verts for e in v.link_edges}
        res = bmesh.ops.bevel(b.bm, geom=list(edges) + verts, offset=bevel, segments=2, affect="EDGES", profile=0.6)
        b._paint(res["faces"], color)
    return verts


def jack_o_lantern() -> bpy.types.Object:
    """10-lobed ribbed pumpkin with curled organic stem and glowing carved eyes, nose, and jagged grin."""
    b = Builder()
    orange = lin("#f26518")
    glow = lin("#ffdf59")
    stem_col = lin("#3b5e2b")

    # Ribbed pumpkin body (10 lobes sculpted along radial angle)
    verts = b.sphere((0, 0, 0.34), (0.44, 0.44, 0.34), orange, seg=20, rings=10)
    for v in verts:
        a = math.atan2(v.co.y, v.co.x)
        r = math.hypot(v.co.x, v.co.y)
        lobe = 1.0 + 0.09 * math.cos(a * 10.0)
        # Sunken top & flat bottom
        v.co.x *= lobe
        v.co.y *= lobe
        if v.co.z > 0.56 and r < 0.22:
            v.co.z -= 0.08 * (1.0 - r / 0.22)
        if v.co.z < 0.06:
            v.co.z = 0.02

    # Curled organic stem
    chain(b, [(0, 0, 0.58), (0.02, 0.01, 0.72), (0.08, 0.03, 0.84), (0.14, 0.05, 0.88)], 0.075, 0.032, stem_col, seg=7)

    # Carved glowing eyes (+X front), triangular nose, and jagged grin flush on the face
    for sy in (-0.15, 0.15):
        rbox(b, (0.37, sy, 0.40), (0.06, 0.11, 0.09), glow, rot=(sy * 1.2, 0.0, 0.0))
    b.box((0.39, 0.0, 0.31), (0.05, 0.07, 0.07), glow)
    for idx, gy in enumerate((-0.16, -0.08, 0.0, 0.08, 0.16)):
        gz = 0.19 + 0.022 * (idx % 2)
        b.box((0.37 - abs(gy) * 0.22, gy, gz), (0.06, 0.07, 0.065), glow)

    return b.finish("jack_o_lantern", BUDGET["jack_o_lantern"], 0.32)


def haunted_manor() -> bpy.types.Object:
    """Crooked Gothic Victorian mansion with stone steps, porch pillars, mansard slate roofs, dormer, and witch tower."""
    b = Builder()
    plinth = lin("#362b4a")
    wall = lin("#2a1d3d")
    wall_hi = lin("#3c2a54")
    slate = lin("#191129")
    amber = lin("#ffad33")
    violet = lin("#b56bff")

    # Stone foundation & front steps (+X)
    b.box((0, 0, 0.10), (1.30, 1.06, 0.20), plinth, bevel=0.012)
    b.box((0.72, 0, 0.05), (0.24, 0.42, 0.10), shade(plinth, 0.85))
    b.box((0.64, 0, 0.12), (0.14, 0.38, 0.08), shade(plinth, 0.92))

    # Main Victorian hall + upper mansard story
    b.box((-0.08, 0, 0.56), (1.06, 0.88, 0.72), wall, bevel=0.01)
    b.box((-0.08, 0, 1.04), (1.12, 0.94, 0.26), slate, bevel=0.01)
    # Steep gable roof over main hall
    for side in (-1, 1):
        rbox(b, (-0.08, side * 0.24, 1.32), (1.14, 0.56, 0.05), shade(slate, 0.95 if side == 1 else 0.85), rot=(-side * 0.72, 0, 0))
    # Wrought-iron roof cresting
    b.box((-0.08, 0, 1.50), (1.10, 0.03, 0.06), lin("#120e1a"))

    # Tall crooked bell tower on +Y side
    b.box((0.28, 0.22, 0.96), (0.44, 0.44, 1.56), wall_hi, bevel=0.01)
    b.box((0.28, 0.22, 1.76), (0.50, 0.50, 0.08), plinth)
    b.cylinder((0.28, 0.22, 1.80), (0.31, 0.24, 2.45), 0.32, 0.015, slate, seg=4)

    # Front porch pillars & balcony overhang
    for py in (-0.28, 0.28):
        b.cylinder((0.58, py, 0.16), (0.58, py, 0.62), 0.035, 0.03, lin("#4f3826"), seg=6)
    b.box((0.54, 0, 0.64), (0.26, 0.68, 0.05), slate)

    # Arched oak door & glowing mullioned windows
    b.box((0.46, 0, 0.36), (0.05, 0.22, 0.40), lin("#4a2917"))
    for wz in (0.44, 0.76):
        for wy in (-0.26, 0.26):
            b.box((0.46, wy, wz), (0.04, 0.14, 0.20), amber)
    b.box((0.505, 0.22, 1.46), (0.04, 0.14, 0.22), violet)
    for wx in (-0.34, 0.04):
        b.box((wx, -0.445, 0.56), (0.16, 0.04, 0.24), amber)
        b.box((wx, 0.445, 0.56), (0.16, 0.04, 0.24), amber)

    return b.finish("haunted_manor", BUDGET["haunted_manor"], 0.34)


def halloween_ghost() -> bpy.types.Object:
    """Floating draped sheet ghost with wavy pleated hem, reaching arms, tilted head, and hollow dark eyes."""
    b = Builder()
    sheet = lin("#f2f4ff")
    hem = lin("#b7c4f5")
    void = lin("#141226")

    # Lofted draped shroud from flared wavy hem up to shoulders & head
    stations = [
        (0.08, 0.34, 0.34, 0.0, 0.0),
        (0.28, 0.31, 0.31, 0.0, 0.0),
        (0.55, 0.26, 0.25, 0.0, 0.0),
        (0.82, 0.24, 0.22, 0.0, 0.0),
        (1.02, 0.18, 0.18, 0.0, 0.0),
        (1.16, 0.22, 0.22, 0.0, 0.02),
        (1.30, 0.18, 0.18, 0.0, 0.03),
        (1.38, 0.02, 0.02, 0.0, 0.03),
    ]
    # Note: loft() builds along +X, so we build upright by using Builder spheres/cylinders + pleated folds!
    # Draped body cone + 8 vertical cloth folds
    b.cylinder((0, 0, 0.10), (0, 0, 1.05), 0.36, 0.18, sheet, seg=14)
    for k in range(8):
        a = k * 2 * PI / 8
        rx = math.cos(a)
        ry = math.sin(a)
        b.cylinder(
            (rx * 0.31, ry * 0.31, 0.06 + 0.04 * (k % 2)),
            (rx * 0.16, ry * 0.16, 0.98),
            0.09,
            0.05,
            hem if k % 2 else sheet,
            seg=6,
        )
    # Round tilted head
    b.sphere((0.03, 0, 1.18), (0.21, 0.20, 0.22), sheet, seg=12, rings=8)
    # Reaching draped arms (+X forward)
    for sy in (-1, 1):
        chain(b, [(0.02, sy * 0.16, 0.92), (0.22, sy * 0.28, 0.90), (0.38, sy * 0.24, 0.96)], 0.08, 0.045, sheet, seg=6)
    # Hollow dark eyes & spooky O-mouth (+X face)
    for sy in (-0.075, 0.075):
        b.sphere((0.21, sy, 1.22), (0.045, 0.038, 0.055), void, seg=6, rings=5)
    b.sphere((0.22, 0.0, 1.11), (0.045, 0.042, 0.065), void, seg=6, rings=5)

    return b.finish("halloween_ghost", BUDGET["halloween_ghost"], 0.22)


def halloween_monster() -> bpy.types.Object:
    """Winged stone/shadow gargoyle monster on a pedestal: hunched torso, horns, glowing eyes, spread wings, claws."""
    b = Builder()
    plinth = lin("#3b3747")
    hide = lin("#2d2738")
    horn = lin("#8f839c")
    eye = lin("#ff6a1a")

    # Cracked stone pedestal
    b.box((0, 0, 0.12), (0.74, 0.68, 0.24), plinth, bevel=0.016)
    b.box((0, 0, 0.28), (0.62, 0.56, 0.10), shade(plinth, 0.85), bevel=0.01)

    # Crouched legs + muscular hunched torso
    for sy in (-0.18, 0.18):
        chain(b, [(-0.06, sy, 0.34), (0.06, sy, 0.50), (0.14, sy * 0.8, 0.34)], 0.08, 0.055, hide, seg=6)
    b.sphere((0.02, 0, 0.68), (0.24, 0.22, 0.28), hide, seg=10, rings=7)
    b.sphere((0.18, 0, 0.96), (0.16, 0.15, 0.16), shade(hide, 1.15), seg=10, rings=6)

    # Curved horns & glowing amber eyes
    for sy in (-1, 1):
        chain(b, [(0.16, sy * 0.08, 1.08), (0.10, sy * 0.18, 1.24), (0.02, sy * 0.22, 1.34)], 0.045, 0.015, horn, seg=6)
        b.sphere((0.32, sy * 0.06, 0.98), (0.032, 0.028, 0.028), eye, seg=5, rings=4)
        # Clawed arms reaching forward
        chain(b, [(0.10, sy * 0.20, 0.78), (0.28, sy * 0.26, 0.62), (0.32, sy * 0.22, 0.38)], 0.065, 0.035, hide, seg=6)
        # Spread bat wings (connected spar + webbed membrane)
        chain(b, [(-0.06, sy * 0.12, 0.78), (-0.22, sy * 0.42, 1.06), (-0.36, sy * 0.62, 0.90)], 0.045, 0.02, horn, seg=5)
        rbox(b, (-0.18, sy * 0.34, 0.88), (0.28, 0.44, 0.025), shade(hide, 0.9), rot=(sy * 0.45, -0.25, sy * 0.45))

    return b.finish("halloween_monster", BUDGET["halloween_monster"], 0.35)


def spooky_tree() -> bpy.types.Object:
    """Gnarled twisted dead oak with flaring roots, crooked forked branches, and hanging glowing lantern."""
    b = Builder()
    bark = lin("#2b1c22")
    bark_d = lin("#1f1419")
    lantern = lin("#ff9429")

    # Root flares
    for k in range(5):
        a = k * 2 * PI / 5 + 0.3
        chain(b, [(0, 0, 0.22), (math.cos(a) * 0.26, math.sin(a) * 0.26, 0.06), (math.cos(a) * 0.40, math.sin(a) * 0.40, 0.02)], 0.09, 0.03, bark_d, seg=5)
    # Twisted trunk + 3 crooked branches
    chain(b, [(0, 0, 0.02), (0.04, -0.03, 0.48), (-0.03, 0.04, 0.95), (0.02, 0.02, 1.32)], 0.18, 0.075, bark, seg=7)
    chain(b, [(-0.01, 0.02, 0.86), (0.26, 0.22, 1.18), (0.48, 0.32, 1.36)], 0.075, 0.022, bark, seg=6)
    chain(b, [(-0.02, 0.03, 0.95), (-0.28, -0.18, 1.28), (-0.44, -0.26, 1.50)], 0.07, 0.02, bark, seg=6)
    chain(b, [(0.02, 0.01, 1.12), (0.24, -0.28, 1.42), (0.36, -0.40, 1.56)], 0.055, 0.018, bark, seg=5)

    # Hanging glowing lantern
    b.cylinder((0.36, 0.26, 1.05), (0.36, 0.26, 1.24), 0.012, 0.012, lin("#1a1621"), seg=4)
    b.sphere((0.36, 0.26, 0.98), (0.09, 0.09, 0.11), lantern, seg=8, rings=6)

    return b.finish("spooky_tree", BUDGET["spooky_tree"], 0.38)


def gothic_tombstone() -> bpy.types.Object:
    """Tilted weathered headstone on mossy plinth with carved cross, skull relief, and glowing spectral rune."""
    b = Builder()
    moss = lin("#3b4a36")
    stone = lin("#5c566e")
    rune = lin("#5eff7a")

    b.box((0, 0, 0.09), (0.64, 0.38, 0.18), moss, bevel=0.014)
    rbox(b, (0, 0, 0.54), (0.46, 0.18, 0.74), stone, rot=(0.0, 0.08, 0.0), bevel=0.016)
    rbox(b, (-0.03, 0, 0.92), (0.36, 0.16, 0.18), shade(stone, 0.9), rot=(0.0, 0.08, 0.0))
    # Carved glowing cross / rune protruding cleanly on +X face
    rbox(b, (0.12, 0, 0.60), (0.035, 0.06, 0.32), rune, rot=(0.0, 0.08, 0.0))
    rbox(b, (0.125, 0, 0.67), (0.035, 0.20, 0.055), rune, rot=(0.0, 0.08, 0.0))

    return b.finish("gothic_tombstone", BUDGET["gothic_tombstone"], 0.36)


def witch_cauldron() -> bpy.types.Object:
    """Cast-iron cauldron on 3 curved legs with thick rolled rim, glowing toxic-green brew, and rising bubbles."""
    b = Builder()
    iron = lin("#1c1824")
    rim = lin("#2c2638")
    brew = lin("#5eff7a")

    # 3 iron legs
    for k in range(3):
        a = k * 2 * PI / 3
        b.cylinder((math.cos(a) * 0.28, math.sin(a) * 0.28, 0.0), (math.cos(a) * 0.20, math.sin(a) * 0.20, 0.18), 0.045, 0.055, iron, seg=6)
    # Rounded iron belly + horizontal rolled rim
    b.sphere((0, 0, 0.36), (0.40, 0.40, 0.30), iron, seg=12, rings=8)
    b.cylinder((0, 0, 0.54), (0, 0, 0.61), 0.32, 0.35, rim, seg=14)
    # Glowing bubbling brew
    b.cylinder((0, 0, 0.55), (0, 0, 0.59), 0.28, 0.28, brew, seg=12)
    for bx, by, bz, br in ((0.06, 0.05, 0.64, 0.06), (-0.09, -0.04, 0.72, 0.045), (0.02, -0.09, 0.80, 0.035)):
        b.sphere((bx, by, bz), (br, br, br), lin("#a6ffad"), seg=7, rings=5)

    return b.finish("witch_cauldron", BUDGET["witch_cauldron"], 0.32)


HALLOWEEN = {
    "jack_o_lantern": jack_o_lantern,
    "haunted_manor": haunted_manor,
    "halloween_ghost": halloween_ghost,
    "halloween_monster": halloween_monster,
    "spooky_tree": spooky_tree,
    "gothic_tombstone": gothic_tombstone,
    "witch_cauldron": witch_cauldron,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(HALLOWEEN)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = HALLOWEEN[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:18s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

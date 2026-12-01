"""Build the zoo models headlessly with Blender (bpy 5): an entrance arch and four animals.

    ~/.venvs/bpy/bin/python scripts/blender/build_zoo.py [--out apps/web/public/models] [--only elephant]

African elephant (grey, trunk, ears, tusks), giraffe (long neck, patched coat, ossicones), plains zebra (black and white
stripes, dark mane), lion (tawny, dark mane), and a brick entrance arch with a painted sign. Length along +X, head toward
+X, base on z = 0, one mesh, raw vertex colours (`build_ocean.lin`).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade, tint  # noqa: E402
from build_ocean import chain, countershade, ell, lin, loft, mix  # noqa: E402

PI = math.pi
BUDGET = {"elephant": 2300, "giraffe": 2200, "zebra": 2000, "lion": 2000, "zoo_gate": 1800}


def legs(b, pts, r0, r1, col, hoof=None):
    for i, (x, y, top) in enumerate(pts):
        chain(b, [(x, y, top), (x, y, top * 0.5), (x, y, 0.02)], r0, r1, tint(col, i + 1, 0.04), seg=7)
        if hoof is not None:
            ell(b, (x, y, 0.02), (r1 * 1.3, r1 * 1.3, 0.025), hoof, seg=7, rings=3)


def elephant() -> bpy.types.Object:
    """Grey African elephant (1.0 long x 0.62 wide x 0.8 high): barrel body, pillar legs, big ears, trunk, tusks.
    Editable parts (spec 13-authored-models): body, legs, head, trunk, ears, tusks, eyes, tail; the skin keeps its own
    natural colour (no `mw:` material), so the default look does not change."""
    b = Builder()
    skin = lin("#a09c95")
    dark = lin("#85817a")
    ivory = lin("#efe7d2")
    st = [(-0.42, 0.0, 0.0, 0, 0.5), (-0.38, 0.17, 0.2, 0, 0.5), (-0.2, 0.3, 0.27, 0, 0.52), (0.05, 0.31, 0.28, 0, 0.52), (0.27, 0.28, 0.25, 0, 0.5), (0.4, 0.18, 0.18, 0, 0.48), (0.44, 0.0, 0.0, 0, 0.47)]
    b.part("body")
    loft(b, st, countershade(dark, skin, 0.0, 0.8), seg=12)
    b.part("legs")
    legs(b, [(-0.27, 0.15, 0.36), (-0.27, -0.15, 0.36), (0.22, 0.15, 0.36), (0.22, -0.15, 0.36)], 0.095, 0.085, skin, hoof=lin("#d9d2c0"))
    b.part("head")
    ell(b, (0.5, 0, 0.55), (0.17, 0.15, 0.17), skin, seg=10, rings=6)  # head
    b.part("trunk")
    chain(b, [(0.6, 0, 0.5), (0.68, 0, 0.36), (0.7, 0, 0.2), (0.64, 0, 0.1)], 0.075, 0.035, dark, seg=8)  # trunk
    for s in (-1, 1):
        side = "left" if s < 0 else "right"
        b.part(f"ear_{side}")
        ell(b, (0.45, s * 0.2, 0.55), (0.03, 0.15, 0.17), tint(dark, s + 3, 0.05), rot=(0.0, 0.0, s * 0.3), seg=10, rings=5)  # ears
        b.part(f"tusk_{side}")
        chain(b, [(0.6, s * 0.07, 0.46), (0.72, s * 0.09, 0.4), (0.78, s * 0.08, 0.5)], 0.028, 0.008, ivory, seg=6)  # tusks
        b.part(f"eye_{side}")
        ell(b, (0.56, s * 0.08, 0.6), (0.02, 0.02, 0.02), lin("#1d1a18"), seg=5, rings=3)  # eyes
    b.part("tail")
    chain(b, [(-0.42, 0, 0.5), (-0.5, 0, 0.42), (-0.52, 0, 0.3)], 0.02, 0.01, dark, seg=5)  # tail
    # Parameters (spec 13-authored-models, phase 2): shape keys the editor sliders drive, and points to place things at.
    b.morph("gros", (1.08, 1.3, 1.08))
    b.morph("haut", (1.0, 1.0, 1.3))
    b.morph("large", (1.0, 1.35, 1.0))
    b.anchor("trunk_tip", (0.64, 0.0, 0.1))
    b.anchor("back", (-0.05, 0.0, 0.8))
    return b.finish("elephant", BUDGET["elephant"], 0.3)


def giraffe() -> bpy.types.Object:
    """Giraffe (0.55 long x 0.26 wide x 1.15 high): short sloping back, very long legs and neck, tan coat with brown patches."""
    b = Builder()
    tan = lin("#d9a755")
    patch = lin("#8a5a2b")
    cream = lin("#f0dcb0")

    def coat(p, n):
        cell = (math.sin(p.x * 22) * math.sin(p.y * 26 + 1.0) + math.sin(p.z * 20 + p.x * 9)) > 0.45
        return mix(tan, patch, 0.85) if cell else mix(tan, cream, max(0.0, (-n.z - 0.2) * 1.2))

    st = [(-0.27, 0.0, 0.0, 0, 0.62), (-0.24, 0.1, 0.1, 0, 0.63), (-0.05, 0.14, 0.12, 0, 0.66), (0.14, 0.14, 0.11, 0, 0.67), (0.26, 0.08, 0.08, 0, 0.66), (0.29, 0.0, 0.0, 0, 0.65)]
    loft(b, st, coat, seg=10)
    legs(b, [(-0.16, 0.07, 0.56), (-0.16, -0.07, 0.56), (0.19, 0.06, 0.56), (0.19, -0.06, 0.56)], 0.034, 0.024, tan, hoof=lin("#3a2a1c"))
    chain(b, [(0.2, 0, 0.7), (0.3, 0, 0.88), (0.36, 0, 1.04), (0.4, 0, 1.12)], 0.06, 0.036, lambda t: mix(tan, patch, 0.8) if int(t * 7) % 2 else tan, seg=8)  # neck
    ell(b, (0.46, 0, 1.15), (0.09, 0.05, 0.05), tan, rot=(0.0, 0.25, 0.0), seg=9, rings=5)  # head
    ell(b, (0.54, 0, 1.12), (0.04, 0.035, 0.03), lin("#7a5233"), seg=7, rings=4)  # muzzle
    for s in (-1, 1):
        chain(b, [(0.4, s * 0.03, 1.18), (0.4, s * 0.035, 1.26)], 0.012, 0.01, lin("#5b3d22"), seg=5, tip=lin("#3a2a1c"))  # ossicones
        ell(b, (0.44, s * 0.06, 1.2), (0.03, 0.012, 0.02), tan, rot=(0.0, 0.0, s * 0.5), seg=6, rings=3)  # ears
        ell(b, (0.48, s * 0.045, 1.17), (0.012, 0.012, 0.012), lin("#1d1a18"), seg=5, rings=3)
    chain(b, [(-0.27, 0, 0.62), (-0.32, 0, 0.5), (-0.33, 0, 0.36)], 0.012, 0.006, tan, seg=5, tip=lin("#3a2a1c"))
    return b.finish("giraffe", BUDGET["giraffe"], 0.3)


def zebra() -> bpy.types.Object:
    """Plains zebra (0.9 long x 0.28 wide x 0.65 high): a stocky horse, black and white stripes, upright dark mane."""
    b = Builder()
    white = lin("#f1efe8")
    black = lin("#1b1b1d")

    def stripes(p, n):
        s = math.sin(p.x * 52 + p.z * 9) + 0.5 * math.sin(p.z * 30)
        return black if s > 0.1 else white

    st = [(-0.4, 0.0, 0.0, 0, 0.4), (-0.36, 0.13, 0.12, 0, 0.42), (-0.15, 0.17, 0.13, 0, 0.44), (0.1, 0.17, 0.13, 0, 0.44), (0.28, 0.14, 0.1, 0, 0.45), (0.36, 0.0, 0.0, 0, 0.46)]
    loft(b, st, stripes, seg=10)
    legs(b, [(-0.27, 0.07, 0.3), (-0.27, -0.07, 0.3), (0.22, 0.06, 0.3), (0.22, -0.06, 0.3)], 0.032, 0.024, white, hoof=black)
    chain(b, [(0.26, 0, 0.5), (0.38, 0, 0.64), (0.44, 0, 0.7)], 0.07, 0.045, lambda t: black if int(t * 6) % 2 == 0 else white, seg=8)  # neck
    ell(b, (0.56, 0, 0.7), (0.13, 0.05, 0.06), mix(white, black, 0.2), rot=(0.0, 0.5, 0.0), seg=9, rings=5)  # head
    ell(b, (0.64, 0, 0.64), (0.05, 0.045, 0.04), lin("#3a3330"), seg=7, rings=4)  # muzzle
    for i in range(6):
        t = i / 5
        ell(b, (0.28 + 0.15 * t, 0, 0.64 + 0.07 * t), (0.03, 0.012, 0.04), black, seg=5, rings=3)  # mane
    for s in (-1, 1):
        ell(b, (0.5, s * 0.04, 0.78), (0.016, 0.014, 0.04), black, seg=5, rings=3)  # ears
        ell(b, (0.58, s * 0.05, 0.72), (0.012, 0.012, 0.012), lin("#0d0d0d"), seg=5, rings=3)
    chain(b, [(-0.4, 0, 0.4), (-0.47, 0, 0.3), (-0.48, 0, 0.16)], 0.016, 0.01, black, seg=5)
    return b.finish("zebra", BUDGET["zebra"], 0.3)


def lion() -> bpy.types.Object:
    """Male lion (0.9 long x 0.3 wide x 0.45 high): tawny low body, big dark mane, tufted tail."""
    b = Builder()
    fur = lin("#c99a55")
    pale = lin("#e6cfa3")
    mane = lin("#6a3f1c")
    st = [(-0.38, 0.0, 0.0, 0, 0.27), (-0.34, 0.09, 0.09, 0, 0.28), (-0.1, 0.13, 0.13, 0, 0.28), (0.12, 0.14, 0.13, 0, 0.28), (0.26, 0.11, 0.1, 0, 0.28), (0.3, 0.0, 0.0, 0, 0.28)]
    loft(b, st, countershade(fur, pale, 0.0, 0.7), seg=10)
    legs(b, [(-0.26, 0.09, 0.2), (-0.26, -0.09, 0.2), (0.2, 0.09, 0.22), (0.2, -0.09, 0.22)], 0.05, 0.04, fur, hoof=shade(fur, 0.8))
    ell(b, (0.34, 0, 0.3), (0.16, 0.19, 0.19), mane, seg=11, rings=7, amp=0.12, seed=3)  # mane
    ell(b, (0.46, 0, 0.27), (0.1, 0.085, 0.085), fur, seg=9, rings=6)  # face
    ell(b, (0.54, 0, 0.24), (0.04, 0.05, 0.035), pale, seg=7, rings=4)  # muzzle
    ell(b, (0.57, 0, 0.26), (0.015, 0.02, 0.015), lin("#2a1a14"), seg=5, rings=3)  # nose
    for s in (-1, 1):
        ell(b, (0.42, s * 0.08, 0.35), (0.028, 0.025, 0.028), fur, seg=6, rings=4)  # ears
        ell(b, (0.51, s * 0.05, 0.3), (0.012, 0.012, 0.012), lin("#1d1a18"), seg=5, rings=3)
    chain(b, [(-0.37, 0, 0.28), (-0.5, 0, 0.3), (-0.58, 0, 0.2)], 0.025, 0.012, fur, seg=6, tip=mane)
    return b.finish("lion", BUDGET["lion"], 0.3)


def zoo_gate() -> bpy.types.Object:
    """The zoo entrance: two brick piers with stone caps, an arched sign board painted green with an orange lion
    medallion, wrought-iron bars either side (1.0 wide x 0.12 deep x 0.62 high)."""
    b = Builder()
    brick = lin("#a2553a")
    stone = lin("#cfc8b8")
    green = lin("#2f6b3a")
    gold = lin("#e8a23a")
    iron = lin("#26262b")
    for i, sx in enumerate((-0.42, 0.42)):
        b.box((sx, 0, 0.26), (0.14, 0.12, 0.52), tint(brick, i + 1, 0.07), bevel=0.008)
        b.box((sx, 0, 0.54), (0.17, 0.15, 0.04), stone, bevel=0.006)
        b.cylinder((sx, 0, 0.56), (sx, 0, 0.64), 0.055, 0.015, stone, seg=8)
    for k, (x, z) in enumerate(((-0.28, 0.5), (-0.14, 0.56), (0.0, 0.59), (0.14, 0.56), (0.28, 0.5))):
        b.box((x, 0, z), (0.16, 0.06, 0.1), green, bevel=0.006, rot_z=0.0)
    b.box((0, 0.034, 0.56), (0.42, 0.012, 0.09), shade(green, 1.2), bevel=0.003)  # sign panel
    for k in range(3):
        b.box((-0.1 + k * 0.1, 0.044, 0.56), (0.05, 0.01, 0.05), gold, bevel=0.002)  # letters
    ell(b, (0, 0.05, 0.45), (0.05, 0.012, 0.05), gold, seg=9, rings=5)  # medallion
    for sx in (-1, 1):
        for k in range(4):
            x = sx * (0.18 + k * 0.05)
            b.cylinder((x, 0, 0.0), (x, 0, 0.4 + 0.015 * (k % 2)), 0.008, 0.008, iron, seg=5)
            ell(b, (x, 0, 0.42 + 0.015 * (k % 2)), (0.011, 0.011, 0.018), iron, seg=5, rings=3)
        b.box((sx * 0.28, 0, 0.06), (0.24, 0.016, 0.02), iron, bevel=0.002)
        b.box((sx * 0.28, 0, 0.3), (0.24, 0.016, 0.02), iron, bevel=0.002)
    return b.finish("zoo_gate", BUDGET["zoo_gate"], 0.3)


MODELS = {"elephant": elephant, "giraffe": giraffe, "zebra": zebra, "lion": lion, "zoo_gate": zoo_gate}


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

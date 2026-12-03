"""Build the zoo models headlessly with Blender (bpy 5): an entrance arch and four animals.

    ~/.venvs/bpy/bin/python scripts/blender/build_zoo.py [--out apps/web/public/models] [--only elephant]

African bush elephant (dusty grey-brown hide, trunk with rings, big ears, tusks), reticulated giraffe (chestnut polygon
patches on cream, long patterned neck, ossicones), plains zebra (black and white stripes that follow the body, an upright
mane), male lion (tawny coat, a mane in dark brown and gold) and a brick entrance arch with a painted sign.
References: Wikimedia Commons photographs (`docs/reference/zoo/<model>/`, git-ignored; licences in `sources.json`).
Length along +X, head toward +X, base on z = 0, one mesh, raw vertex colours (`build_ocean.lin`). Coats are painted face by
face from a function of the position (patches, stripes, dust), so no big part is a single flat colour.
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
from realistic_parts import cells, hv, masonry, ring_tube, rbox, vary  # noqa: E402

PI = math.pi
BUDGET = {"elephant": 2300, "giraffe": 2200, "zebra": 2000, "lion": 2000, "zoo_gate": 1800}


def leg(b, x, y, top, knee, col_fn, r_top, r_mid, r_low, hoof, n=6, seg=7, fwd=0.0):
    """A leg: a smooth tube from the body down through a knee to the ankle, a hoof or foot at the ground."""
    pts = [(x, y, top), (x + fwd * 0.4, y, (top + knee) / 2), (x + fwd, y, knee), (x + fwd * 0.3, y, knee * 0.5), (x, y, 0.025)]
    ring_tube(b, pts, [r_top, r_mid, r_mid * 0.9, r_low, r_low * 1.1], col_fn, seg=seg, n=n)
    ell(b, (x + 0.01, y, 0.022), (r_low * 1.5, r_low * 1.3, 0.026), hoof, seg=seg, rings=3)


def elephant() -> bpy.types.Object:
    """African bush elephant after the reference photo (1.3 long incl. trunk x 0.6 wide x 0.8 high): a barrel body with a dipping
    back and a high rump, pillar legs with toenails, a domed head with big fan ears, a long trunk with wrinkle rings that curls at
    the tip, curved ivory tusks, a thin tail with a tuft. Hide in dusty grey-brown with lighter dust patches on the back and
    darker belly, wrinkles in the trunk and legs.
    Editable parts (spec 13-authored-models): body, legs, head, trunk, ears, tusks, eyes, tail; the skin keeps its own
    natural colour (no `mw:` material), so the default look does not change."""
    b = Builder()
    skin = lin("#8f8a82")
    dust = lin("#b8a98f")
    dark = lin("#736e67")
    ivory = lin("#efe7d2")
    nail = lin("#cfc7b4")

    def hide(p, n, t=0.0):
        d = max(0.0, hv(int(p.x * 13), int(p.y * 13), int(p.z * 13), 3))
        low = max(0.0, (0.42 - p.z) / 0.3)
        c = mix(skin, dust, min(1.0, 0.45 * d + 0.5 * low + 0.2 * max(0.0, n.z)))
        c = vary(c, 0.07, int(p.x * 30), int(p.z * 30), int(p.y * 30))
        return mix(c, dark, 0.4 * max(0.0, -n.z - 0.25))

    st = [(-0.46, 0.0, 0.0, 0, 0.5), (-0.43, 0.14, 0.13, 0, 0.5), (-0.36, 0.22, 0.2, 0, 0.53), (-0.24, 0.265, 0.25, 0, 0.53), (0.04, 0.27, 0.27, 0, 0.5), (0.18, 0.28, 0.27, 0, 0.52), (0.3, 0.26, 0.24, 0, 0.55), (0.4, 0.21, 0.19, 0, 0.57), (0.45, 0.14, 0.13, 0, 0.58), (0.48, 0.0, 0.0, 0, 0.58)]
    b.part("body")
    loft(b, st, lambda p, n: hide(p, n), seg=10)
    b.part("legs")
    for i, (x, y, fwd) in enumerate(((-0.27, 0.15, -0.015), (-0.27, -0.15, -0.015), (0.2, 0.15, 0.01), (0.2, -0.15, 0.01))):
        leg(b, x, y, 0.42, 0.2, lambda p, n, t: hide(p, n), 0.115, 0.09, 0.08, vary(dark, 0.08, i, 1), n=4, seg=6, fwd=fwd)
        ell(b, (x + 0.085, y, 0.03), (0.02, 0.06, 0.022), nail, seg=5, rings=3)  # the toenails, as one pale strip
    b.part("head")
    ell(b, (0.5, 0, 0.55), (0.17, 0.15, 0.17), skin, seg=8, rings=6, amp=0.05, seed=2)
    ell(b, (0.5, 0, 0.66), (0.11, 0.11, 0.09), mix(skin, dust, 0.3), seg=8, rings=5)  # the domed forehead
    ell(b, (0.56, 0, 0.47), (0.08, 0.1, 0.08), dark, seg=6, rings=4)  # the root of the trunk and the mouth
    b.part("trunk")
    tpts = [(0.6, 0, 0.5), (0.68, 0, 0.4), (0.72, 0, 0.27), (0.7, 0, 0.15), (0.64, 0, 0.09), (0.59, 0, 0.12)]
    ring_tube(b, tpts, [0.085, 0.07, 0.055, 0.045, 0.036, 0.03], lambda p, n, t: shade(mix(skin, dark, 0.35), 0.82 + 0.22 * (int(t * 10) % 2)), seg=7, n=10)
    for s in (-1, 1):
        side = "left" if s < 0 else "right"
        b.part(f"ear_{side}")
        ell(b, (0.43, s * 0.22, 0.55), (0.028, 0.16, 0.19), vary(mix(skin, lin("#a58f89"), 0.35), 0.1, s + 3, 2), rot=(0.0, 0.0, s * 0.35), seg=8, rings=5, amp=0.04, seed=s + 5)
        b.part(f"tusk_{side}")
        ring_tube(b, [(0.6, s * 0.07, 0.45), (0.7, s * 0.09, 0.37), (0.78, s * 0.085, 0.43), (0.8, s * 0.08, 0.53)], [0.034, 0.028, 0.018, 0.005], lambda p, n, t: shade(ivory, 0.9 + 0.1 * t), seg=5, n=5)
        b.part(f"eye_{side}")
        ell(b, (0.58, s * 0.11, 0.6), (0.018, 0.018, 0.018), lin("#1d1a18"), seg=5, rings=3)
    b.part("tail")
    ring_tube(b, [(-0.44, 0, 0.5), (-0.5, 0, 0.42), (-0.52, 0, 0.3)], [0.026, 0.018, 0.012], lambda p, n, t: dark, seg=5, n=5)
    ell(b, (-0.52, 0, 0.26), (0.02, 0.02, 0.04), lin("#3a3430"), seg=5, rings=3)
    # Parameters (spec 13-authored-models, phase 2): shape keys the editor sliders drive, and points to place things at.
    b.morph("gros", (1.08, 1.3, 1.08))
    b.morph("haut", (1.0, 1.0, 1.3))
    b.morph("large", (1.0, 1.35, 1.0))
    b.anchor("trunk_tip", (0.64, 0.0, 0.1))
    b.anchor("back", (-0.05, 0.0, 0.8))
    return b.finish("elephant", BUDGET["elephant"], 0.3)


def giraffe() -> bpy.types.Object:
    """Reticulated giraffe after the photo (0.9 long x 0.26 wide x 1.3 high): a short body sloping from high withers to the
    rump, very long slender legs with dark hooves, a long gently curved neck with a short dark mane, a small head with a
    dark muzzle, two tufted ossicones and ears. The coat is chestnut polygon patches (three tones) on cream, in
    Voronoi cells that run on over the neck and legs; the belly and lower legs are pale."""
    b = Builder()
    cream = lin("#f0e2bc")
    tones = [lin("#7a3f1e"), lin("#92532a"), lin("#a8662f")]
    dark = lin("#3a2619")

    def coat(p, n, t=0.0):
        cid, margin = cells(p, 0.095, 4)
        base = tones[int((hv(*cid, 9) + 1) * 1.49) % 3]
        c = vary(base, 0.07, *cid, 5)
        low = max(0.0, (0.42 - p.z) / 0.14) if p.z < 0.42 else 0.0  # the lower legs fade to cream with small patches
        c = mix(c, cream, min(0.9, max(0.0, (0.2 - margin) * 5.0) + low * 0.85 + 0.55 * max(0.0, -n.z - 0.2)))
        return c

    st = [(-0.27, 0.0, 0.0, 0, 0.64), (-0.25, 0.08, 0.075, 0, 0.64), (-0.19, 0.118, 0.1, 0, 0.65), (-0.1, 0.13, 0.11, 0, 0.665), (0.0, 0.14, 0.115, 0, 0.68), (0.1, 0.15, 0.12, 0, 0.7), (0.18, 0.15, 0.115, 0, 0.72), (0.25, 0.12, 0.095, 0, 0.73), (0.29, 0.0, 0.0, 0, 0.73)]
    loft(b, st, lambda p, n: coat(p, n), seg=12)
    for i, (x, y, fwd) in enumerate(((-0.17, 0.065, -0.02), (-0.17, -0.065, -0.02), (0.2, 0.06, 0.01), (0.2, -0.06, 0.01))):
        leg(b, x, y, 0.6, 0.3, coat, 0.045, 0.03, 0.022, lin("#2f2118"), n=5, seg=6, fwd=fwd)
    npts = [(0.2, 0, 0.74), (0.26, 0, 0.88), (0.34, 0, 1.03), (0.4, 0, 1.13), (0.46, 0, 1.19)]
    ring_tube(b, npts, [0.08, 0.06, 0.045, 0.04, 0.038], coat, seg=8, n=10)
    for k in range(7):  # the short dark mane along the neck
        t = k / 6
        x = 0.19 + 0.2 * t + 0.0
        z = 0.8 + 0.37 * t - 0.01 * t
        ell(b, (x - 0.04 + 0.04 * (1 - t), 0, z + 0.035), (0.02, 0.008, 0.032), lin("#5a3820"), rot=(0.0, -0.35, 0.0), seg=4, rings=3)
    ell(b, (0.53, 0, 1.21), (0.1, 0.045, 0.045), vary(lin("#c8914f"), 0.08, 1, 6), rot=(0.0, 0.3, 0.0), seg=9, rings=5)  # head
    ell(b, (0.61, 0, 1.17), (0.04, 0.036, 0.032), lin("#6f4a34"), seg=7, rings=4)  # muzzle
    for s in (-1, 1):
        ring_tube(b, [(0.47, s * 0.025, 1.24), (0.47, s * 0.03, 1.3)], [0.014, 0.011], lambda p, n, t: lin("#a67a4e"), seg=5, n=3)
        ell(b, (0.47, s * 0.03, 1.315), (0.02, 0.02, 0.02), lin("#2f2118"), seg=5, rings=3)  # tuft
        ell(b, (0.46, s * 0.07, 1.23), (0.032, 0.016, 0.022), lin("#a8794a"), rot=(0.0, 0.0, s * 0.6), seg=6, rings=3)  # ears
        ell(b, (0.55, s * 0.04, 1.235), (0.014, 0.014, 0.014), lin("#1d1a18"), seg=5, rings=3)  # eyes
    ring_tube(b, [(-0.27, 0, 0.65), (-0.33, 0, 0.52), (-0.34, 0, 0.36)], [0.014, 0.009, 0.006], lambda p, n, t: lin("#a9733f"), seg=5, n=5)
    ell(b, (-0.345, 0, 0.32), (0.018, 0.018, 0.045), dark, seg=5, rings=3)
    return b.finish("giraffe", BUDGET["giraffe"], 0.3)


def zebra() -> bpy.types.Object:
    """Plains zebra after the photo (1.2 long x 0.28 wide x 0.8 high): a stocky horse with a round barrel and a strong
    haunch, a short arched neck with a stiff dark mane, a long head with a dark muzzle, thin legs with black hooves, a tufted
    tail. Black and cream stripes that run down the flank and haunch, bend round the neck and head, turn to rings on the legs,
    and leave the belly white; a tan shadow tone between the broad stripes on the rump."""
    b = Builder()
    white = lin("#f1ede2")
    tan = lin("#d8c39a")
    black = lin("#1c1a1a")

    def stripes(p, n, t=0.0):
        if n.z < -0.55 and p.z > 0.26:
            return white
        s = math.sin(p.x * 66 + (p.z - 0.4) * 22 + 1.4 * math.sin(p.z * 14 + p.x * 4))
        if s > 0.05:
            return black
        return mix(white, tan, 0.55 if (p.x < -0.15 and p.z > 0.38) else 0.0)

    def legstripe(p, n, t=0.0):
        return black if (int(t * 5.9) % 2 == 0 and t < 0.95) or t > 0.93 else white

    st = []
    xs = [-0.4 + 0.037 * i for i in range(22)]
    for x in xs:
        u = (x + 0.4) / 0.78
        ry = 0.05 + 0.1 * math.sin(math.pi * min(1, u * 1.03) ** 0.8) + 0.02 * math.sin(math.pi * u)
        st.append((x, ry * (1.0 if u > 0.06 else 0.6), ry * 0.96, 0, 0.44 + 0.04 * math.sin(u * 2.2) - 0.02 * (1 - u) * 0))
    st[0] = (st[0][0], 0.0, 0.0, 0, 0.44)
    st.append((0.4, 0.0, 0.0, 0, 0.5))
    loft(b, st, lambda p, n: stripes(p, n), seg=10)
    for i, (x, y, fwd) in enumerate(((-0.28, 0.075, -0.015), (-0.28, -0.075, -0.015), (0.22, 0.065, 0.01), (0.22, -0.065, 0.01))):
        leg(b, x, y, 0.36, 0.17, legstripe, 0.052, 0.03, 0.021, black, n=6, seg=6, fwd=fwd)
    npts = [(0.26, 0, 0.5), (0.34, 0, 0.6), (0.42, 0, 0.7), (0.47, 0, 0.74)]
    ring_tube(b, npts, [0.092, 0.07, 0.056, 0.05], lambda p, n, t: black if math.sin((p.z * 55) + p.x * 8) > 0.0 else white, seg=8, n=7)
    hs = [(0.46, 0.058, 0.05, 0, 0.75), (0.52, 0.066, 0.056, 0, 0.745), (0.6, 0.052, 0.046, 0, 0.715), (0.68, 0.04, 0.038, 0, 0.675), (0.73, 0.043, 0.04, 0, 0.655), (0.75, 0.0, 0.0, 0, 0.65)]
    loft(b, hs, lambda p, n: black if (p.x > 0.68 or math.sin(p.x * 70 + p.z * 40) > 0.25) else white, seg=9)
    ell(b, (0.72, 0, 0.64), (0.035, 0.036, 0.03), lin("#2b2523"), seg=7, rings=4)  # muzzle
    for i in range(6):  # the stiff upright mane
        t = i / 5
        ell(b, (0.27 + 0.2 * t, 0, 0.56 + 0.2 * t + 0.07 * (1 - abs(0.5 - t))), (0.03, 0.012, 0.045), black if i % 2 == 0 else shade(black, 1.5), seg=5, rings=3)
    for s in (-1, 1):
        ell(b, (0.52, s * 0.045, 0.84), (0.018, 0.014, 0.045), mix(black, white, 0.15), seg=5, rings=3)  # ears
        ell(b, (0.6, s * 0.05, 0.745), (0.012, 0.012, 0.012), lin("#0d0d0d"), seg=5, rings=3)  # eyes
    ring_tube(b, [(-0.4, 0, 0.46), (-0.47, 0, 0.38), (-0.49, 0, 0.22)], [0.018, 0.012, 0.008], lambda p, n, t: black if t > 0.5 or int(t * 8) % 2 else white, seg=5, n=6)
    ell(b, (-0.49, 0, 0.19), (0.022, 0.022, 0.05), black, seg=5, rings=3)
    return b.finish("zebra", BUDGET["zebra"], 0.3)


def lion() -> bpy.types.Object:
    """Male lion after the photo (1.1 long x 0.38 wide x 0.45 high): a tawny, deep-chested, low body with a pale belly, strong
    forelegs and a heavy haunch, big paws, a broad face with a pale muzzle and dark nose, and a thick mane of clumps from gold
    at the rim to dark brown at the face, falling over the shoulders and chest; a long tail with a dark tuft."""
    b = Builder()
    fur = lin("#c69a5c")
    pale = lin("#e3cc9f")
    gold = lin("#b57d33")
    brown = lin("#5a3515")

    def pelt(p, n, t=0.0):
        c = mix(fur, pale, max(0.0, min(1.0, (-n.z - 0.1) * 1.4)))
        return vary(c, 0.08, int(p.x * 30), int(p.y * 30), int(p.z * 30), warm=0.04)

    st = [(-0.38, 0.0, 0.0, 0, 0.27), (-0.35, 0.08, 0.075, 0, 0.275), (-0.28, 0.125, 0.115, 0, 0.285), (-0.15, 0.13, 0.12, 0, 0.285), (0.0, 0.12, 0.11, 0, 0.28), (0.14, 0.135, 0.125, 0, 0.3), (0.26, 0.13, 0.12, 0, 0.31), (0.32, 0.11, 0.1, 0, 0.31), (0.35, 0.0, 0.0, 0, 0.31)]
    loft(b, st, lambda p, n: pelt(p, n), seg=10)
    ell(b, (-0.25, 0.1, 0.25), (0.11, 0.06, 0.12), fur, seg=6, rings=4)  # haunches
    ell(b, (-0.25, -0.1, 0.25), (0.11, 0.06, 0.12), fur, seg=6, rings=4)
    for i, (x, y, fwd, top, r) in enumerate(((-0.26, 0.085, -0.02, 0.2, 0.05), (-0.26, -0.085, -0.02, 0.2, 0.05), (0.2, 0.085, 0.012, 0.24, 0.052), (0.2, -0.085, 0.012, 0.24, 0.052))):
        leg(b, x, y, top, 0.12, pelt, r, r * 0.8, r * 0.62, shade(pale, 0.9), n=4, seg=7, fwd=fwd)
    # the mane: one big shaggy mass round the head and neck (dark at the face), with golden clumps trailing from the rim
    ell(b, (0.34, 0, 0.315), (0.14, 0.185, 0.185), mix(brown, lin("#7a4a1c"), 0.3), seg=9, rings=6, amp=0.16, seed=4)
    ell(b, (0.3, 0, 0.19), (0.1, 0.11, 0.08), mix(brown, gold, 0.25), seg=7, rings=4, amp=0.2, seed=8)  # the chest mane
    for k in range(9):
        a = k * 2 * PI / 9 + 0.3 * hv(k, 1)
        c = mix(brown, gold, 0.45 + 0.4 * max(0.0, hv(k, 3)))
        ell(b, (0.31 - 0.03 * (k % 2), math.cos(a) * 0.17, 0.315 + math.sin(a) * 0.17), (0.085, 0.06, 0.06), vary(c, 0.14, k, 4), rot=(a, 0.0, 0.0), seg=6, rings=3, amp=0.25, seed=k)
    ell(b, (0.45, 0, 0.3), (0.1, 0.085, 0.085), vary(fur, 0.05, 1, 6), seg=9, rings=6)  # face
    ell(b, (0.54, 0, 0.27), (0.045, 0.05, 0.035), pale, seg=7, rings=4)  # muzzle
    ell(b, (0.575, 0, 0.285), (0.014, 0.022, 0.015), lin("#3a2220"), seg=5, rings=3)  # nose
    for s in (-1, 1):
        ell(b, (0.41, s * 0.075, 0.385), (0.026, 0.024, 0.026), vary(fur, 0.08, s, 7), seg=6, rings=4)  # ears
        ell(b, (0.51, s * 0.05, 0.325), (0.012, 0.012, 0.012), lin("#2a1a10"), seg=5, rings=3)  # eyes
    ring_tube(b, [(-0.36, 0, 0.28), (-0.5, 0, 0.3), (-0.58, 0, 0.22), (-0.6, 0, 0.12)], [0.022, 0.016, 0.014, 0.012], lambda p, n, t: fur, seg=6, n=7)
    ell(b, (-0.6, 0, 0.09), (0.03, 0.03, 0.05), brown, seg=6, rings=4, amp=0.1)
    return b.finish("lion", BUDGET["lion"], 0.3)


def zoo_gate() -> bpy.types.Object:
    """The zoo entrance after the photo of the Buffalo Zoo gate: two brick piers (cells of red-brown brick) with stone caps and
    finials, a curved sign board painted green with an orange lion medallion and gold lettering, and wrought-iron bars with
    spear tips either side (1.0 wide x 0.12 deep x 0.62 high)."""
    b = Builder()
    brick = lin("#a2553a")
    stone = lin("#cfc8b8")
    green = lin("#2f6b3a")
    gold = lin("#e8a23a")
    iron = lin("#26262b")
    for i, sx in enumerate((-0.42, 0.42)):
        masonry(b, sx - 0.07, sx + 0.07, -0.06, 0.06, 0.0, 0.52, brick, seed=61 + i, cell=0.09, course=0.07, amount=0.18, warm=0.07, top=shade(stone, 0.9))
        b.box((sx, 0, 0.54), (0.17, 0.15, 0.04), vary(stone, 0.06, i, 62))
        b.box((sx, 0, 0.1), (0.16, 0.13, 0.03), shade(stone, 0.8))
        b.cylinder((sx, 0, 0.56), (sx, 0, 0.62), 0.055, 0.03, stone, seg=8)
        ell(b, (sx, 0, 0.64), (0.035, 0.035, 0.035), vary(stone, 0.05, i, 63), seg=8, rings=5)
    for k, (x, z) in enumerate(((-0.28, 0.5), (-0.14, 0.56), (0.0, 0.59), (0.14, 0.56), (0.28, 0.5))):
        b.box((x, 0, z), (0.16, 0.06, 0.1), vary(green, 0.06, k, 64))
    b.box((0, 0.034, 0.56), (0.42, 0.012, 0.09), shade(green, 1.25))
    for k in range(5):
        b.box((-0.16 + k * 0.08, 0.044, 0.56), (0.045, 0.01, 0.05), gold)
    ell(b, (0, 0.05, 0.45), (0.055, 0.012, 0.055), lin("#e8782a"), seg=9, rings=5)
    ell(b, (0, 0.058, 0.45), (0.03, 0.008, 0.03), gold, seg=8, rings=4)
    b.box((0, 0, 0.485), (0.7, 0.05, 0.05), shade(green, 0.8))  # the beam under the sign
    for sx in (-1, 1):
        for k in range(4):
            x = sx * (0.18 + k * 0.05)
            h = 0.4 + 0.015 * (k % 2)
            b.cylinder((x, 0, 0.0), (x, 0, h), 0.008, 0.008, iron, seg=5)
            b.cylinder((x, 0, h), (x, 0, h + 0.035), 0.012, 0.002, iron, seg=5)
        b.box((sx * 0.28, 0, 0.06), (0.24, 0.016, 0.02), iron)
        b.box((sx * 0.28, 0, 0.3), (0.24, 0.016, 0.02), iron)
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

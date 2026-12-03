"""Build the ocean models of Music World headlessly with Blender (I37).

    blender --background --python scripts/blender/build_ocean.py -- [--out apps/web/public/models] [--only shark,whale]
    python -I scripts/blender/build_ocean.py [--out ...]            (with the `bpy` module installed)

Same pipeline and licence as `build_models.py` (modelled from primitives here, no third-party asset, MIT): one bmesh per
model with a vertex color per part, seeded noise on organic parts, baked ambient occlusion, decimation to a budget,
one-mesh GLB. Animals follow the proportions and the colours of the real species (countershading: dark back, pale belly).

Axes in Blender (Z up): length along +X, nose / front toward +X, base near z = 0 (`forward: 'x'` in `model-catalog.ts`).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402  (imports bpy, bmesh first)
from build_models import Builder, bmesh, bpy, noise, shade, tint  # noqa: E402
from mathutils import Euler, Matrix, Vector  # noqa: E402
from ocean_helpers import blotch, body, est_tris, fin, fin_edge, lathe, smooth, tube  # noqa: E402

BUDGET = {
    "whale": 2600, "shark": 2200, "dolphin": 2000, "manta_ray": 1800, "sea_turtle": 2400, "jellyfish": 1800,
    "octopus": 2600, "seahorse": 1800, "clownfish": 1100, "fish_school": 3600, "pufferfish": 1600, "kelp": 1500,
    "seagrass": 1200, "staghorn_coral": 2600, "brain_coral": 1300, "coral_fan": 1400, "tube_sponge": 1000,
    "sea_anemone": 1500, "starfish": 1000, "sea_urchin": 1200, "crab": 1500, "seashell": 1100, "shipwreck": 3000,
}
PI = math.pi


def lin(hex_color: str, gain: float = 1.0) -> tuple[float, float, float, float]:
    """`#rrggbb` as the raw value of the byte-colour layer. Blender stores that layer as sRGB bytes and the glTF
    exporter linearises it, so the file ends up with exactly the colour written here (no extra darkening)."""
    h = hex_color.lstrip("#")
    return (*(min(1.0, int(h[i : i + 2], 16) / 255 * gain) for i in (0, 2, 4)), 1.0)


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def mix(a, b, t: float):
    t = clamp01(t)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3)) + (1.0,)


def ell(b: Builder, c, r, color, rot=(0.0, 0.0, 0.0), seg=9, rings=6, amp=0.0, seed=0.0):
    """Ellipsoid centred on `c`, radii `r` (x, y, z), turned by the Euler angles `rot`; optional seeded noise."""
    m = Matrix.Translation(c) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*r, 1.0))
    verts = b._add(bmesh.ops.create_uvsphere, m, color, u_segments=seg, v_segments=rings, radius=1.0)
    if amp:
        for v in verts:
            n = noise.noise(v.co * 1.7 + Vector((seed, seed * 0.7, seed * 1.3)))
            v.co += (v.co - Vector(c)).normalized() * n * amp * max(r)
    return verts


def chain(b: Builder, pts, r0: float, r1: float, color, seg=6, tip=None):
    """A tapered tube through `pts` (radius r0 at the first point, r1 at the last)."""
    n = len(pts) - 1
    for i in range(n):
        ra = r0 + (r1 - r0) * i / n
        rb = r0 + (r1 - r0) * (i + 1) / n
        col = color(i / max(1, n - 1)) if callable(color) else color
        b.cylinder(pts[i], pts[i + 1], ra, rb, col, seg=seg, cap=(i == n - 1))
        if i < n - 1:
            ell(b, pts[i + 1], (rb, rb, rb), col, seg=seg, rings=4)
    if tip is not None:
        ell(b, pts[-1], (r1 * 1.3,) * 3, tip, seg=seg, rings=4)


def loft(b: Builder, stations, color_fn, seg=12, amp=0.0):
    """Body through `stations` = (x, half-height, half-width, centre y, centre z) along +X; closed at zero radii."""
    rings = []
    for x, ry, rz, cy, cz in stations:
        if ry <= 0 and rz <= 0:
            rings.append([b.bm.verts.new((x, cy, cz))])
        else:
            rings.append([b.bm.verts.new((x, cy + rz * math.sin(2 * PI * k / seg), cz + ry * math.cos(2 * PI * k / seg))) for k in range(seg)])
    faces = []
    for i in range(len(rings) - 1):
        for k in range(seg):
            quad = [rings[i][k % len(rings[i])], rings[i][(k + 1) % len(rings[i])], rings[i + 1][(k + 1) % len(rings[i + 1])], rings[i + 1][k % len(rings[i + 1])]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                faces.append(b.bm.faces.new(uniq))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    for f in faces:
        centre = f.calc_center_median()
        b._paint([f], color_fn(centre, f.normal))
    return faces


def countershade(back, belly, split=0.0, soft=0.55):
    """Colour by the face normal: dark back, pale belly, a soft transition on the flanks."""

    def fn(_p, n):
        return mix(back, belly, (-n.z - split) / soft + 0.5)

    return fn


def fish_profile(length, height, width, back, belly, accent=None, bands=(), nose=0.55):
    """Stations of a generic fish from tail (x = -L/2) to nose (x = +L/2) and the colour function of its body."""
    ts = [0.0, 0.08, 0.22, 0.4, 0.55, 0.7, 0.84, 0.94, 1.0]
    hs = [0.22, 0.28, 0.5, 0.9, 1.0, 0.92, 0.7, 0.38, 0.0]
    ws = [0.2, 0.24, 0.42, 0.85, 1.0, 0.9, 0.62, 0.32, 0.0]
    stations = [(-length / 2 + t * length, height * h / 2, width * w / 2, 0.0, 0.0) for t, h, w in zip(ts, hs, ws)]
    base = countershade(back, belly)

    def color(p, n):
        t = (p.x + length / 2) / length
        c = base(p, n)
        for t0, t1, band in bands:
            if t0 <= t <= t1:
                return band
        return c

    return stations, color


def fish(b: Builder, o, length, height, width, back, belly, fin, bands=(), yaw=0.0, eye=0.045, tail_h=1.0, dorsal=1.0, seed=0.0, seg=10, simple=False):
    """A fish at offset `o` (a Vector), nose toward +X; fins as flattened ellipsoids."""
    stations, color = fish_profile(length, height, width, back, belly, bands=bands)
    shifted = [(x + o[0], ry, rz, o[1], o[2]) for x, ry, rz, _y, _z in stations]
    loft(b, shifted, color, seg=seg)
    L, H = length, height
    ox, oy, oz = o
    ell(b, (ox - L * 0.55, oy, oz), (L * 0.11, L * 0.014, H * 0.42 * tail_h), fin, rot=(0, 0, 0), seg=7, rings=4)  # tail
    ell(b, (ox - L * 0.05, oy, oz + H * 0.5), (L * 0.2, L * 0.012, H * 0.3 * dorsal), fin, rot=(0, 0.35, 0), seg=7, rings=4)  # dorsal
    if simple:  # schools: the body, the tail and the dorsal fin read from afar, the rest costs triangles
        return
    ell(b, (ox - L * 0.1, oy, oz - H * 0.45), (L * 0.1, L * 0.012, H * 0.16), fin, rot=(0, -0.3, 0), seg=6, rings=4)  # anal
    for s in (-1, 1):
        ell(b, (ox + L * 0.12, oy + s * width * 0.45, oz - H * 0.15), (L * 0.09, L * 0.012, H * 0.14), fin, rot=(s * 0.5, 0.4, 0), seg=6, rings=4)
        ell(b, (ox + L * 0.38, oy + s * width * 0.3, oz + H * 0.1), (L * eye, L * eye * 0.6, L * eye), lin("#0a0a10"), seg=6, rings=4)


# ----------------------------------------------------------------------------------------------------------------
# Marine mammals and fish
# ----------------------------------------------------------------------------------------------------------------
def whale() -> bpy.types.Object:
    """Humpback whale (Megaptera novaeangliae), from Commons photos (docs/reference/ocean/whale).

    Stocky fusiform body, widest behind the pectorals and tapering to a narrow tail stalk; broad flat rostrum covered
    with tubercles; ~30 throat pleats running from the chin to the navel; a low dorsal hump with a small swept fin; very
    long (1/3 of the body) pectoral flippers with a scalloped leading edge, dark above and white below; wide fluke with a
    central notch and swept tips. Colour: brown-grey back (#4d4843), paler flanks, off-white belly and pleats, pale
    scratches and barnacle patches on the back toward the tail."""
    b = Builder()
    back, flank, belly = lin("#4d4843"), lin("#6c665e"), lin("#cdc9c0")
    seam = lin("#8d8982")

    def color(p, n):
        v = -n.z
        wob = 0.14 * noise.noise(p * 3.5 + Vector((1, 2, 3)))
        c = mix(back, flank, smooth(-0.9, 0.35, v) * 0.8)
        split = 0.42 - 0.3 * smooth(0.6, 1.8, p.x)  # the white of the throat climbs higher toward the chin
        c = mix(c, belly, smooth(split - 0.12, split + 0.12, v + wob))
        scratch = noise.noise(p * 9.0 + Vector((4, 1, 7)))
        if p.x < 0.2 and v < 0.3 and scratch > 0.45:  # pale scars and barnacle patches near the tail
            c = mix(c, seam, 0.55 * smooth(0.45, 0.7, scratch))
        return tint(c, p.x * 3.0 + p.y * 2.0, 0.05)

    def pleats(x, a, _i):
        belly_w = smooth(0.0, -0.45, math.cos(a))
        along = smooth(-0.1, 0.5, x) * (1 - smooth(1.8, 1.95, x))
        return 1.0 - 0.032 * (0.5 - 0.5 * math.cos(14 * a)) * belly_w * along

    st = [
        (-2.05, 0, 0, 0, 0.0), (-1.95, 0.075, 0.08, 0.05, 0.0), (-1.75, 0.1, 0.12, 0.075, 0.0), (-1.4, 0.17, 0.2, 0.13, 0.0),
        (-1.0, 0.28, 0.32, 0.23, 0.0), (-0.5, 0.43, 0.43, 0.38, 0.0), (0.0, 0.5, 0.5, 0.47, 0.0), (0.5, 0.5, 0.47, 0.47, -0.02),
        (0.95, 0.43, 0.4, 0.45, -0.03), (1.35, 0.32, 0.3, 0.42, -0.04), (1.7, 0.22, 0.2, 0.33, -0.05), (1.92, 0.13, 0.12, 0.2, -0.06),
        (2.02, 0.07, 0.07, 0.09, -0.07), (2.06, 0, 0, 0, -0.07),
    ]
    surf = body(b, st, color, seg=28, radial_fn=pleats)
    for s in (-1, 1):
        sd = (-0.3, s * 0.8, -0.5)
        root = (0.85, s * 0.36, -0.26)

        def flipper(sm, u, side, _s=s):
            if side < 0:
                return mix(lin("#e4e1da"), lin("#bdb9b0"), sm * 0.5)
            return mix(back, lin("#837d74"), 0.5 * smooth(0.7, 1.0, sm) + 0.4 * smooth(0.0, 0.1, 0.1 - u) )

        fin(b, root, sd, (-1, 0, 0), 0.27, 1.15, flipper, sweep=0.12, taper=0.7, thick=0.045, curve=0.12, ns=6, nc=4)
        for k in range(6):  # scalloped leading edge: tubercles
            e = fin_edge(root, sd, (-1, 0, 0), 1.15, 0.12, 0.12, 0.12 + 0.15 * k)
            ell(b, e, (0.035, 0.03, 0.035), mix(back, seam, 0.4), seg=5, rings=3)
        fl = lambda sm, u, side: mix(lin("#3b3835"), lin("#5a554f"), u) if side > 0 else mix(lin("#d7d4cc"), lin("#8f8a83"), 0.3 + 0.5 * u * u)  # noqa: E731
        fin(b, (-1.72, 0, 0.0), (0, s, 0.04), (-1, 0, 0), 0.6, 1.0, fl, sweep=0.3, taper=0.78, thick=0.05, notch=0.4, ns=6, nc=4)
        up, dn, hw, cz = surf(1.38)
        ell(b, (1.38, s * hw * 0.97, cz - 0.02), (0.035, 0.014, 0.035), lin("#17120f"), seg=6, rings=4)  # eye
        chain(b, [(1.95, s * 0.12, -0.1), (1.7, s * 0.3, -0.11), (1.4, s * 0.43, -0.1)], 0.012, 0.014, lin("#2c2825"), seg=4)  # lip line
    ell(b, (-0.98, 0, 0.23), (0.2, 0.07, 0.08), back, seg=8, rings=4)  # dorsal hump
    fin(b, (-0.85, 0, 0.26), (-0.35, 0, 0.9), (-1, 0, 0), 0.24, 0.16, lambda s_, u, sd_: mix(back, flank, s_), sweep=0.5, taper=0.9, thick=0.03, up=(0, 1, 0), ns=3)
    for i in range(14):  # tubercles on the rostrum and lower jaw
        x = 1.55 + 0.035 * i
        up, dn, hw, cz = surf(x)
        ell(b, (x, ((i * 7) % 5 - 2) * 0.05 * hw / 0.3, cz + up * 0.93), (0.028, 0.028, 0.025), mix(back, seam, 0.35), seg=5, rings=3)
    print("whale raw tris", est_tris(b))
    return b.finish("whale", BUDGET["whale"], 0.22)


def shark() -> bpy.types.Object:
    """Great white shark (Carcharodon carcharias), from Commons photos (docs/reference/ocean/shark).

    Torpedo body, heavy at the pectorals, conical snout, black eye, five long gill slits, large triangular first dorsal
    fin with a concave rear edge, long falcate pectorals with dark tips below, tiny second dorsal and anal fins,
    narrow tail stalk with a keel, lunate caudal fin whose upper lobe is the longer. Colour: slate grey-brown back
    (#7b8789), white belly, the border between them a sharp wavy line low on the flank; dark mouth on the underside."""
    b = Builder()
    back, belly, fin_c = lin("#76828a"), lin("#eef0ee"), lin("#68757d")
    L = 2.6

    def color(p, n):
        v = -n.z
        wob = 0.1 * noise.noise(Vector((p.x * 3.0, p.y * 2.0, 1.0)))
        c = mix(back, lin("#8d9a9c"), smooth(-0.9, 0.2, v) * 0.6)
        c = mix(c, belly, smooth(0.0, 0.07, v - 0.28 + wob))
        if p.x > 0.4 and v > 0.2 and -0.2 < p.z < 0.1 and abs(p.y) < 0.12 and p.x > 0.95:
            c = mix(c, lin("#2a2d30"), 0.8)
        return tint(c, p.x * 4 + p.z * 3, 0.04)

    st = [
        (-1.36, 0, 0, 0, 0.0), (-1.3, 0.05, 0.05, 0.04, 0.0), (-1.1, 0.065, 0.07, 0.055, 0.0), (-0.8, 0.12, 0.12, 0.1, 0.0),
        (-0.4, 0.21, 0.2, 0.17, 0.0), (0.0, 0.265, 0.24, 0.22, 0.0), (0.4, 0.28, 0.24, 0.235, 0.0), (0.75, 0.24, 0.19, 0.2, -0.005),
        (1.0, 0.18, 0.13, 0.14, -0.01), (1.2, 0.11, 0.07, 0.085, -0.02), (1.3, 0.055, 0.035, 0.04, -0.03), (1.34, 0, 0, 0, -0.035),
    ]
    surf = body(b, st, color, seg=16)
    dor = lambda s_, u, sd_: mix(fin_c, lin("#4f5c64"), s_ * 0.8)  # noqa: E731
    fin(b, (0.55, 0, 0.19), (-0.28, 0, 0.95), (-1, 0, 0), 0.52, 0.5, dor, sweep=0.45, taper=0.93, thick=0.03, curve=0.2, notch=0.0, up=(0, 1, 0), ns=6, nc=4)
    fin(b, (-0.62, 0, 0.12), (-0.2, 0, 0.98), (-1, 0, 0), 0.13, 0.1, dor, sweep=0.3, taper=0.8, thick=0.015, up=(0, 1, 0), ns=3, nc=3)  # 2nd dorsal
    fin(b, (-0.66, 0, -0.1), (-0.2, 0, -0.98), (-1, 0, 0), 0.12, 0.09, dor, sweep=0.3, taper=0.8, thick=0.015, up=(0, 1, 0), ns=3, nc=3)  # anal
    fin(b, (-1.22, 0, 0.0), (-0.55, 0, 0.84), (-0.85, 0, -0.5), 0.34, 0.52, dor, sweep=0.0, taper=0.88, thick=0.025, curve=0.15, up=(0, 1, 0), ns=5, nc=4)  # upper caudal lobe
    fin(b, (-1.22, 0, 0.0), (-0.45, 0, -0.9), (-0.85, 0, 0.5), 0.26, 0.34, dor, sweep=0.0, taper=0.88, thick=0.02, curve=0.1, up=(0, 1, 0), ns=4, nc=4)  # lower lobe
    for s in (-1, 1):
        pec = lambda s_, u, side: (mix(fin_c, lin("#57646c"), 0.5) if side > 0 else mix(lin("#e6e9e7"), lin("#2b3236"), smooth(0.7, 1.0, s_)))  # noqa: E731
        fin(b, (0.5, s * 0.13, -0.15), (-0.2, s * 0.78, -0.5), (-1, 0, 0), 0.3, 0.6, pec, sweep=0.38, taper=0.9, thick=0.022, curve=0.12, ns=6, nc=4)
        fin(b, (-0.45, s * 0.08, -0.17), (-0.4, s * 0.8, -0.4), (-1, 0, 0), 0.14, 0.15, dor, sweep=0.4, taper=0.8, thick=0.015, ns=3, nc=3)  # pelvic
        up, dn, hw, cz = surf(1.0)
        ell(b, (1.04, s * hw * 0.93, cz + up * 0.2), (0.032, 0.016, 0.032), lin("#0a0b0d"), seg=6, rings=4)  # eye
        for k in range(5):  # gill slits
            x = 0.62 - 0.058 * k
            up, dn, hw, cz = surf(x)
            ell(b, (x, s * hw * 0.955, cz + up * 0.08), (0.008, 0.012, 0.085 - 0.006 * k), lin("#3d4a50"), seg=5, rings=3)
    up, dn, hw, cz = surf(1.0)
    ell(b, (0.95, 0, cz - dn * 0.9), (0.17, 0.085, 0.022), lin("#5b3a3a"), seg=8, rings=4)  # open mouth under the snout
    ell(b, (1.28, 0, 0.0), (0.03, 0.04, 0.02), lin("#2a2d30"), seg=5, rings=3)  # nostril area
    print("shark raw tris", est_tris(b))
    return b.finish("shark", BUDGET["shark"], 0.22)


def dolphin() -> bpy.types.Object:
    """Bottlenose dolphin (Tursiops truncatus), from Commons photos (docs/reference/ocean/dolphin).

    Fusiform body, steep melon forehead with a crease to a short stubby beak, mouth line, dark eye; tall falcate dorsal
    fin mid-back, pointed pectoral flippers, horizontal flukes with a notch, a low keel on the tail stalk. Colour:
    dark grey cape (#5e6a74) shading to light grey flanks and a white-pink belly, flippers, dorsal and flukes dark."""
    b = Builder()
    cape, flank, belly, fin_c = lin("#5a6670"), lin("#8c98a1"), lin("#dfe1e0"), lin("#4d5862")

    def color(p, n):
        v = -n.z
        c = mix(cape, flank, smooth(-0.8, 0.25, v))
        c = mix(c, belly, smooth(0.35, 0.65, v + 0.08 * noise.noise(p * 3.0)))
        if p.x > 1.02 and v > 0.1 and v < 0.55:  # lighter lips
            c = mix(c, lin("#c6ccd0"), 0.5)
        return tint(c, p.x * 2.0 + p.y, 0.04)

    st = [
        (-1.0, 0, 0, 0, 0.0), (-0.95, 0.055, 0.06, 0.045, 0.0), (-0.72, 0.09, 0.105, 0.075, 0.0), (-0.3, 0.17, 0.17, 0.14, 0.0),
        (0.1, 0.225, 0.215, 0.19, 0.0), (0.45, 0.235, 0.215, 0.195, 0.0), (0.75, 0.2, 0.18, 0.17, 0.0), (0.92, 0.16, 0.12, 0.13, -0.01),
        (1.0, 0.14, 0.085, 0.1, -0.02), (1.05, 0.095, 0.065, 0.075, -0.035), (1.13, 0.06, 0.05, 0.058, -0.04),
        (1.2, 0.045, 0.035, 0.042, -0.04), (1.235, 0, 0, 0, -0.04),
    ]
    surf = body(b, st, color, seg=16)
    fin(b, (0.0, 0, 0.19), (-0.3, 0, 0.95), (-1, 0, 0), 0.36, 0.3, lambda s_, u, sd_: mix(lin("#56626c"), fin_c, s_), sweep=0.7, taper=0.88, thick=0.03, curve=0.35, up=(0, 1, 0), ns=6, nc=4)
    for s in (-1, 1):
        pec = lambda s_, u, side: mix(lin("#6f7a83"), fin_c, 0.6) if side > 0 else mix(lin("#aeb6bb"), fin_c, s_ * 0.6)  # noqa: E731
        fin(b, (0.5, s * 0.15, -0.15), (-0.15, s * 0.8, -0.55), (-1, 0, 0), 0.2, 0.32, pec, sweep=0.5, taper=0.82, thick=0.022, curve=0.15, ns=5, nc=4)
        fl = lambda s_, u, side: mix(lin("#46515a"), lin("#5e6a74"), u) if side > 0 else mix(lin("#8f999f"), lin("#6c767e"), u)  # noqa: E731
        fin(b, (-0.95, 0, 0.0), (0, s, 0.03), (-1, 0, 0), 0.26, 0.4, fl, sweep=0.45, taper=0.85, thick=0.025, notch=0.35, ns=5, nc=4)
        up, dn, hw, cz = surf(0.93)
        ell(b, (0.93, s * hw * 0.96, cz + up * 0.06), (0.026, 0.014, 0.026), lin("#0d0e10"), seg=6, rings=4)  # eye
        chain(b, [(1.22, s * 0.025, -0.07), (1.08, s * 0.06, -0.085), (0.95, s * 0.115, -0.065)], 0.01, 0.012, lin("#3d464d"), seg=4)  # mouth line
    up, dn, hw, cz = surf(0.74)
    ell(b, (0.82, 0, cz + up * 0.985), (0.03, 0.02, 0.008), lin("#2a3138"), seg=6, rings=3)  # blowhole
    print("dolphin raw tris", est_tris(b))
    return b.finish("dolphin", BUDGET["dolphin"], 0.22)


def manta_ray() -> bpy.types.Object:
    """Reef manta ray (Mobula alfredi), from Commons photos (docs/reference/ocean/manta_ray).

    A diamond-shaped disc about twice as wide as long with swept, pointed wing tips, a rounded head with a wide
    terminal mouth between two forward-curled cephalic lobes, small eyes on the sides, a short whip tail with a tiny
    dorsal fin. Colour: near-black blue-grey back with two pale shoulder chevrons, white belly with a dark edge band and a few spots
    near the five gill slits."""
    b = Builder()
    top, under, edge, chev = lin("#27323d"), lin("#e9ecee"), lin("#3a4651"), lin("#c4ccd2")

    def color(p, n):
        if n.z > 0.15:
            c = tint(top, p.x * 5 + p.y * 3, 0.1)
            for sg in (-1, 1):  # white shoulder chevrons
                d = abs(p.x - 0.28 + 0.9 * (abs(p.y) - 0.18)) if abs(p.y) > 0.1 else 9
                if abs(p.y) < 0.4 and p.x > -0.05 and d < 0.07:
                    c = mix(c, chev, 0.85)
            return c
        c = mix(under, edge, smooth(0.55, 0.95, abs(p.y) / 0.95 + (0.15 if abs(n.z) < 0.4 else 0.0)))
        if -0.2 < p.x < 0.3 and 0.1 < abs(p.y) < 0.4 and noise.noise(p * 14.0) > 0.35:
            c = mix(c, lin("#5b6770"), 0.7)
        return c

    st = [
        (-0.62, 0, 0, 0, 0.0), (-0.55, 0.015, 0.015, 0.1, 0.0), (-0.4, 0.03, 0.03, 0.4, 0.0), (-0.22, 0.05, 0.05, 0.78, 0.0),
        (-0.1, 0.06, 0.06, 0.96, 0.0), (0.02, 0.07, 0.06, 0.9, 0.0), (0.18, 0.09, 0.06, 0.66, 0.0), (0.36, 0.1, 0.06, 0.45, 0.0),
        (0.52, 0.085, 0.055, 0.33, 0.0), (0.64, 0.065, 0.045, 0.24, 0.0), (0.72, 0.04, 0.03, 0.14, 0.0), (0.76, 0, 0, 0, 0.0),
    ]
    surf = body(b, st, color, seg=18)
    ell(b, (0.15, 0, 0.0), (0.4, 0.2, 0.1), top, seg=12, rings=6)  # raised body
    ell(b, (0.15, 0, -0.02), (0.36, 0.17, 0.06), under, seg=10, rings=5)
    for s in (-1, 1):
        lobe = lambda s_, u, side: mix(top, edge, u) if side > 0 else mix(under, edge, 0.5)  # noqa: E731
        fin(b, (0.66, s * 0.1, -0.015), (0.55, s * 0.5, -0.2), (-0.5, s * 0.3, 0.15), 0.12, 0.3, lobe, sweep=0.0, taper=0.75, thick=0.02, curve=0.0, ns=4, nc=3)
        ell(b, (0.56, s * 0.2, 0.05), (0.025, 0.015, 0.025), lin("#08090b"), seg=6, rings=4)  # eye
        for k in range(5):  # gill slits underneath
            ell(b, (-0.05 + 0.065 * (k - 2) * 0.0 + 0.0, s * (0.12 + 0.045 * k), -0.06), (0.004, 0.025, 0.006), lin("#46515a"), rot=(0, 0, s * 0.35), seg=4, rings=3)
    ell(b, (0.72, 0, -0.03), (0.04, 0.12, 0.014), lin("#2d343b"), seg=8, rings=4)  # wide terminal mouth
    chain(b, [(-0.5, 0, 0.0), (-0.8, 0, 0.0), (-1.1, 0, 0.0)], 0.04, 0.012, edge, seg=5)
    fin(b, (-0.55, 0, 0.03), (-0.3, 0, 0.95), (-1, 0, 0), 0.1, 0.08, lambda s_, u, sd_: edge, sweep=0.5, taper=0.8, thick=0.012, up=(0, 1, 0), ns=3, nc=3)
    print("manta raw tris", est_tris(b))
    return b.finish("manta_ray", BUDGET["manta_ray"], 0.15)


def sea_turtle() -> bpy.types.Object:
    """Green sea turtle (Chelonia mydas), from Commons photos (docs/reference/ocean/sea_turtle).

    Smooth, oval, low-domed carapace (about 1.3 : 1) of five vertebral and four pairs of costal scutes with a ring of
    marginals, olive-brown with darker radiating streaks; cream plastron; small blunt head with a short beak and big
    dark eyes; long paddle front flippers, short rear flippers, short tail. Colour: brown-olive shell (#7a6a3a) with dark
    seams between scutes, yellow-cream scale edge on the head and flippers."""
    b = Builder()
    plate, seam_c, plastron = lin("#8a6a2c"), lin("#2d2410"), lin("#e3d3a0")
    skin, skin_lt = lin("#4f3f36"), lin("#cdb67c")
    cells = [(x, 0.0) for x in (-0.38, -0.19, 0.0, 0.19, 0.38)]  # vertebral scutes
    for s in (-1, 1):
        cells += [(x, s * 0.19) for x in (-0.33, -0.1, 0.12, 0.34)]  # costal scutes
        cells += [(0.5 * math.cos(a), s * 0.42 * math.sin(a)) for a in (0.35, 0.8, 1.25, 1.7, 2.15, 2.6, 3.0)]  # marginals
    cells.append((0.5, 0.0))  # nuchal

    def cell_info(x, y):
        ds = sorted(((x - cx) ** 2 + ((y - cy) * 1.2) ** 2) ** 0.5 for cx, cy in cells)
        idx = min(range(len(cells)), key=lambda i: (x - cells[i][0]) ** 2 + ((y - cells[i][1]) * 1.2) ** 2)
        return idx, ds[1] - ds[0]

    def color(p, n):
        if n.z < -0.2:
            return tint(plastron, p.x * 6, 0.08)
        idx, d = cell_info(p.x, p.y)
        c = tint(plate, idx * 2.7, 0.2)
        c = mix(c, lin("#b08a3a"), 0.4 * blotch(p, 5.0, idx))  # radiating lighter streaks
        return mix(seam_c, c, smooth(0.0, 0.035, d))

    def groove(x, a, _i):
        if math.cos(a) < 0.1:
            return 1.0
        y = 0.4 * math.sin(a)
        _, d = cell_info(x, y)
        return 1.0 - 0.05 * (1 - smooth(0.0, 0.03, d))

    st = [(-0.64, 0, 0, 0, 0.0)]
    for k in range(1, 18):  # oval, widest just behind the shoulders, domed
        x = -0.6 + 1.2 * k / 18
        u = (x + 0.04) / (0.64 if x < -0.04 else 0.58)
        e = max(0.0, 1 - u * u) ** 0.5
        st.append((x, 0.22 * e ** 0.8 + 0.01, 0.05 * e ** 0.5 + 0.01, 0.41 * e ** 0.85 + 0.01, 0.0))
    st.append((0.6, 0, 0, 0, 0.0))
    body(b, st, color, seg=28, radial_fn=groove)
    # head, neck and eyes
    head = lambda p, n: mix(skin, skin_lt, smooth(0.2, 0.9, -n.z) * 0.8 + 0.1 * noise.noise(p * 20.0))  # noqa: E731
    body(b, [(0.5, 0, 0, 0, 0.0), (0.52, 0.06, 0.06, 0.07, 0.0), (0.62, 0.075, 0.07, 0.085, 0.01), (0.72, 0.08, 0.07, 0.09, 0.015), (0.8, 0.065, 0.05, 0.075, 0.0), (0.86, 0.04, 0.03, 0.05, -0.01), (0.89, 0, 0, 0, -0.01)], head, seg=10)
    ell(b, (0.89, 0, -0.012), (0.02, 0.035, 0.02), lin("#c7a64c"), seg=6, rings=3)  # beak
    for s in (-1, 1):
        ell(b, (0.77, s * 0.075, 0.035), (0.022, 0.014, 0.022), lin("#0c0b0a"), seg=6, rings=4)
        ell(b, (0.76, s * 0.07, 0.036), (0.032, 0.02, 0.03), skin_lt, seg=6, rings=3)
        fl = lambda s_, u, side: mix(skin, lin("#b9a65a"), 0.6 * smooth(0.0, 0.25, 0.25 - u) + 0.2 * s_) if side > 0 else mix(lin("#e0d6a0"), skin_lt, u)  # noqa: E731
        fin(b, (0.32, s * 0.2, 0.02), (-0.3, s * 0.85, -0.3), (-1, 0, 0), 0.3, 0.6, fl, sweep=0.05, taper=0.72, thick=0.026, curve=0.12, ns=6, nc=4)
        fin(b, (-0.4, s * 0.15, 0.02), (-0.75, s * 0.65, 0.0), (-1, 0, 0), 0.17, 0.24, fl, sweep=0.0, taper=0.7, thick=0.02, ns=4, nc=3)
    chain(b, [(-0.58, 0, 0.0), (-0.68, 0, 0.0), (-0.75, 0, -0.01)], 0.035, 0.015, skin, seg=5)
    print("turtle raw tris", est_tris(b))
    return b.finish("sea_turtle", BUDGET["sea_turtle"], 0.25)












def clownfish() -> bpy.types.Object:
    """Ocellaris clownfish (Amphiprion ocellaris), from Commons photos (docs/reference/ocean/clownfish).

    Stout oval body (length : height about 2.6 : 1), rounded head with a blunt mouth and a big eye, one long dorsal fin
    running most of the back (spiny front, soft rear), rounded tail fan, round pectorals. Colour: bright orange
    (#f0661a) with three white bands (behind the eye, mid-body bulging forward, on the tail stalk), every band and every
    fin edged with thin black lines; the fins are orange with a black rim."""
    b = Builder()
    orange, white, black = lin("#f0661a"), lin("#f7f3ea"), lin("#14100e")

    def color(p, n):
        x = p.x
        for lo, hi in ((0.1, 0.17), (-0.07, 0.02), (-0.2, -0.17)):
            if lo + 0.012 < x < hi - 0.012:
                return white
            if lo < x < hi:
                return black
        c = mix(orange, lin("#d9540f"), smooth(0.0, 1.0, p.z * 3 if p.z > 0 else 0.0) * 0.5)
        return mix(c, lin("#f58a3c"), smooth(0.3, 1.0, -n.z) * 0.6)

    st = [
        (-0.3, 0, 0, 0, 0.0), (-0.28, 0.035, 0.035, 0.015, 0.0), (-0.2, 0.06, 0.06, 0.035, 0.0), (-0.08, 0.105, 0.11, 0.07, 0.0),
        (0.05, 0.125, 0.12, 0.085, 0.0), (0.17, 0.115, 0.105, 0.078, -0.005), (0.25, 0.09, 0.08, 0.062, -0.01), (0.3, 0.05, 0.045, 0.035, -0.01), (0.325, 0.02, 0.02, 0.012, -0.01), (0.335, 0, 0, 0, -0.01),
    ]
    xs = (0.098, 0.1, 0.112, 0.158, 0.17, 0.172, -0.072, -0.07, -0.058, 0.008, 0.02, 0.022, -0.202, -0.2, -0.188, -0.182, -0.17, -0.168)
    surf = body(b, st, color, seg=10, extra_x=xs)
    edge = lambda s_, u, side: mix(orange, black, smooth(0.6, 0.95, max(s_, u)))  # noqa: E731
    fin(b, (0.12, 0, 0.1), (-0.3, 0, 0.5), (-1, 0, 0), 0.38, 0.14, edge, sweep=0.15, taper=0.5, thick=0.012, up=(0, 1, 0), ns=3, nc=5)  # long dorsal
    fin(b, (-0.26, 0, 0.0), (-1, 0, 0), (0, 0, 1), 0.09, 0.13, lambda s_, u, side: mix(orange, black, smooth(0.8, 1.0, s_)), taper=-0.9, thick=0.01, ns=3, nc=4, up=(0, 1, 0))  # tail fan
    fin(b, (-0.06, 0, -0.1), (-0.1, 0, -0.5), (-1, 0, 0), 0.12, 0.07, edge, sweep=0.1, taper=0.5, thick=0.01, up=(0, 1, 0), ns=2, nc=3)  # anal fin
    for s in (-1, 1):
        fin(b, (0.12, s * 0.07, -0.05), (-0.45, s * 0.75, -0.3), (-1, 0, 0), 0.085, 0.085, edge, sweep=0.2, taper=0.55, thick=0.008, ns=3, nc=4)
        up, dn, hw, cz = surf(0.19)
        ell(b, (0.19, s * hw * 0.93, cz + up * 0.2), (0.026, 0.012, 0.026), lin("#0b0b0e"), seg=6, rings=4)
        ell(b, (0.19, s * hw * 0.9, cz + up * 0.2), (0.034, 0.012, 0.034), lin("#e8e1c8"), seg=6, rings=3)
    print("clownfish raw tris", est_tris(b))
    return b.finish("clownfish", BUDGET["clownfish"], 0.18)


def pufferfish() -> bpy.types.Object:
    """Porcupine-type pufferfish (Diodon / Arothron), from Commons photos (docs/reference/ocean/pufferfish).

    A round inflated body with a tiny tail stalk and fan tail, a small beak-like mouth, big eyes set high, small round
    pectoral fins, short spines over the whole body except the belly. Colour: sandy brown back (#a39163) mottled with
    dark spots, cream belly (#efe8cf), pale spines, yellow-green eye ring."""
    b = Builder()
    back, belly, fin_c = lin("#a39163"), lin("#efe8cf"), lin("#cdbd8e")

    def color(p, n):
        v = -n.z
        c = mix(back, lin("#bba77a"), smooth(-0.6, 0.3, v) * 0.6)
        if noise.noise(p * 12.0 + Vector((1, 2, 3))) > 0.25 and v < 0.3:
            c = mix(c, lin("#4c3f28"), 0.7)  # dark spots
        return mix(c, belly, smooth(0.25, 0.6, v + 0.06 * noise.noise(p * 5.0)))

    st = [
        (-0.4, 0, 0, 0, 0.3), (-0.36, 0.035, 0.035, 0.03, 0.3), (-0.28, 0.08, 0.075, 0.07, 0.3), (-0.12, 0.24, 0.23, 0.2, 0.3),
        (0.06, 0.3, 0.28, 0.27, 0.3), (0.2, 0.27, 0.25, 0.25, 0.3), (0.3, 0.17, 0.16, 0.16, 0.29), (0.35, 0.06, 0.06, 0.06, 0.28), (0.37, 0, 0, 0, 0.28),
    ]
    surf = body(b, st, color, seg=14)
    for i in range(30):  # short conical spines on the back and flanks
        a, c = i * 2.399, 0.97 - i * 0.05
        sn = math.sqrt(max(0.0, 1 - c * c))
        d = Vector((c * 0.9, math.cos(a) * sn, math.sin(a) * sn)).normalized()
        if d.z < -0.2 or d.x < -0.55:
            continue
        o = Vector((0.04, 0, 0.3)) + Vector((d.x * 0.3, d.y * 0.27, d.z * 0.28))
        tube(b, [o - d * 0.02, o + d * 0.05], [0.014, 0.003], lambda t, a_: lin("#e4d8b0"), seg=4, cap_end=False)
    fin(b, (-0.36, 0, 0.2), (-1, 0, 0), (0, 0, 1), 0.1, 0.12, lambda s_, u, side: mix(fin_c, lin("#7d6d44"), smooth(0.7, 1.0, s_)), taper=-0.5, thick=0.01, ns=3, nc=4, up=(0, 1, 0))
    for s in (-1, 1):
        fin(b, (0.05, s * 0.27, 0.22), (-0.2, s * 0.6, -0.1), (-1, 0, 0), 0.1, 0.09, lambda s_, u, side: fin_c, taper=-0.2, thick=0.008, ns=2, nc=3)
        up, dn, hw, cz = surf(0.22)
        ell(b, (0.22, s * hw * 0.85, cz + up * 0.35), (0.06, 0.03, 0.06), lin("#d9cc5a"), seg=8, rings=5)
        ell(b, (0.235, s * hw * 0.9, cz + up * 0.37), (0.04, 0.025, 0.04), lin("#0c0b0a"), seg=6, rings=4)
    up, dn, hw, cz = surf(0.33)
    ell(b, (0.36, 0, cz - dn * 0.3), (0.035, 0.05, 0.025), lin("#6b5230"), seg=6, rings=4)  # beak
    print("pufferfish raw tris", est_tris(b))
    return b.finish("pufferfish", BUDGET["pufferfish"], 0.2)


def fish_school() -> bpy.types.Object:
    """A horde of 28 small silver fish (sardine / anchovy shaped) swimming the same way in a loose ellipsoid.

    Slim torpedo body with a forked tail, dark blue-green back (#3f6a8a), silver flanks with a bright lateral stripe, white
    belly; each fish a little different in size and tone (golden-angle spiral)."""
    b = Builder()
    back, belly = lin("#3f6a8a"), lin("#eef4f6")
    n = 28
    for i in range(n):
        a = i * 2.399
        c = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(max(0.0, 1 - c * c))
        x, y, z = math.cos(a) * r * 1.0, math.sin(a) * r * 0.55, c * 0.3
        k = 1.0 + 0.14 * math.sin(i * 1.9)
        o = Vector((x + 0.06 * math.sin(i * 3.1), y, 0.32 + z))
        bk = tint(back, i * 3.7, 0.15)

        def color(p, nn, _bk=bk, _o=o):
            v = -nn.z
            c2 = mix(_bk, lin("#c7d6de"), smooth(-0.5, 0.0, v))
            if abs(v) < 0.3:
                c2 = mix(c2, lin("#f4f8fa"), 0.5)
            return mix(c2, belly, smooth(0.2, 0.6, v))

        L = 0.26 * k
        st = [(o.x - L * 0.5, 0, 0, 0, o.z), (o.x - L * 0.42, 0.012 * k, 0.012 * k, 0.008 * k, o.z), (o.x - L * 0.2, 0.03 * k, 0.03 * k, 0.02 * k, o.z),
              (o.x + L * 0.05, 0.045 * k, 0.045 * k, 0.03 * k, o.z), (o.x + L * 0.3, 0.032 * k, 0.03 * k, 0.022 * k, o.z), (o.x + L * 0.5, 0, 0, 0, o.z)]
        st = [(sx, su, sd, sw, sz) for sx, su, sd, sw, sz in st]
        # body() works about y = 0: shift the fish sideways afterwards by moving its vertices
        before = set(b.bm.verts)
        body(b, st, color, seg=5)
        fin(b, (o.x - L * 0.46, 0, o.z), (-1, 0, 0), (0, 0, 1), 0.07 * k, 0.08 * k, lambda s_, u, side: lin("#8aa8ba"), taper=-0.8, thick=0.004, ns=1, nc=2, up=(0, 1, 0))
        for v in b.bm.verts:
            if v not in before:
                v.co.y += o.y
    print("fish_school raw tris", est_tris(b))
    return b.finish("fish_school", BUDGET["fish_school"], 0.1)


def jellyfish() -> bpy.types.Object:
    """Moon jelly (Aurelia aurita), from Commons photos (docs/reference/ocean/jellyfish).

    A shallow, saucer-like translucent bell with a thin scalloped margin fringed by short fine tentacles, four
    horseshoe-shaped pink-violet gonads showing through the middle, four long frilly oral arms hanging from the centre.
    Colour: milky lilac-white bell (#dcd0ee), pinker rim (#efc9e6), gonads (#c26fb4), arms pale pink (#f2c4dc)."""
    b = Builder()
    bell, rim, gon, arm = lin("#e6dcf4"), lin("#efc9e6"), lin("#c26fb4"), lin("#f2c4dc")
    prof = [(0.0, 0.92), (0.12, 0.91), (0.25, 0.87), (0.36, 0.8), (0.43, 0.7), (0.45, 0.62), (0.42, 0.56), (0.36, 0.53), (0.3, 0.55), (0.22, 0.58), (0.12, 0.6), (0.0, 0.61)]
    lathe(b, prof, lambda p, n: mix(bell, rim, smooth(0.5, 0.75, 1 - p.z) * 0.0 + smooth(0.34, 0.45, math.hypot(p.x, p.y)) * smooth(0.65, 0.5, p.z) ), seg=18,
          radial_fn=lambda a, z: 1.0 + 0.045 * math.cos(16 * a) * smooth(0.64, 0.54, z))
    for k in range(4):  # gonads: horseshoe rings seen through the bell
        a = PI / 4 + k * PI / 2
        cx, cy = math.cos(a) * 0.15, math.sin(a) * 0.15
        pts = [(cx + 0.075 * math.cos(t), cy + 0.075 * math.sin(t), 0.64) for t in [a + 0.7 + 0.6 * i for i in range(7)]]
        tube(b, pts, [0.02] * 7, lambda t, an: gon, seg=4)
    for k in range(4):  # oral arms
        a = k * PI / 2
        pts = [(math.cos(a) * 0.05 * (1 + 0.3 * i) + 0.02 * math.sin(i * 1.7 + k), math.sin(a) * 0.05 * (1 + 0.3 * i) + 0.02 * math.cos(i * 1.4), 0.6 - 0.085 * i) for i in range(8)]
        tube(b, pts, [0.04 - 0.003 * i for i in range(8)], lambda t, an: mix(arm, lin("#e49cc2"), t), seg=5, flat=0.5)
    for k in range(32):  # short marginal tentacles
        a = 2 * PI * k / 32
        pts = [(math.cos(a) * (0.43 - 0.012 * i), math.sin(a) * (0.43 - 0.012 * i), 0.54 - 0.06 * i) for i in range(4)]
        tube(b, pts, [0.008, 0.006, 0.004, 0.002], lambda t, an: mix(rim, bell, t), seg=3, cap_end=False)
    print("jellyfish raw tris", est_tris(b))
    return b.finish("jellyfish", BUDGET["jellyfish"], 0.12)


def seahorse() -> bpy.types.Object:
    """Seahorse (Hippocampus), from Commons photos (docs/reference/ocean/seahorse).

    Upright body: a tilted horse-like head with a long tubular snout, a coronet of small spikes, an arched neck, a
    swollen ridged belly, a bony-ringed trunk narrowing into a prehensile tail curled in a spiral, a small fan-like
    dorsal fin on the back and tiny pectorals behind the cheeks. Colour: golden yellow-orange (#e3a62e) with dark
    ring ridges (#8a5a1c) and a paler belly (#f1d27a)."""
    b = Builder()
    gold, pale, dark = lin("#e3a62e"), lin("#f1d27a"), lin("#8a5a1c")
    tail = [(-0.05, 0.62), (-0.07, 0.52), (-0.09, 0.42), (-0.06, 0.32), (0.02, 0.24), (0.1, 0.18), (0.14, 0.1), (0.1, 0.03), (0.02, 0.0), (-0.05, 0.04), (-0.07, 0.1), (-0.04, 0.14), (0.0, 0.13)]
    trunk = [(-0.04, 0.68), (0.0, 0.78), (0.05, 0.88), (0.06, 0.97), (0.03, 1.04)]
    pts = [(x, 0.0, z) for x, z in tail[::-1] + trunk]
    nt = len(tail)
    radii = [0.05 - 0.03 * (i / (nt - 1)) ** 0.5 + 0.006 for i in range(nt)][::-1]
    radii = [0.014 + 0.042 * (i / (nt - 1)) ** 0.8 for i in range(nt)] + [0.075, 0.085, 0.07, 0.055, 0.05]
    radii = radii[::-1][::-1]

    def color(t, a):
        ring = 0.5 + 0.5 * math.sin(t * 60)
        c = mix(gold, dark, 0.35 * smooth(0.6, 1.0, ring))
        return mix(c, pale, smooth(0.0, 0.6, 0.5 - 0.5 * math.cos(a + PI / 2)) * 0.6)

    tube(b, pts, radii, color, seg=9)
    ell(b, (0.07, 0, 0.78), (0.11, 0.075, 0.12), mix(gold, pale, 0.4), seg=9, rings=6)  # swollen belly
    ell(b, (0.07, 0, 1.06), (0.1, 0.07, 0.09), gold, rot=(0, -0.35, 0), seg=9, rings=6)  # head
    tube(b, [(0.12, 0, 1.04), (0.22, 0, 0.99), (0.31, 0, 0.93)], [0.04, 0.03, 0.022], lambda t, a: mix(gold, pale, t * 0.4), seg=7)  # snout
    for s in (-1, 1):
        ell(b, (0.11, s * 0.055, 1.09), (0.026, 0.016, 0.026), lin("#0c0a08"), seg=6, rings=4)
        ell(b, (0.045, s * 0.07, 0.99), (0.025, 0.012, 0.03), pale, seg=5, rings=3)  # pectoral
    for i in range(3):  # coronet
        tube(b, [(0.0 + 0.03 * i, 0, 1.12), (0.0 + 0.02 * i, 0, 1.2 + 0.02 * i)], [0.02, 0.004], lambda t, a: gold, seg=4, cap_end=False)
    fin(b, (-0.06, 0, 0.78), (-0.2, 0, -0.9), (-1, 0, 0), 0.0, 0.0, lambda s_, u, side: pale, ns=1, nc=2, thick=0.001) if False else None
    ell(b, (-0.1, 0, 0.66), (0.012, 0.075, 0.1), mix(pale, gold, 0.4), seg=6, rings=4)  # dorsal fin
    print("seahorse raw tris", est_tris(b))
    return b.finish("seahorse", BUDGET["seahorse"], 0.25)










def octopus() -> bpy.types.Object:
    """Common octopus (Octopus vulgaris), from Commons plates and photos (docs/reference/ocean/octopus).

    A rounded, warty mantle sac leaning back over a smaller head with two bulging, high-set eyes (orange iris, horizontal
    pupil) and a short siphon; eight arms joined at the base by a web, thick at the root and tapering to curled tips, with
    one or two rows of round suckers with a pale rim on the inner face. Colour: mottled brown-orange mantle (#8d5230)
    with pale orange spots, lighter orange arms (#c07a40) and cream-orange undersides, white-rimmed suckers."""
    b = Builder()
    mantle, arm_top, arm_in, sucker = lin("#8d5230"), lin("#bd7740"), lin("#e19a62"), lin("#efe3d0")

    def mantle_color(p, n):
        c = tint(mantle, p.x * 9 + p.y * 7 + p.z * 5, 0.2)
        spot = noise.noise(p * 11.0 + Vector((2, 5, 1)))
        if spot > 0.32:
            c = mix(c, lin("#e0953f"), 0.7 * smooth(0.32, 0.5, spot))
        if spot < -0.38:
            c = mix(c, lin("#3d2216"), 0.6)
        return c

    body(b, [(-0.46, 0, 0, 0, 0.7), (-0.4, 0.1, 0.1, 0.1, 0.68), (-0.26, 0.2, 0.2, 0.2, 0.62), (-0.02, 0.26, 0.26, 0.25, 0.52), (0.18, 0.2, 0.22, 0.22, 0.44), (0.3, 0.1, 0.16, 0.14, 0.4), (0.34, 0, 0, 0, 0.4)],
         mantle_color, seg=14, radial_fn=lambda x, a, i: 1.0 + 0.05 * noise.noise(Vector((x * 9, math.cos(a) * 3, math.sin(a) * 3))))
    head = lambda p, n: mix(mantle_color(p, n), arm_top, 0.25)  # noqa: E731
    body(b, [(0.0, 0, 0, 0, 0.28), (0.1, 0.1, 0.1, 0.17, 0.3), (0.25, 0.17, 0.19, 0.24, 0.32), (0.4, 0.15, 0.16, 0.22, 0.31), (0.5, 0.08, 0.1, 0.12, 0.3), (0.53, 0, 0, 0, 0.3)], head, seg=12)
    for s in (-1, 1):  # bulging eyes with an orange iris and a horizontal pupil
        ell(b, (0.33, s * 0.2, 0.44), (0.1, 0.06, 0.1), mix(mantle, arm_top, 0.4), seg=8, rings=5)
        ell(b, (0.37, s * 0.245, 0.45), (0.06, 0.02, 0.06), lin("#e08a22"), seg=8, rings=4)
        ell(b, (0.4, s * 0.255, 0.45), (0.04, 0.01, 0.012), lin("#0a0807"), seg=6, rings=3)
    tube(b, [(0.5, 0, 0.24), (0.58, 0, 0.2), (0.64, 0, 0.17)], [0.05, 0.04, 0.035], lambda t, a: mix(arm_top, arm_in, t), seg=8)  # siphon
    # the web: a low skirt joining the arm roots
    ell(b, (0.12, 0, 0.17), (0.4, 0.4, 0.07), arm_top, seg=14, rings=4, amp=0.05, seed=3.0)
    for k in range(8):
        a = 2 * PI * k / 8 + 0.2
        ca, sa = math.cos(a), math.sin(a)
        pts = []
        for i in range(9):
            t = i / 8
            if t <= 0.6:
                along, lift = 0.22 + 0.5 * (t / 0.6), 0.1 + 0.04 * math.sin(t * 5 + k)
            else:  # the tip hooks up and back
                phi = (t - 0.6) / 0.4 * (2.6 if k % 2 else 1.6)
                along, lift = 0.72 + 0.12 * math.sin(phi), 0.12 + 0.12 * (1 - math.cos(phi))
            lat = 0.09 * math.sin(t * 4 + k * 1.3) * (1 if k % 3 else -1)
            pts.append((0.12 + ca * along - sa * lat, sa * along + ca * lat, lift))
        radii = [0.18 * (1 - 0.92 * (i / 8) ** 0.6) + 0.012 for i in range(9)]
        rings = tube(b, pts, radii, lambda t, ang, _k=k: mix(arm_in if math.sin(ang) < -0.2 else arm_top, mantle, 0.25 * (1 - t)), seg=7, flat=0.85)
        for i in range(1, 8):  # suckers on the inner-lower face
            p = Vector(pts[i])
            tan = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
            side = Vector((-tan.y, tan.x, 0)).normalized() * (1 if (k % 3) else -1)
            r = radii[i]
            ell(b, p + side * r * 0.75 - Vector((0, 0, r * 0.5)), (r * 0.42, r * 0.42, r * 0.2), sucker, rot=(0, 0, math.atan2(side.y, side.x)), seg=5, rings=2)
        _ = rings
    print("octopus raw tris", est_tris(b))
    return b.finish("octopus", BUDGET["octopus"], 0.25)






# ----------------------------------------------------------------------------------------------------------------
# Plants and reef
# ----------------------------------------------------------------------------------------------------------------
def ribbon(b: Builder, pts, widths, face, color_fn, thick: float = 0.12, twist=None):
    """A flat leaf ribbon through `pts`: a thin lens-diamond section, `widths[i]` half wide, `thick` x that half thick.

    `face(t)` (or a fixed vector) is the direction the flat face looks; the width runs across it and the tangent;
    `twist(t)` turns the section about the tangent (wrinkled, twisted blades). `color_fn(t, edge)` per vertex, t 0 base
    to 1 tip, edge 1 on the two margins and 0 on the midline. Both ends are closed."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rings, info = [], {}
    for i in range(n):
        t = i / max(1, n - 1)
        tan = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        f = Vector(face(t) if callable(face) else face)
        w = tan.cross(f)
        if w.length < 1e-4:
            w = tan.cross(Vector((1, 0, 0)))
        w.normalize()
        nv = w.cross(tan).normalized()
        if twist:
            ang = twist(t)
            w, nv = w * math.cos(ang) + nv * math.sin(ang), nv * math.cos(ang) - w * math.sin(ang)
        wd = max(1e-4, widths[i] if not callable(widths) else widths(t))
        ring = []
        for k, (dw, dn) in enumerate(((1, 0), (0, 1), (-1, 0), (0, -1))):
            v = b.bm.verts.new(pts[i] + w * (dw * wd) + nv * (dn * wd * thick))
            info[v] = (t, 1.0 if dw else 0.0)
            ring.append(v)
        rings.append(ring)
    faces = []
    for i in range(n - 1):
        for k in range(4):
            faces.append(b.bm.faces.new([rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]]))
    faces.append(b.bm.faces.new(rings[-1]))
    faces.append(b.bm.faces.new(rings[0][::-1]))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    b._paint(faces, (0.5, 0.5, 0.5, 1.0))
    for fc in faces:
        for loop in fc.loops:
            loop[b.layer] = color_fn(*info[loop.vert])
    return rings


def kelp() -> bpy.types.Object:
    """Giant kelp (Macrocystis pyrifera), from Commons photos (docs/reference/ocean/kelp).

    A root-like holdfast of branching haptera on the rock; three or four thin, flexible stipes (about 1 cm thick for a
    20-30 m frond, here 2.3 high) rising almost straight; along each stipe, alternate blades on short stalks, each
    blade springing from a round gas bladder (pneumatocyst, about 2-3 cm, a pea on the stipe) and growing upward and
    outward, lanceolate, 30-50 cm long for 6-10 cm wide (about 6 : 1), wrinkled and twisted with a finely toothed
    margin; a narrow scimitar-shaped apical blade at the top of each stipe. Colour: golden olive-brown blades
    (#9a8a34 to #c0ae4a, translucent and paler at the margins), darker brown-olive stipes (#6b5a26), olive-gold
    bladders (#a89436), dark brown holdfast (#4e3d22)."""
    b = Builder()
    stipe_c, blade_c, edge_c, bladder_c, hold_c = lin("#6b5a26"), lin("#a8963c"), lin("#d0bc56"), lin("#a89436"), lin("#4e3d22")
    ell(b, (0, 0, 0.035), (0.13, 0.12, 0.045), hold_c, seg=8, rings=4, amp=0.25, seed=3.0)  # holdfast mound
    for k in range(6):  # haptera: short root branches gripping the rock
        a = k * 0.9 + 0.3
        tube(b, [(0.04 * math.cos(a), 0.04 * math.sin(a), 0.05), (0.13 * math.cos(a), 0.13 * math.sin(a), 0.03), (0.2 * math.cos(a + 0.2), 0.2 * math.sin(a + 0.2), 0.004)],
             [0.02, 0.014, 0.008], lambda t, ang: shade(hold_c, 0.9 + 0.2 * t), seg=4)
    stipes = ((0.0, 0.0, 2.05, 0.0), (0.06, 0.05, 1.8, 1.7), (-0.06, -0.04, 1.5, 3.1))
    for si, (sx, sy, height, ph) in enumerate(stipes):
        npt = 11
        sway = lambda t, ph=ph: (0.09 * math.sin(t * 3.1 + ph) * t, 0.07 * math.cos(t * 2.6 + ph) * t)  # noqa: E731
        pts = [(sx * (1 + 2 * t) + sway(t)[0], sy * (1 + 2 * t) + sway(t)[1], 0.05 + height * t) for t in (i / (npt - 1) for i in range(npt))]
        tube(b, pts, [0.016 - 0.007 * (i / (npt - 1)) for i in range(npt)], lambda t, ang: mix(stipe_c, shade(stipe_c, 1.2), t), seg=5)
        nb = 4 - (si == 2)
        for j in range(nb):
            t = 0.16 + 0.78 * j / max(1, nb - 1)
            p = Vector((sx * (1 + 2 * t) + sway(t)[0], sy * (1 + 2 * t) + sway(t)[1], 0.05 + height * t))
            az = ph + j * 2.6 + si  # alternate sides round the stipe
            out = Vector((math.cos(az), math.sin(az), 0.0))
            bl = p + out * 0.05 + Vector((0, 0, -0.01))
            tube(b, [p, p + out * 0.03 + Vector((0, 0, -0.008)), bl], [0.006, 0.006, 0.006], lambda t_, a_: stipe_c, seg=3, cap_end=False)
            ell(b, tuple(bl), (0.03, 0.026, 0.034), tint(bladder_c, j + si * 3, 0.1), rot=(0, 0, az), seg=5, rings=3)
            L = 0.58 + 0.08 * math.sin(j * 1.9 + si)
            rise = 0.62 + 0.12 * math.sin(j + si)
            m = 6
            bp = [bl + out * (0.025 + L * s * (1 - rise) * (1 - 0.3 * s)) + Vector((0, 0, L * s * rise + 0.03 * math.sin(s * 5 + j))) for s in (q / (m - 1) for q in range(m))]
            wmax = L / 5.0
            ribbon(b, bp, lambda s: wmax * (0.18 + 0.82 * math.sin(PI * min(1.0, s * 1.05)) ** 0.7) * (1 - 0.55 * s), out,
                   lambda s, e, j=j, si=si: mix(tint(blade_c, j * 1.3 + si, 0.1), edge_c, 0.25 * s + 0.45 * e),
                   thick=0.12, twist=lambda s, j=j: 0.5 * math.sin(s * 6 + j))
        top = Vector(pts[-1])  # apical scimitar blade
        ribbon(b, [top + Vector((0.07 * s * s, 0.02 * s, 0.24 * s)) for s in (q / 4 for q in range(5))], lambda s: 0.03 * math.sin(PI * (0.1 + 0.9 * s)) + 0.004,
               (0, 1, 0), lambda s, e: mix(blade_c, edge_c, 0.3 + 0.4 * e), thick=0.15)
    print("kelp raw tris", est_tris(b))
    return b.finish("kelp", BUDGET["kelp"], 0.3)


def seagrass() -> bpy.types.Object:
    """Eelgrass (Zostera marina), a seagrass meadow tuft; the references are diagrams (docs/reference/ocean/seagrass).

    A creeping rhizome just under the sand with tufts of fine roots at the nodes; from each node a shoot: a short pale
    sheath holding 3 to 6 strap-like leaves, 0.3-1 m long for only 3-10 mm wide (100 : 1 and more), blunt rounded tips,
    arching and leaning with the current, the outer leaves shorter. Colour: bright grass green (#4f8f3c) in the young
    inner leaves, olive green (#6f8a3e) in the older outer ones, tips browning and yellowing (#a99a52), a pale
    green-white sheath (#b8c48a) and a tan rhizome (#9a8058)."""
    b = Builder()
    young, old, tip_c, sheath, rhiz = lin("#58a044"), lin("#7a9444"), lin("#a99a52"), lin("#b8c48a"), lin("#9a8058")
    nodes = [Vector((-0.2 + 0.4 * q / 6, 0.05 * math.sin(q * 1.3), 0.012)) for q in range(7)]
    tube(b, nodes, [0.012] * 7, lambda t, a: tint(rhiz, t * 5, 0.08), seg=4)  # rhizome lying on the sand
    for q, nd in enumerate(nodes):
        for r_ in range(1):  # root tufts
            a = q * 2.1 + r_ * 2.0
            tube(b, [nd, nd + Vector((0.05 * math.cos(a), 0.05 * math.sin(a), -0.008))], [0.005, 0.002], lambda t, a_: shade(rhiz, 1.15), seg=3)
    shoots = [(nodes[q] + Vector((0, 0.04 * ((q % 2) * 2 - 1), 0)), q) for q in range(7)] + [(Vector((0.06 * q - 0.03, -0.1 + 0.2 * (q % 2), 0.012)), q + 7) for q in range(2)]
    for base, q in shoots:
        lean_az = 0.4 + 0.6 * math.sin(q * 1.7)  # the current pushes all leaves roughly the same way
        tube(b, [base, base + Vector((0, 0, 0.07))], [0.014, 0.011], lambda t, a: sheath, seg=4)
        nl = 3
        for k in range(nl):
            inner = k / max(1, nl - 1)
            H = (0.75 + 0.4 * inner) * (0.85 + 0.15 * math.sin(q * 2.3))
            az = lean_az + (k - nl / 2) * 0.35
            d = Vector((math.cos(az), math.sin(az), 0.0))
            arch = 0.18 + 0.2 * (1 - inner) + 0.08 * math.sin(q + k)
            m = 5
            pts = [base + Vector((0, 0, 0.05)) + d * (arch * H * s * s) + Vector((0, 0, H * (s - 0.35 * arch * s * s))) for s in (i / (m - 1) for i in range(m))]
            col = mix(young, old, 1 - inner)
            ribbon(b, pts, lambda s: 0.016 * (1 - 0.2 * s) if s < 0.95 else 0.009, d,
                   lambda s, e, col=col, q=q: mix(tint(col, q * 1.7 + k, 0.1), tip_c, smooth(0.7, 1.0, s)), thick=0.18)
    print("seagrass raw tris", est_tris(b))
    return b.finish("seagrass", BUDGET["seagrass"], 0.3)


def sbranch(b: Builder, p, d: Vector, length: float, r: float, depth: int, base, gold, tip, seed: float):
    """One staghorn branch: a tapering, slightly wandering tube that forks (a continuation plus one or two side shoots)."""
    p = Vector(p)
    n = noise.noise(Vector((seed, p.x * 2.1, p.y * 2.1 + p.z)))
    d1 = (d + Vector((0.18 * n, 0.18 * noise.noise(Vector((seed + 3, p.z, p.x))), 0.0))).normalized()
    mid, end = p + d * length * 0.5, p + d1 * length
    mid = mid + Vector((0.05 * n, 0, 0)) * length
    last = depth == 0
    r1 = r * (0.72 if not last else 0.35)
    tube(b, [p - d * r * 0.4, mid, end], [r, (r + r1) * 0.5, r1], lambda t, a: mix(mix(base, gold, 0.6 + 0.4 * t), tip, smooth(0.55, 0.95, t) if last else 0.0), seg=5, cap_end=True)
    if last:
        return
    # continuation, bending away from the previous direction
    for j, (frac, bend) in enumerate(((1.0, 0.0), (0.55, 1.0), (0.8, -1.0))):
        if j == 2 and depth < 2:
            continue
        az = 2.3 * j + 7 * n + seed
        side = Vector((math.cos(az), math.sin(az), 0))
        nd = (d1 * (1.0 if j == 0 else 0.7) + side * (0.3 if j == 0 else 0.7) + Vector((0, 0, 0.3))).normalized()
        start = p + (end - p) * frac
        sbranch(b, start, nd, length * (0.85 if j == 0 else 0.7), r1 * (1.0 if j == 0 else 0.9), depth - 1, base, gold, tip, seed + j * 1.9 + depth)


def staghorn_coral() -> bpy.types.Object:
    """Staghorn coral (Acropora cervicornis), from Commons photos (docs/reference/ocean/staghorn_coral).

    A few thick, cylindrical antler branches rising from a short massive base, each forking at 30-50 degrees into
    thinner, tapering shoots that end in pale growing tips; the branches stay rounded and a little wavy. Colour: golden
    tan (#c99a3e) over a brown base, cream-white growing tips."""
    b = Builder()
    base_c, gold, tip = lin("#8d6a31"), lin("#cc9d3c"), lin("#f2e7bd")
    ell(b, (0, 0, 0.03), (0.17, 0.15, 0.06), lin("#6f5a33"), seg=8, rings=4, amp=0.12, seed=2.0)
    for k, (dx, dy, tilt) in enumerate(((0.0, 0.0, 0.12), (0.08, 0.05, 0.5), (-0.07, 0.06, 0.55), (0.0, -0.09, 0.45))):
        az = 1.1 + k * 1.9
        d = Vector((math.cos(az) * tilt, math.sin(az) * tilt, 1.0)).normalized()
        sbranch(b, (dx, dy, 0.04), d, 0.4 if k == 0 else 0.34, 0.034 if k == 0 else 0.03, 2, base_c, gold, tip, k * 4.3)
    print("staghorn raw tris", est_tris(b))
    return b.finish("staghorn_coral", BUDGET["staghorn_coral"], 0.3)


def shipwreck() -> bpy.types.Object:
    """Wooden sailing-ship wreck, from Commons photos (docs/reference/ocean/shipwreck).

    A keel with a raked stem and sternpost, a row of curved frames (ribs) standing like a cage, and the lower strakes of
    planking still in place in patches (the upper hull has rotted away), a snapped mast stump and a loose spar, deck
    beams across the top of the frames, half buried in sand with algae on the timbers. Colour: silver-grey weathered
    oak (#8b8576), dark wet frames (#4e4234), green-brown algae, pale sand."""
    b = Builder()
    plank_c, frame_c, algae, sand = lin("#9a9482"), lin("#6b5a44"), lin("#5d7a48"), lin("#bda97f")
    L = 2.4

    def hull(x):  # half beam and deck height along the length (x from -L/2 to L/2)
        u = 2 * x / L
        beam = 0.62 * max(0.0, 1 - abs(u) ** 2.2) ** 0.5
        height = 0.5 + 0.35 * max(0.0, u) ** 2 + 0.2 * max(0.0, -u) ** 2
        return beam, height

    def hull_pt(x, side, phi):
        beam, height = hull(x)
        return (x, side * beam * math.sin(phi), 0.07 + height * (1 - math.cos(phi)) * 0.9)

    wood = lambda t, a: tint(plank_c, t * 7 + a, 0.12)  # noqa: E731
    # keel, stem and sternpost
    tube(b, [(-1.15, 0, 0.06), (-0.4, 0, 0.05), (0.4, 0, 0.05), (1.15, 0, 0.07)], [0.04, 0.045, 0.045, 0.04], lambda t, a: tint(frame_c, t * 5, 0.15), seg=5)
    tube(b, [(1.12, 0, 0.07), (1.22, 0, 0.35), (1.3, 0, 0.7), (1.35, 0, 0.95)], [0.04, 0.035, 0.03, 0.025], lambda t, a: tint(frame_c, t * 5 + 1, 0.15), seg=5)
    tube(b, [(-1.12, 0, 0.06), (-1.2, 0, 0.35), (-1.24, 0, 0.7)], [0.04, 0.035, 0.03], lambda t, a: tint(frame_c, t * 5 + 2, 0.15), seg=5)
    # frames
    for i, x in enumerate([-1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 0.98]):
        top = 0.9 if i % 3 != 1 else 0.55  # some frames snapped lower
        pts = [hull_pt(x, -1, top * 1.35 * (1 - j / 4)) for j in range(4)] + [(x, 0, 0.065)] + [hull_pt(x, 1, top * 1.35 * (j + 1) / 4) for j in range(4)]
        tube(b, pts, [0.024] * 9, lambda t, a, _i=i: tint(frame_c, _i * 2.0 + t * 3, 0.2), seg=4)
    # planking: lower strakes in patches
    for s in (-1, 1):
        for si, f in enumerate((0.12, 0.3, 0.48, 0.66)):
            spans = ((-1.05, -0.45), (-0.3, 0.35), (0.5, 1.0)) if (si + (s > 0)) % 2 == 0 else ((-0.9, -0.1), (0.05, 0.6), (0.75, 1.05))
            for (x0, x1) in spans:
                if si == 3 and (x0 > 0 or s > 0):
                    continue  # the upper strake survives only aft on one side
                xs = [x0 + (x1 - x0) * k / 4 for k in range(5)]
                tube(b, [hull_pt(x, s, f * 1.35) for x in xs], [0.085 - 0.012 * si] * 5, lambda t, a, _s=si + s: tint(plank_c, _s * 3 + t * 5, 0.14), seg=4, flat=0.3, cap_end=False)
    # deck beams, broken mast and a loose spar
    for x in (-0.5, 0.0, 0.5):
        beam, height = hull(x)
        tube(b, [(x, -beam * 0.8, 0.07 + height * 0.72), (x, 0, 0.07 + height * 0.74), (x, beam * 0.8, 0.07 + height * 0.72)], [0.02] * 3, lambda t, a: tint(frame_c, x * 5, 0.15), seg=4)
    tube(b, [(0.2, 0, 0.1), (0.2, 0.02, 0.6), (0.18, 0.03, 1.15)], [0.055, 0.045, 0.035], lambda t, a: mix(plank_c, frame_c, 0.3 + 0.4 * t), seg=7)  # mast stump, snapped
    tube(b, [(-0.2, 0.55, 0.06), (0.4, 0.75, 0.1), (0.9, 0.95, 0.07)], [0.03, 0.028, 0.022], lambda t, a: tint(plank_c, 3.0 + t, 0.1), seg=5)  # fallen spar
    # sand drift and algae
    ell(b, (0.0, 0.0, 0.0), (1.25, 0.62, 0.05), sand, seg=14, rings=4, amp=0.05, seed=1.0)
    ell(b, (-0.2, 0.0, 0.08), (0.7, 0.3, 0.05), tint(sand, 3.0, 0.1), seg=10, rings=4, amp=0.1, seed=4.0)
    for k, (x, y, r) in enumerate(((0.6, 0.3, 0.1), (-0.6, -0.3, 0.12), (0.1, -0.35, 0.09), (-0.9, 0.2, 0.08), (0.9, -0.15, 0.08))):
        ell(b, (x, y, 0.12), (r * 1.4, r, r * 0.6), tint(algae, k * 2.0, 0.2), seg=6, rings=3, amp=0.2, seed=k)
    print("shipwreck raw tris", est_tris(b))
    return b.finish("shipwreck", BUDGET["shipwreck"], 0.3)






def brain_coral() -> bpy.types.Object:
    """Grooved brain coral (Diploria labyrinthiformis), from Commons photos (docs/reference/ocean/brain_coral).

    A massive hemispherical dome, about twice as wide as high (here 1.0 x 0.92 x 0.5), a slightly lobed, uneven
    outline, a thin vertical skirt at the foot where the living tissue stops; the whole surface is a maze of long
    meandering valleys (about 1/20 to 1/30 of the diameter apart) separated by rounded ridges, each ridge split along
    its crest by a fine groove, the meanders running roughly parallel, winding, breaking off and starting again.
    Colour: living tissue tan to golden ochre on the ridges (#cdb57c), greenish olive-brown valleys (#6e6644), a paler
    cream crest line (#e6d8ae), a grey-brown dead skirt at the base (#8c8270).
    Built as a low dome (the valley floor) carrying the ridges as winding half-buried tubes: the meanders stay sharp
    with far fewer triangles than a displaced dense dome."""
    b = Builder()
    ridge_c, valley_c, crest_c, skirt_c = lin("#d2bb84"), lin("#8a7f58"), lin("#e6d8ae"), lin("#8c8270")
    R, H, z0 = 0.5, 0.47, 0.07
    lobe = lambda a: 1.0 + 0.05 * math.sin(3 * a + 0.4) + 0.03 * math.sin(5 * a + 2.0)  # noqa: E731
    prof = [(0.0, 0.0), (0.44, 0.0), (0.5, 0.025), (0.5, z0)]
    for i in range(1, 9):
        th = (PI / 2) * i / 9
        prof.append((R * math.cos(th) ** 0.85, z0 + (H - z0) * math.sin(th) ** 1.1))
    prof.append((0.0, H))
    lathe(b, prof, lambda p, n: tint(valley_c, p.x * 7, 0.08) if p.z > 0.06 else tint(skirt_c, p.y * 9, 0.08), seg=18, radial_fn=lambda a, z: lobe(a) * (1.0 if z > 0.02 else 0.97))

    def dome_z(x: float, y: float) -> float | None:
        r = math.hypot(x, y) / (R * lobe(math.atan2(y, x)))
        if r >= 0.995:
            return None
        th = math.acos(min(1.0, r ** (1 / 0.85)))
        return z0 + (H - z0) * math.sin(th) ** 1.1

    gap = 0.058
    ridge = lambda t, a: mix(ridge_c, crest_c, 0.25 + 0.25 * math.cos(a))  # noqa: E731

    def flush(run: list[Vector]) -> None:
        if len(run) >= 2:
            tube(b, run, [0.026] * len(run), ridge, seg=3)

    for li in range(17):  # winding ridges, roughly parallel, broken here and there like a maze
        u0 = -0.465 + gap * li
        run: list[Vector] = []
        steps = 60  # dense samples; a point is kept every 8 cm of surface, so the steep sides get as many as the top
        for si in range(steps + 1):
            v = -0.5 + si / steps
            u = u0 + 0.028 * math.sin(v * 8.5 + li * 1.7) + 0.012 * math.sin(v * 19 + li)
            pu, pv = u * 0.82 - v * 0.57, u * 0.57 + v * 0.82  # turned 35 degrees off the axes
            rho = math.hypot(pu, pv) / 0.5
            k_ = math.sin(min(1.0, rho) * PI / 2) / max(rho, 1e-6) if rho < 1.0 else 2.0  # pattern radius = arc length
            x, y = pu * k_, pv * k_
            z = dome_z(x, y)
            brk = noise.noise(Vector((li * 0.9, v * 4.0, 1.3))) > 0.5  # a break in the ridge
            if z is None or brk:
                flush(run)
                run = []
                continue
            nrm = Vector((x, y, (z - 0.05) * 1.6)).normalized()
            p = Vector((x, y, z)) + nrm * 0.012
            if not run or (p - run[-1]).length >= 0.08 or si == steps:
                run.append(p)
        flush(run)
    print("brain_coral raw tris", est_tris(b))
    return b.finish("brain_coral", BUDGET["brain_coral"], 0.35, flat_bottom=0.0)


def coral_fan() -> bpy.types.Object:
    """Sea fan (gorgonian, Gorgonia / Melithaea), from Commons photos (docs/reference/ocean/coral_fan).

    A flat, upright fan about as wide as high (here 1.1 x 1.05), only a few centimetres thick, standing across the
    current on a short trunk from a disc holdfast; the trunk forks again and again into ever finer branches that
    spread like an open hand, and the fine outer branches fuse sideways into a lace-like mesh; the outline is a
    rounded fan, a little ragged. Colour: orange-red (#c8462c) branches, a darker brick trunk (#8e3422), paler
    salmon growing tips (#ee8a5c), pale polyp specks."""
    b = Builder()
    trunk_c, branch_c, tip_c = lin("#963a24"), lin("#d0542e"), lin("#f0905e")
    ell(b, (0, 0, 0.015), (0.07, 0.05, 0.02), shade(trunk_c, 0.8), seg=7, rings=3)  # holdfast
    levels: dict[int, list[tuple[float, Vector]]] = {}

    def col(depth: int):
        return lambda t, a: mix(mix(trunk_c, branch_c, min(1.0, (5 - depth + t) / 2.5)), tip_c, smooth(0.6, 1.0, t) if depth == 0 else 0.0)

    def fork(p: Vector, ang: float, length: float, r: float, depth: int, seed: float) -> None:
        """A branch in the fan plane (y across, z up): angle from vertical, wandering a little, then forking in two."""
        w = 0.12 * noise.noise(Vector((seed, p.y * 3, p.z * 3)))
        a1 = ang + w
        mid = p + Vector((0.01 * math.sin(seed * 3), math.sin(ang + w * 0.5), math.cos(ang + w * 0.5))) * length * 0.5
        end = p + Vector((0.015 * math.sin(seed * 5), math.sin(a1), math.cos(a1))) * length
        r1 = r * 0.72
        if depth >= 3:
            tube(b, [p, mid, end], [r, (r + r1) / 2, r1], col(depth), seg=4, cap_end=False)
        else:
            tube(b, [p, end], [r, r1], col(depth), seg=3, cap_end=depth == 0)
        levels.setdefault(depth, []).append((a1, end))
        if depth == 0:
            return
        spread = 0.26 + 0.05 * math.sin(seed)
        for s in (-1, 1):
            na = a1 + s * spread * (0.9 + 0.2 * math.sin(seed + s))
            na = max(-1.25, min(1.25, na))  # keep the fan outline
            fork(end, na * 0.92 + a1 * 0.08, length * (0.78 + 0.06 * s * math.sin(seed)), r1, depth - 1, seed * 1.3 + s * 2.1 + depth)

    tube(b, [Vector((0, 0, 0)), Vector((0.005, 0.01, 0.1)), Vector((0, 0, 0.17))], [0.034, 0.03, 0.026], col(5), seg=6)
    fork(Vector((0, 0, 0.16)), -0.4, 0.2, 0.025, 5, 1.0)
    fork(Vector((0, 0, 0.16)), 0.4, 0.21, 0.025, 5, 2.4)
    for depth in (1, 0):  # the lace: fine cross-links between neighbouring branch ends of one level
        pts = sorted(levels.get(depth, []), key=lambda e: e[0])
        for (aa, pa), (ab, pb) in zip(pts, pts[1:]):
            if (pa - pb).length > 0.13:
                continue
            mid = (pa + pb) * 0.5 + Vector((0.008, 0, -0.025))
            tube(b, [pa, pb], [0.005, 0.005], lambda t, a: mix(branch_c, tip_c, 0.4), seg=3, cap_end=False)
    print("coral_fan raw tris", est_tris(b))
    return b.finish("coral_fan", BUDGET["coral_fan"], 0.3)


def tube_sponge() -> bpy.types.Object:
    """Branching tube sponge (Callyspongia / Aplysina), from Commons photos (docs/reference/ocean/tube_sponge).

    A cluster of six to eight upright, slightly curved tubes fused at a common base, each about 5 to 8 times as tall as
    wide, narrowing a little above the base and widening again to a thin-lipped round opening (osculum) with a deep,
    dark central cavity; the outer wall is lumpy with small conules. Colour: dusty grey-mauve (#8e7a96) to olive-tan
    (#7f7a52) walls, a paler lip (#b6a8b8), the cavity dark plum-brown (#2e2230)."""
    b = Builder()
    wall_a, wall_b, lip_c, hole_c = lin("#b09cb6"), lin("#a09a6a"), lin("#b6a8b8"), lin("#2e2230")
    ell(b, (0, 0, 0.04), (0.26, 0.22, 0.07), mix(wall_a, wall_b, 0.6), seg=10, rings=4, amp=0.15, seed=1.5)  # fused base
    tubes = [(0.0, 0.0, 0.95, 0.1, 0.0, 0.05), (0.15, 0.08, 0.72, 0.085, 0.6, 0.15), (-0.14, 0.1, 0.8, 0.09, 2.2, 0.14),
             (0.07, -0.15, 0.6, 0.08, 4.4, 0.16), (-0.15, -0.1, 0.48, 0.07, 3.6, 0.2), (0.24, -0.06, 0.4, 0.065, 5.6, 0.22),
             (-0.03, 0.2, 0.36, 0.06, 1.5, 0.24)]
    for i, (x, y, h, r, az, lean) in enumerate(tubes):
        wall = mix(wall_a, wall_b, 0.5 + 0.5 * math.sin(i * 2.3))
        prof = [(r * 1.3, 0.0), (r * 1.0, 0.12 * h), (r * 0.94, 0.4 * h), (r * 1.02, 0.75 * h), (r * 1.14, 0.97 * h), (r * 1.1, h),
                (r * 0.86, h + 0.005), (r * 0.72, 0.7 * h), (0.0, 0.5 * h)]
        old = set(b.bm.verts)

        def colf(p, n, h=h, r=r, wall=wall, i=i):
            rr = math.hypot(p.x, p.y)
            if p.z > 0.97 * h and rr > r * 1.0:
                return lip_c
            if rr < r * 0.88 and p.z > 0.5 * h:
                return mix(hole_c, shade(wall, 0.5), smooth(0.5 * h, h, p.z) * 0.4)
            return tint(mix(shade(wall, 0.85), wall, p.z / h), blotch(p, 6.0, i) * 4, 0.12)

        lathe(b, prof, colf, seg=9, radial_fn=lambda a, z, i=i, h=h: 1.0 + 0.12 * noise.noise(Vector((math.cos(a) * 4, math.sin(a) * 4, z * 14 + i))) * (z < h * 0.95))
        dirv = Vector((math.cos(az) * lean, math.sin(az) * lean, 0.0))
        for v in [v for v in b.bm.verts if v not in old]:  # bend the tube outward and set it on the base
            z = v.co.z
            v.co += dirv * (z * z / max(h, 1e-3)) + Vector((x, y, 0.01))
    print("tube_sponge raw tris", est_tris(b))
    return b.finish("tube_sponge", BUDGET["tube_sponge"], 0.35)


def sea_anemone() -> bpy.types.Object:
    """Bubble-tip anemone (Entacmaea quadricolor), from Commons photos (docs/reference/ocean/sea_anemone).

    A smooth, muscular column (about as tall as wide, here 0.3 x 0.36) on a wider pedal disc gripping the rock, a flat
    oral disc on top with a slit mouth on a small cone, and a crown of 3 cycles of tentacles (about 40 here), the inner
    ones longer; each tentacle is a soft tube with the typical bulb swelling below a narrow, rounded tip, standing up
    and curling outward. Colour: column orange-brown (#9a5a3a) with faint vertical stripes, oral disc tan (#c49464),
    tentacles translucent tan-orange (#d4a064) with a pale ring at the bulb (#ecd3a8) and a rose-pink tip (#e0889a)."""
    b = Builder()
    col_c, disc_c, tent_c, ring_c, tip_c, mouth_c = lin("#9a5a3a"), lin("#c49464"), lin("#d4a064"), lin("#ecd3a8"), lin("#e0889a"), lin("#5a2e26")
    prof = [(0.0, 0.0), (0.2, 0.0), (0.21, 0.02), (0.17, 0.06), (0.15, 0.16), (0.17, 0.26), (0.19, 0.3), (0.16, 0.315), (0.05, 0.31), (0.02, 0.33), (0.0, 0.335)]

    def colc(p, n):
        rr = math.hypot(p.x, p.y)
        if p.z > 0.3 and rr < 0.17:
            return mix(mouth_c, disc_c, smooth(0.0, 0.06, rr)) if rr > 0.025 else mouth_c
        stripe = 0.5 + 0.5 * math.sin(math.atan2(p.y, p.x) * 12)
        return mix(shade(col_c, 0.9), col_c, 0.6 + 0.4 * stripe)

    lathe(b, prof, colc, seg=12, radial_fn=lambda a, z: 1.0 + 0.04 * math.sin(a * 5 + z * 10) * (0.03 < z < 0.29))
    k_all = 0
    for cyc, (n, r, L) in enumerate(((14, 0.165, 0.3), (11, 0.12, 0.33), (7, 0.07, 0.28))):
        for k in range(n):
            a = 2 * PI * k / n + cyc * 0.37
            ca, sa = math.cos(a), math.sin(a)
            out = 1.1 - 0.3 * cyc + 0.12 * math.sin(k * 2.7)
            Lk = L * (0.88 + 0.2 * math.sin(k * 1.9 + cyc))
            base = Vector((ca * r, sa * r, 0.3))
            pts = []
            for i in range(5):
                s = i / 4
                rad = r + Lk * out * (0.35 * s + 0.65 * s * s) + 0.015 * s
                pts.append(Vector((ca * rad + 0.02 * math.sin(k + s * 4) * s, sa * rad + 0.02 * math.cos(k * 1.3 + s * 3) * s, 0.3 + Lk * (s - 0.3 * out * s * s))))
            radii = [0.017, 0.019, 0.026, 0.021, 0.01]  # the bulb below the narrow tip
            tube(b, [base - Vector((0, 0, 0.02))] + pts[1:], radii, lambda t, ang, k=k: mix(mix(tint(tent_c, k * 1.7, 0.08), ring_c, smooth(0.4, 0.65, t) * (1 - smooth(0.7, 0.85, t))), tip_c, smooth(0.8, 1.0, t)), seg=4)
            k_all += 1
    print("sea_anemone raw tris", est_tris(b), k_all)
    return b.finish("sea_anemone", BUDGET["sea_anemone"], 0.3)


def starfish() -> bpy.types.Object:
    """Common starfish (Asterias rubens), from Commons photos (docs/reference/ocean/starfish).

    Five arms from a small central disc, arm length about 3.5 to 4 times the disc radius (here span 1.0, thickness
    0.12), each arm broad at the base, tapering to a blunt, slightly upturned tip, arched in section with a row of pale
    spines along the top (carinal row) and smaller tubercles scattered on the sides, a deep groove under each arm with
    rows of tube feet, the arms gently curved; a pale madreporite plate off-centre on the disc. Colour: orange
    (#d9773a) mottled with redder brown (#ad4e2c), cream-white spines and tubercles (#f3d6a6), a paler, cream-yellow
    underside (#e6cc94) and yellow tube feet (#e8bf5a)."""
    b = Builder()
    top_c, dark_c, spine_c, under_c, feet_c = lin("#d9773a"), lin("#ad4e2c"), lin("#f3d6a6"), lin("#e6cc94"), lin("#e8bf5a")
    L = 0.5
    st = [(-0.02, 0.09, 0.03, 0.11, 0.035, 0.8), (0.06, 0.088, 0.03, 0.105, 0.035, 0.8), (0.14, 0.076, 0.028, 0.085, 0.034, 0.8),
          (0.24, 0.06, 0.024, 0.066, 0.034, 0.85), (0.33, 0.045, 0.02, 0.048, 0.036, 0.85), (0.41, 0.032, 0.015, 0.034, 0.04, 0.9),
          (0.47, 0.02, 0.01, 0.022, 0.047, 1.0), (0.495, 0.0, 0.0, 0.0, 0.052)]

    def groove(x, a, i):  # the ambulacral groove under the arm, a low keel on top
        c = math.cos(a)
        return 1.0 - 0.45 * smooth(-0.8, -1.0, c) + 0.08 * smooth(0.85, 1.0, c)

    for k in range(5):
        az = 2 * PI * k / 5 + 0.3
        curve = 0.07 * math.sin(k * 2.1 + 0.5)

        def colf(p, n, k=k):
            if n.z < -0.25:
                return mix(under_c, feet_c, smooth(-0.85, -1.0, n.z) * smooth(0.06, 0.12, p.x))
            m = blotch(p, 7.0, k * 3.1)
            c = mix(top_c, dark_c, smooth(0.45, 0.75, m))
            dots = noise.noise(p * 38 + Vector((k, 0.5, 0)))
            return mix(c, spine_c, smooth(0.25, 0.45, dots) * 0.8)

        old = set(b.bm.verts)
        surf = body(b, st, colf, seg=9, radial_fn=groove)
        rot = Matrix.Rotation(az, 4, "Z")
        for v in [v for v in b.bm.verts if v not in old]:
            x = v.co.x
            v.co.y += curve * (max(0.0, x) / L) ** 2  # arms gently curved
            v.co = rot @ v.co
        for i in range(4):  # carinal row of spines along the arm top
            x = 0.09 + 0.09 * i
            up, dn, hw, cz = surf(x)
            p = rot @ Vector((x, curve * (x / L) ** 2, cz + up * 0.96))
            ell(b, tuple(p), (0.017 - 0.002 * i, 0.017 - 0.002 * i, 0.012), tint(spine_c, k + i, 0.06), seg=4, rings=3)
    ell(b, (0.0, 0.0, 0.05), (0.1, 0.1, 0.076), top_c, seg=10, rings=5)  # central disc
    ell(b, (-0.04, 0.03, 0.124), (0.02, 0.02, 0.006), lin("#efc27a"), seg=6, rings=3)  # madreporite
    print("starfish raw tris", est_tris(b))
    return b.finish("starfish", BUDGET["starfish"], 0.25, flat_bottom=0.0)


def sea_urchin() -> bpy.types.Object:
    """Violet sea urchin (Sphaerechinus granularis / Paracentrotus), from Commons photos (docs/reference/ocean/sea_urchin).

    A round test (shell) flattened top and bottom (height about 0.6 of the diameter), divided into ten meridian bands
    (five with long spines, five narrower with shorter ones and tube feet), densely covered with straight, pointed
    spines about a third of the test diameter long, longest at the equator, short around the anus on top and on the
    flat underside it walks on; tips paler. Colour: test dark violet-brown (#3a2440), spines violet (#6e2f74) to deep
    purple at the base (#4a2050), lilac-white tips (#d0b2d8), a few spines greener-brown (#5e4a5a)."""
    b = Builder()
    test_c, base_c, mid_c, tip_c, odd_c = lin("#3a2440"), lin("#4a2050"), lin("#6e2f74"), lin("#d0b2d8"), lin("#5e4a5a")
    C = Vector((0, 0, 0.12))
    R, Hh = 0.17, 0.1
    prof = [(0.0, C.z - Hh)] + [(R * math.sin(PI * i / 10) ** 0.8, C.z - Hh * math.cos(PI * i / 10)) for i in range(1, 10)] + [(0.0, C.z + Hh)]
    lathe(b, prof, lambda p, n: mix(test_c, shade(test_c, 1.35), 0.5 + 0.5 * math.cos(5 * math.atan2(p.y, p.x))), seg=10)
    spines = 0
    for band in range(10):
        amb = band % 2 == 1
        cols = 2 if amb else 3
        for col in range(cols):
            a = 2 * PI * (band + (col + 0.5) / cols) / 10
            for row in range(7):
                th = PI * (0.1 + 0.85 * (row + 0.5 * (col % 2)) / 7)  # polar angle from the top
                if th > PI * 0.93:
                    continue
                s, c = math.sin(th), math.cos(th)
                root = C + Vector((math.cos(a) * R * s ** 0.8, math.sin(a) * R * s ** 0.8, Hh * c))
                d = Vector((math.cos(a) * s, math.sin(a) * s, c * 1.25)).normalized()
                jit = noise.noise(Vector((band * 1.3, row * 0.7, col * 2.1)))
                d = (d + Vector((0.12 * jit, -0.1 * jit, 0.06 * jit))).normalized()
                Ls = (0.2 + 0.12 * s ** 2) * (0.62 if amb else 1.0) * (1 + 0.15 * jit)
                if c < -0.3:  # the underside: short, splayed spines it stands on
                    Ls *= 0.55
                b.cylinder(root - d * 0.01, root + d * Ls, 0.012 if not amb else 0.009, 0.0015, mid_c, seg=3, cap=False)
                spines += 1
    for f in b.bm.faces:  # spine colour by distance from the test: deep base, violet shaft, pale tip
        for loop in f.loops:
            dist = (loop.vert.co - C).length
            if dist > R * 1.06:
                t = clamp01((dist - R) / 0.3)
                c = mix(mix(base_c, mid_c, smooth(0.0, 0.35, t)), tip_c, smooth(0.45, 0.95, t))
                if (int(loop.vert.co.x * 97) + int(loop.vert.co.y * 61)) % 11 == 0:
                    c = mix(c, odd_c, 0.6)
                loop[b.layer] = c
    print("sea_urchin raw tris", est_tris(b), spines)
    zmin = min(v.co.z for v in b.bm.verts)
    for v in b.bm.verts:
        v.co.z -= zmin
    return b.finish("sea_urchin", BUDGET["sea_urchin"], 0.3)


def crab() -> bpy.types.Object:
    """Red rock crab (Plagusia chabrus), from Commons photos (docs/reference/ocean/crab).

    A flattened, rounded-square carapace a little wider than long (here 0.52 long x 0.58 wide x 0.13 thick), its front
    edge straight with a central notch between two eyes on short stalks set in orbits, three or four sharp teeth on
    each front-side margin, the back slightly narrower; two equal claws (chelipeds) held forward and folded, each with
    a merus, a short carpus (wrist) and a swollen palm ending in a fixed finger and a movable finger with pale tips;
    four pairs of long, flattened walking legs spread to the sides, each with a thick merus rising to the knee, a
    carpus, a propodus and a pointed, downturned dactyl, joints marked by narrower, paler rings. Colour: carapace
    brick red (#b4452c) mottled darker red-brown (#7a2e22) with a few cream spots (#e8c8a0), legs red banded paler
    at the joints (#d27a58), pale claw fingers (#efdcc0), cream underside (#e6c9a6), dark eyes (#1a1412)."""
    b = Builder()
    shell_c, dark_c, spot_c, leg_c, joint_c, finger_c, under_c, eye_c = (lin(h) for h in ("#b4452c", "#7a2e22", "#e8c8a0", "#a83a26", "#d27a58", "#efdcc0", "#e6c9a6", "#1a1412"))

    def shell_col(p, n):
        if n.z < -0.3:
            return under_c
        m = blotch(p, 6.0, 4.0)
        c = mix(shell_c, dark_c, smooth(0.4, 0.75, m))
        if noise.noise(p * 22 + Vector((1, 2, 3))) > 0.42 and n.z > 0.5:
            c = mix(c, spot_c, 0.8)
        return c

    surf = body(b, [(-0.27, 0.0, 0.0, 0.0, 0.15), (-0.25, 0.05, 0.03, 0.17, 0.15, 0.7), (-0.18, 0.08, 0.045, 0.25, 0.15, 0.65),
                    (-0.06, 0.1, 0.05, 0.29, 0.15, 0.6), (0.06, 0.1, 0.05, 0.3, 0.15, 0.6), (0.16, 0.085, 0.045, 0.28, 0.15, 0.6),
                    (0.23, 0.06, 0.04, 0.23, 0.145, 0.6), (0.26, 0.035, 0.03, 0.17, 0.14, 0.7), (0.27, 0.0, 0.0, 0.0, 0.14)],
                shell_col, seg=14)
    for s in (-1, 1):
        for k in range(3):  # antero-lateral teeth
            x = 0.2 - 0.09 * k
            up, dn, hw, cz = surf(x)
            root = Vector((x, s * hw * 0.92, cz + 0.01))
            b.cylinder(root, root + Vector((0.04, s * 0.04, 0.005)), 0.016, 0.002, shade(shell_c, 1.1), seg=4, cap=False)
        ell(b, (0.265, s * 0.05, 0.17), (0.02, 0.035, 0.018), dark_c, seg=6, rings=3)  # orbit rim
        tube(b, [(0.25, s * 0.05, 0.17), (0.285, s * 0.06, 0.2)], [0.012, 0.011], lambda t, a: shell_c, seg=5, cap_end=False)
        ell(b, (0.29, s * 0.062, 0.205), (0.02, 0.018, 0.018), eye_c, seg=6, rings=4)
        # chelipeds: coxa at the front corner, merus forward and out, carpus, palm folded in front of the face
        arm = [Vector(p) for p in ((0.17, s * 0.2, 0.12), (0.28, s * 0.3, 0.14), (0.36, s * 0.33, 0.15), (0.41, s * 0.29, 0.15), (0.45, s * 0.23, 0.14))]
        tube(b, arm, [0.038, 0.034, 0.024, 0.032, 0.03], lambda t, a: mix(leg_c, joint_c, smooth(0.35, 0.5, t) * (1 - smooth(0.5, 0.7, t))), seg=7)
        palm_c = mix(shell_c, joint_c, 0.3)
        ell(b, (0.52, s * 0.19, 0.14), (0.1, 0.055, 0.06), palm_c, rot=(0, 0, s * -0.5), seg=10, rings=6)
        fx = Vector((0.6, s * 0.135, 0.135))
        dirf = Vector((math.cos(-s * 0.55), math.sin(-s * 0.55), 0))
        tube(b, [fx, fx + dirf * 0.07 + Vector((0, 0, -0.012)), fx + dirf * 0.12 + Vector((0, s * 0.01, -0.01))], [0.026, 0.016, 0.004],
             lambda t, a: mix(palm_c, finger_c, smooth(0.3, 0.9, t)), seg=6)  # fixed finger
        fy = fx + Vector((0, 0, 0.04))
        tube(b, [fy - dirf * 0.02, fy + dirf * 0.06 + Vector((0, 0, 0.0)), fy + dirf * 0.11 + Vector((0, s * 0.01, -0.03))], [0.024, 0.016, 0.004],
             lambda t, a: mix(palm_c, finger_c, smooth(0.3, 0.9, t)), seg=6)  # movable finger
        for k in range(4):  # walking legs
            x0 = 0.11 - 0.105 * k
            fwd = 0.5 - 0.42 * k  # front legs reach forward, back legs backward
            dirl = Vector((math.sin(fwd) * 1.0, s * math.cos(fwd), 0.0))
            up, dn, hw, cz = surf(x0)
            root = Vector((x0, s * hw * 0.85, cz - 0.01))
            span = 0.48 - 0.03 * k
            knee = root + dirl * (span * 0.42) + Vector((0, 0, 0.11))
            wrist = root + dirl * (span * 0.62) + Vector((0, 0, 0.1))
            ankle = root + dirl * (span * 0.85) + Vector((0, 0, 0.04))
            tipp = root + dirl * span
            tipp.z = 0.0
            pts = [root, root.lerp(knee, 0.5) + Vector((0, 0, 0.012)), knee, knee.lerp(wrist, 0.5), wrist, wrist.lerp(ankle, 0.5), ankle, ankle.lerp(tipp, 0.5), tipp]
            radii = [0.03, 0.03, 0.019, 0.022, 0.016, 0.018, 0.012, 0.009, 0.003]
            joints = (2 / 8, 4 / 8, 6 / 8)

            def lcol(t, a, k=k):
                tt = t * 7 / 8
                j = min(abs(tt - q) for q in joints)
                c = mix(tint(leg_c, k * 1.3, 0.08), joint_c, 1 - smooth(0.0, 0.07, j))
                return mix(c, finger_c, smooth(0.85, 1.0, t))

            tube(b, pts, radii, lcol, seg=5, flat=0.7)
    print("crab raw tris", est_tris(b))
    return b.finish("crab", BUDGET["crab"], 0.3, flat_bottom=0.0)


def seashell() -> bpy.types.Object:
    """Spiral sea snail shell (a whelk / Charonia-type gastropod); the reference folder holds a mismatched moth photo
    (docs/reference/ocean/seashell), so the proportions follow the real shells.

    A conical shell lying on its side on the sand, about 1.8 times as long as wide (here about 0.5 x 0.45 x 0.4): a pointed
    spire of four to five whorls each about twice as large than the one before (log spiral), the big body whorl
    with rounded axial ribs crossed by fine spiral cords and a row of low knobs on the shoulder, and a large oval
    aperture with a thickened, flared outer lip. Colour: cream (#ead6b4) with brown spiral bands and zig-zag flames
    (#9a5a34, #c48a5a), a salmon-pink lip (#f0aa8a) and a deeper orange-pink glossy interior (#d9775e)."""
    b = Builder()
    cream, band_c, flame_c, lip_c, inner_c = lin("#f0dfc0"), lin("#8a4a2a"), lin("#b0703e"), lin("#f0aa8a"), lin("#d9775e")
    turns, n = 4.5, 52
    k = math.log(2.0) / (2 * PI)  # growth per radian (about 2 x per whorl)
    th_end = 2 * PI * turns
    pts, radii, ths = [], [], []
    for i in range(n):
        th = th_end * i / (n - 1)
        g = math.exp(k * (th - th_end))  # 1 at the aperture
        R = 0.09 * g
        pts.append(Vector((-0.36 * g, R * math.cos(th), R * math.sin(th))))  # coil axis along X, spire tip at x = 0
        radii.append(0.13 * g)
        ths.append(th)
    # flared lip: two more rings beyond the aperture, wider then turning back inward
    tl = pts[-1] - pts[-2]
    tl.normalize()
    pts += [pts[-1] + tl * 0.02, pts[-1] + tl * 0.035]
    radii += [radii[-1] * 1.22, radii[-1] * 1.0]
    ths += [th_end, th_end]
    rings = tube(b, pts, radii, lambda t, a: cream, seg=10, cap_end=True)
    m = len(rings)
    phis = {}
    for i, ring in enumerate(rings):  # axial ribs every third ring, knobs on the shoulder (outer face, toward the spire)
        th = ths[i]
        c0 = pts[i]
        out = Vector((0.0, math.cos(th), math.sin(th)))  # away from the coil axis
        for v in ring:
            d = v.co - c0
            phi = math.atan2(d.x, d.dot(out))  # 0 = outermost point of the whorl, + toward the spire
            phis[v] = (i, phi)
            if i >= m - 2:
                continue
            on_rib = i % 3 == 0
            rib = 0.09 * on_rib * smooth(-1.6, 0.0, phi) * (1 - smooth(1.2, 2.0, phi))
            knob = 0.1 * on_rib * math.exp(-((phi - 0.75) / 0.35) ** 2)
            v.co = c0 + d * (1 + rib + knob)
    for f in b.bm.faces:
        for loop in f.loops:
            if loop.vert not in phis:
                continue
            i, phi = phis[loop.vert]
            if i >= m - 2:
                loop[b.layer] = lip_c
                continue
            band = math.exp(-((phi + 0.35) / 0.2) ** 2) + math.exp(-((phi + 1.0) / 0.2) ** 2)  # two spiral bands
            flame = 1.0 if i % 3 == 1 and phi > -1.3 else 0.0  # brown axial flames between the ribs
            c = mix(tint(cream, ths[i], 0.05), flame_c, flame * 0.85)
            loop[b.layer] = mix(c, band_c, min(1.0, band) * 0.9)
    cap = [f for f in b.bm.faces if all(v in rings[-1] for v in f.verts)]
    b._paint(cap, inner_c)
    # lay it on its side with the aperture turned to the side and a little up (it faces -z as built), then centre and
    # set the lowest point on z = 0
    vs = b.bm.verts
    roll = Matrix.Rotation(math.radians(115), 3, "X")
    for v in vs:
        v.co = roll @ v.co
    cx = sum(v.co.x for v in vs) / len(vs)
    for v in vs:
        v.co.x -= cx
    zmin = min(v.co.z for v in vs)
    for v in vs:
        v.co.z -= zmin
    print("seashell raw tris", est_tris(b))
    return b.finish("seashell", BUDGET["seashell"], 0.3, flat_bottom=0.01)



OCEAN = {
    "whale": whale, "shark": shark, "dolphin": dolphin, "manta_ray": manta_ray, "sea_turtle": sea_turtle,
    "jellyfish": jellyfish, "octopus": octopus, "seahorse": seahorse, "clownfish": clownfish, "fish_school": fish_school,
    "pufferfish": pufferfish, "kelp": kelp, "seagrass": seagrass, "staghorn_coral": staghorn_coral,
    "brain_coral": brain_coral, "coral_fan": coral_fan, "tube_sponge": tube_sponge, "sea_anemone": sea_anemone,
    "starfish": starfish, "sea_urchin": sea_urchin, "crab": crab, "seashell": seashell, "shipwreck": shipwreck,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(OCEAN)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = OCEAN[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:15s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

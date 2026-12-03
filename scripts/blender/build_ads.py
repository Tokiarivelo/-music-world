"""Build city advertising headlessly with Blender (bpy 5): a giant LED screen, a hologram kiosk, a Morris column.

    ~/.venvs/bpy/bin/python scripts/blender/build_ads.py [--out apps/web/public/models] [--only ad_led_screen]

Modelled from reference photographs read for proportions and colours only (roadside digital billboards on a monopole,
the hologram fan displays of shopping streets, the Morris columns of Paris). Length along +X, front toward -Y (+z in
the app, toward the road), base on z = 0, one mesh, vertex colours written as raw hex (`build_ocean.lin`).

Two colours are a contract with the runtime (`apps/web/src/xr/shapes/polished-materials.ts`, `AD_KINDS`):
- pure green `#00ff00` is a **screen**: the shader plays an animated advert on it (slides, logo, scrolling text);
- pure blue `#0000ff` is a **hologram**: it turns round the vertical axis, bobs, and is drawn as glowing scan lines.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_models as bm  # noqa: E402
from build_models import Builder, bpy, shade, tint  # noqa: E402
from build_ocean import ell, lin  # noqa: E402

PI = math.pi
SCREEN = lin("#00ff00")
HOLO = lin("#0000ff")
BUDGET = {"ad_led_screen": 1400, "ad_hologram": 2200, "ad_column": 1500, "ad_billboard": 1400, "ad_billboard_travel": 1400, "ad_billboard_car": 1400, "road_sign": 900, "road_sign_no_entry": 700, "road_sign_parking": 800, "street_sign": 1400, "street_sign_bus": 900, "street_sign_crossing": 900}


def ad_led_screen() -> bpy.types.Object:
    """Roadside digital billboard: a 16:9 LED wall (14 x 8 m) in a dark aluminium frame on one tubular steel monopole,
    with a lattice back frame, a service catwalk with a rail under the screen, a ladder up the pole and a concrete
    footing. Screen 1.0 x 0.56, top at about 1.3."""
    b = Builder()
    steel = lin("#8c9196")
    dark = lin("#26292e")
    frame = lin("#3a3e44")
    conc = lin("#b8b2a6")
    zc = 0.98  # centre of the screen
    b.cylinder((0, 0, 0.0), (0, 0, 0.05), 0.11, 0.10, conc, seg=12)  # footing
    b.cylinder((0, 0.05, 0.05), (0, 0.05, zc), 0.045, 0.036, steel, seg=12)  # monopole
    b.cylinder((0, 0.05, 0.05), (0, 0.05, 0.09), 0.07, 0.05, shade(steel, 0.8), seg=12)  # base flange
    for k in range(9):  # ladder rungs
        z = 0.14 + k * 0.06
        b.box((0, 0.105, z), (0.05, 0.006, 0.006), dark)
    for sx in (-0.028, 0.028):
        b.box((sx, 0.105, 0.40), (0.006, 0.006, 0.54), dark)
    # Screen cabinet: frame, back lattice, the LED face (screen marker) proud of the frame
    b.box((0, 0.03, zc), (1.04, 0.07, 0.60), frame, bevel=0.006)
    b.box((0, -0.008, zc), (0.98, 0.012, 0.54), SCREEN)
    for k in range(5):
        x = -0.4 + k * 0.2
        b.box((x, 0.075, zc), (0.016, 0.02, 0.56), dark)
    for z in (zc - 0.2, zc + 0.2):
        b.box((0, 0.075, z), (1.0, 0.02, 0.016), dark)
    b.box((0, 0.05, zc - 0.3), (0.2, 0.06, 0.06), steel)  # head of the pole under the cabinet
    # Catwalk and rail under the screen, lamps aimed up at the face (switched off: the LED wall lights itself)
    b.box((0, -0.05, zc - 0.33), (1.0, 0.11, 0.012), dark)
    b.box((0, -0.10, zc - 0.29), (1.0, 0.006, 0.006), steel)
    for k in range(6):
        b.box((-0.48 + k * 0.192, -0.10, zc - 0.31), (0.006, 0.006, 0.04), steel)
    return b.finish("ad_led_screen", BUDGET["ad_led_screen"], 0.22)


def ad_hologram() -> bpy.types.Object:
    """Hologram kiosk of a shopping street: a round brushed-steel plinth with a lit cyan ring and a glass emitter disc,
    over which a life-size figure (a dancer in mid-step) and two tilted logo rings float as a hologram (hologram marker).
    Plinth 0.36 across, figure about 0.55 tall."""
    b = Builder()
    steel = lin("#b8bec4")
    dark = lin("#2a2d33")
    ring = lin("#8ff3ff")
    glass = lin("#2a6a96")
    b.cylinder((0, 0, 0.0), (0, 0, 0.10), 0.18, 0.17, steel, seg=20)
    b.cylinder((0, 0, 0.10), (0, 0, 0.12), 0.172, 0.165, ring, seg=20)  # lit ring
    b.cylinder((0, 0, 0.12), (0, 0, 0.14), 0.16, 0.15, dark, seg=20)
    b.cylinder((0, 0, 0.14), (0, 0, 0.15), 0.12, 0.12, glass, seg=20)  # emitter disc
    b.box((0, -0.181, 0.05), (0.12, 0.006, 0.05), ring)  # front badge
    # The figure (hologram): a dancer, one arm up, one leg forward
    z0 = 0.2
    ell(b, (0, 0, z0 + 0.50), (0.035, 0.035, 0.045), HOLO, seg=10, rings=7)  # head
    b.cylinder((0, 0, z0 + 0.44), (0, 0, z0 + 0.46), 0.016, 0.016, HOLO, seg=6)  # neck
    ell(b, (0, 0, z0 + 0.36), (0.06, 0.035, 0.085), HOLO, seg=10, rings=6)  # chest
    ell(b, (0, 0, z0 + 0.25), (0.05, 0.03, 0.05), HOLO, seg=10, rings=6)  # hips
    b.cylinder((0.055, 0, z0 + 0.42), (0.10, -0.01, z0 + 0.56), 0.016, 0.012, HOLO, seg=6)  # raised arm
    b.cylinder((0.10, -0.01, z0 + 0.56), (0.09, -0.02, z0 + 0.66), 0.012, 0.01, HOLO, seg=6)
    b.cylinder((-0.055, 0, z0 + 0.42), (-0.11, 0.0, z0 + 0.33), 0.016, 0.012, HOLO, seg=6)  # lowered arm
    b.cylinder((-0.11, 0.0, z0 + 0.33), (-0.13, -0.03, z0 + 0.25), 0.012, 0.01, HOLO, seg=6)
    b.cylinder((0.025, 0, z0 + 0.22), (0.05, -0.08, z0 + 0.10), 0.022, 0.016, HOLO, seg=6)  # front leg
    b.cylinder((0.05, -0.08, z0 + 0.10), (0.05, -0.10, z0 - 0.02), 0.016, 0.012, HOLO, seg=6)
    b.cylinder((-0.025, 0, z0 + 0.22), (-0.04, 0.05, z0 + 0.10), 0.022, 0.016, HOLO, seg=6)  # back leg
    b.cylinder((-0.04, 0.05, z0 + 0.10), (-0.07, 0.06, z0 + 0.0), 0.016, 0.012, HOLO, seg=6)
    # Two tilted logo rings round the figure
    for k, (zz, tilt) in enumerate(((z0 + 0.30, 0.25), (z0 + 0.46, -0.3))):
        n = 22
        r = 0.15 - 0.02 * k
        for i in range(n):
            a0, a1 = 2 * PI * i / n, 2 * PI * (i + 1) / n
            p0 = (r * math.cos(a0), r * math.sin(a0), zz + tilt * r * math.sin(a0))
            p1 = (r * math.cos(a1), r * math.sin(a1), zz + tilt * r * math.sin(a1))
            b.cylinder(p0, p1, 0.006, 0.006, HOLO, seg=4)
    return b.finish("ad_hologram", BUDGET["ad_hologram"], 0.18)


def ad_column() -> bpy.types.Object:
    """Paris Morris column (colonne Morris): a dark-green cast-iron drum on a moulded base, the poster band (here a
    curved digital screen, screen marker) under a frieze of lamps, a scalloped cornice and a little onion dome with a
    finial. 0.26 across, 0.95 tall."""
    b = Builder()
    green = lin("#22412f")
    green2 = lin("#2d5a40")
    gold = lin("#c9a54a")
    lamp = lin("#ffd890")
    b.cylinder((0, 0, 0.0), (0, 0, 0.06), 0.13, 0.125, green, seg=18)  # moulded base
    b.cylinder((0, 0, 0.06), (0, 0, 0.09), 0.118, 0.112, green2, seg=18)
    b.cylinder((0, 0, 0.09), (0, 0, 0.62), 0.108, 0.108, SCREEN, seg=24)  # poster band, an animated screen
    for i in range(8):  # cast-iron ribs over the band
        a = 2 * PI * i / 8
        b.box((0.111 * math.cos(a), 0.111 * math.sin(a), 0.355), (0.012, 0.012, 0.53), green, rot_z=a)
    b.cylinder((0, 0, 0.62), (0, 0, 0.66), 0.118, 0.12, green2, seg=18)
    b.cylinder((0, 0, 0.66), (0, 0, 0.70), 0.122, 0.122, lamp, seg=18)  # lit frieze
    b.cylinder((0, 0, 0.70), (0, 0, 0.74), 0.135, 0.12, green, seg=18)  # cornice
    for i in range(12):  # scallops
        a = 2 * PI * i / 12
        ell(b, (0.128 * math.cos(a), 0.128 * math.sin(a), 0.735), (0.02, 0.02, 0.014), green2, seg=6, rings=4)
    ell(b, (0, 0, 0.80), (0.095, 0.095, 0.08), green2, seg=16, rings=8)  # dome
    b.cylinder((0, 0, 0.86), (0, 0, 0.95), 0.012, 0.003, gold, seg=6)  # finial
    b.sphere((0, 0, 0.885), (0.016, 0.016, 0.016), gold, seg=8, rings=5)
    return b.finish("ad_column", BUDGET["ad_column"], 0.25)


def _seven(b: Builder, x: float, y: float, z: float, h: float, digit: str, color) -> None:
    """A digit drawn with seven bar segments on a sign face (in the x-z plane at depth y)."""
    seg = {"0": "abcdef", "5": "afgcd", "3": "abgcd", "7": "abc", "1": "bc"}[digit]
    w, t = h * 0.55, h * 0.13
    bars = {
        "a": (x, z + h / 2, w, t), "g": (x, z, w, t), "d": (x, z - h / 2, w, t),
        "f": (x - w / 2, z + h / 4, t, h / 2), "b": (x + w / 2, z + h / 4, t, h / 2),
        "e": (x - w / 2, z - h / 4, t, h / 2), "c": (x + w / 2, z - h / 4, t, h / 2),
    }
    for s in seg:
        cx, cz, sx, sz = bars[s]
        b.box((cx, y, cz), (sx, 0.006, sz), color)


def _billboard(name: str, poster) -> bpy.types.Object:
    """Classic 48-sheet roadside billboard (12 x 3 m): a printed poster in a galvanised frame on two steel I-beam legs,
    a catwalk with a guard rail along the front, three gooseneck floodlights over the top, braces behind. `poster(b, zc)`
    paints the advert on the face (x across, z up, front toward -y)."""
    b = Builder()
    steel = lin("#7d8287")
    dark = lin("#2c2f33")
    lamp = lin("#ffd890")
    conc = lin("#b8b2a6")
    zc = 0.72
    for sx in (-0.3, 0.3):
        b.box((sx, 0.04, 0.02), (0.1, 0.1, 0.04), conc)
        b.box((sx, 0.04, zc / 2), (0.045, 0.03, zc), steel)  # I-beam: web and flanges
        b.box((sx, 0.025, zc / 2), (0.06, 0.006, zc), steel)
        b.box((sx, 0.055, zc / 2), (0.06, 0.006, zc), steel)
        b.cylinder((sx, 0.05, 0.2), (sx * 0.2, 0.06, zc - 0.1), 0.008, 0.008, dark, seg=4)  # brace
    b.box((0, 0.02, zc + 0.02), (1.02, 0.04, 0.30), dark, bevel=0.004)  # frame
    b.box((0, -0.002, zc + 0.02), (0.98, 0.006, 0.27), lin("#f2efe6"))  # poster paper
    poster(b, zc + 0.02)
    b.box((0, -0.05, zc - 0.15), (1.0, 0.11, 0.01), dark)  # catwalk
    b.box((0, -0.10, zc - 0.11), (1.0, 0.005, 0.005), steel)
    for k in range(6):
        b.box((-0.48 + k * 0.192, -0.10, zc - 0.13), (0.005, 0.005, 0.04), steel)
    for sx in (-0.33, 0.0, 0.33):  # goosenecks and floodlights
        b.cylinder((sx, 0.02, zc + 0.17), (sx, -0.08, zc + 0.22), 0.006, 0.006, dark, seg=4)
        b.box((sx, -0.09, zc + 0.215), (0.05, 0.03, 0.02), dark)
        b.box((sx, -0.09, zc + 0.203), (0.044, 0.026, 0.004), lamp)
    return b.finish(name, BUDGET[name], 0.2)


def _poster_soda(b: Builder, zc: float) -> None:
    red = lin("#c8202a")
    b.box((0, -0.006, zc), (0.96, 0.004, 0.25), red)
    for k in range(10):  # white wave ribbon
        x = -0.45 + k * 0.1
        b.box((x, -0.009, zc - 0.02 + 0.03 * math.sin(k * 0.9)), (0.105, 0.004, 0.025), lin("#f6f4ee"))
    b.box((0.30, -0.010, zc + 0.0), (0.06, 0.004, 0.18), lin("#3a1a12"))  # bottle
    b.box((0.30, -0.010, zc + 0.11), (0.025, 0.004, 0.04), lin("#3a1a12"))
    b.box((0.30, -0.012, zc - 0.0), (0.06, 0.004, 0.04), red)
    for k in range(5):  # slogan
        b.box((-0.36 + k * 0.07, -0.010, zc + 0.08), (0.05, 0.004, 0.035), lin("#f6f4ee"))


def _poster_travel(b: Builder, zc: float) -> None:
    for k, col in enumerate(("#f0a14a", "#f6c46a", "#7cc6e8", "#2f86b8")):  # sunset sky to sea
        b.box((0, -0.006, zc + 0.09 - k * 0.06), (0.96, 0.004, 0.065), lin(col))
    b.cylinder((-0.2, -0.009, zc + 0.02), (-0.2, -0.011, zc + 0.02), 0.06, 0.06, lin("#fff1c4"), seg=14)  # sun
    b.box((0.25, -0.010, zc - 0.03), (0.012, 0.004, 0.16), lin("#4a3424"))  # palm trunk
    for a in range(5):
        ang = -0.9 + a * 0.45
        b.box((0.25 + 0.05 * math.cos(ang), -0.011, zc + 0.05 + 0.02 * math.sin(ang)), (0.1, 0.004, 0.02), lin("#2f6a34"), rot_z=0.0)
    for k in range(4):
        b.box((-0.38 + k * 0.08, -0.010, zc - 0.09), (0.06, 0.004, 0.03), lin("#ffffff"))


def _poster_car(b: Builder, zc: float) -> None:
    b.box((0, -0.006, zc), (0.96, 0.004, 0.25), lin("#15181d"))
    b.box((0.1, -0.009, zc - 0.04), (0.42, 0.004, 0.07), lin("#c9ced4"))  # car body
    b.box((0.08, -0.009, zc + 0.01), (0.24, 0.004, 0.05), lin("#8e959c"))  # cabin
    for x in (-0.04, 0.24):
        b.cylinder((x, -0.011, zc - 0.08), (x, -0.013, zc - 0.08), 0.03, 0.03, lin("#0c0d0f"), seg=12)
    b.box((-0.32, -0.010, zc + 0.07), (0.24, 0.004, 0.04), lin("#ffcc33"))
    b.box((-0.34, -0.010, zc + 0.02), (0.2, 0.004, 0.02), lin("#e8e8e8"))


def ad_billboard() -> bpy.types.Object:
    return _billboard("ad_billboard", _poster_soda)


def ad_billboard_travel() -> bpy.types.Object:
    return _billboard("ad_billboard_travel", _poster_travel)


def ad_billboard_car() -> bpy.types.Object:
    return _billboard("ad_billboard_car", _poster_car)


def _sign_post(b: Builder, h: float) -> None:
    galv = lin("#a7adb3")
    b.cylinder((0, 0, 0.0), (0, 0, 0.02), 0.035, 0.03, lin("#9c978c"), seg=10)
    b.cylinder((0, 0, 0.0), (0, 0, h), 0.014, 0.014, galv, seg=10)
    b.cylinder((0, 0, h), (0, 0, h + 0.01), 0.016, 0.012, galv, seg=10)


def road_sign() -> bpy.types.Object:
    """European speed-limit sign: a 60 cm disc with a red ring, white face and black 50, on a galvanised post with two
    clamps; the grey back of the plate behind. 0.2 across, 0.74 tall."""
    b = Builder()
    _sign_post(b, 0.62)
    z = 0.62
    b.cylinder((0, 0.012, z), (0, 0.004, z), 0.1, 0.1, lin("#8b9096"), seg=20)  # plate back
    b.cylinder((0, 0.004, z), (0, -0.002, z), 0.1, 0.1, lin("#c9202a"), seg=20)  # red ring
    b.cylinder((0, -0.002, z), (0, -0.004, z), 0.078, 0.078, lin("#f4f2ec"), seg=20)  # white face
    _seven(b, -0.028, -0.006, z, 0.07, "5", lin("#141414"))
    _seven(b, 0.028, -0.006, z, 0.07, "0", lin("#141414"))
    for dz in (-0.05, 0.05):
        b.box((0, 0.012, z + dz), (0.04, 0.012, 0.012), lin("#7d8287"))
    return b.finish("road_sign", BUDGET["road_sign"], 0.2)


def road_sign_no_entry() -> bpy.types.Object:
    """No-entry sign: a red disc with a white bar, on a galvanised post."""
    b = Builder()
    _sign_post(b, 0.62)
    z = 0.62
    b.cylinder((0, 0.012, z), (0, 0.004, z), 0.1, 0.1, lin("#8b9096"), seg=20)
    b.cylinder((0, 0.004, z), (0, -0.003, z), 0.1, 0.1, lin("#c9202a"), seg=20)
    b.box((0, -0.005, z), (0.13, 0.006, 0.032), lin("#f4f2ec"))
    return b.finish("road_sign_no_entry", BUDGET["road_sign_no_entry"], 0.2)


def road_sign_parking() -> bpy.types.Object:
    """Parking sign: a blue square with a white P (bars and a bowl), a small plate with the hours under it."""
    b = Builder()
    _sign_post(b, 0.64)
    z = 0.6
    b.box((0, 0.006, z), (0.17, 0.008, 0.17), lin("#8b9096"))
    b.box((0, -0.001, z), (0.165, 0.006, 0.165), lin("#1f5aa8"))
    b.box((-0.025, -0.005, z), (0.022, 0.006, 0.11), lin("#f4f2ec"))  # stem of the P
    b.box((0.0, -0.005, z + 0.045), (0.06, 0.006, 0.02), lin("#f4f2ec"))
    b.box((0.0, -0.005, z + 0.005), (0.06, 0.006, 0.02), lin("#f4f2ec"))
    b.box((0.03, -0.005, z + 0.025), (0.02, 0.006, 0.05), lin("#f4f2ec"))
    b.box((0, -0.001, z - 0.12), (0.15, 0.006, 0.05), lin("#f4f2ec"))  # hours plate
    for k in range(3):
        b.box((-0.04 + k * 0.04, -0.005, z - 0.12), (0.03, 0.004, 0.012), lin("#222428"))
    return b.finish("road_sign_parking", BUDGET["road_sign_parking"], 0.2)


def street_sign() -> bpy.types.Object:
    """Street corner name signs (New York style): two green blades with white lettering crossed on top of a black
    lamp-style post with a finial, a small one-way blade under them. 0.5 across, 0.8 tall."""
    b = Builder()
    black = lin("#1d1f22")
    green = lin("#1f6b3e")
    white = lin("#f2f2ee")
    b.cylinder((0, 0, 0.0), (0, 0, 0.05), 0.04, 0.032, black, seg=12)  # cast base
    b.cylinder((0, 0, 0.05), (0, 0, 0.72), 0.016, 0.014, black, seg=10)
    b.sphere((0, 0, 0.735), (0.022, 0.022, 0.022), black, seg=8, rings=5)
    for k, (z, rot) in enumerate(((0.68, 0.0), (0.64, PI / 2))):
        b.box((0, 0, z), (0.48, 0.012, 0.06), green, bevel=0.003, rot_z=rot)
        for i in range(7):  # letters, both faces
            u = -0.18 + i * 0.055
            for s in (-1, 1):
                dx, dy = (u, s * 0.008) if rot == 0 else (s * 0.008, u)
                b.box((dx, dy, z), (0.035 if rot == 0 else 0.004, 0.004 if rot == 0 else 0.035, 0.03), white)
        b.box((0, 0, z - 0.032), (0.48 if rot == 0 else 0.012, 0.012 if rot == 0 else 0.48, 0.004), white, rot_z=0.0)
    b.box((0.12, 0, 0.52), (0.26, 0.01, 0.06), black)  # one-way blade
    b.box((0.115, -0.006, 0.52), (0.18, 0.004, 0.014), white)
    b.box((0.21, -0.006, 0.52), (0.03, 0.004, 0.035), white)
    return b.finish("street_sign", BUDGET["street_sign"], 0.2)


def street_sign_bus() -> bpy.types.Object:
    """Bus stop: a pole with the round stop flag, the timetable case and a little bench beside it."""
    b = Builder()
    _sign_post(b, 0.7)
    b.cylinder((0, 0.006, 0.68), (0, -0.004, 0.68), 0.06, 0.06, lin("#c9202a"), seg=18)
    b.box((0, -0.006, 0.68), (0.07, 0.004, 0.03), lin("#f4f2ec"))
    b.box((0, -0.006, 0.596), (0.12, 0.008, 0.07), lin("#1f5aa8"))
    b.box((0, -0.012, 0.42), (0.09, 0.012, 0.14), lin("#2a6a96"))  # timetable case (glass)
    b.box((0, -0.019, 0.42), (0.07, 0.002, 0.11), lin("#f4f2ec"))
    for x in (0.12, 0.34):
        b.box((x, 0.0, 0.08), (0.02, 0.07, 0.16), lin("#5a5e66"))
    b.box((0.23, 0.0, 0.16), (0.26, 0.08, 0.015), lin("#8a6a4a"))
    return b.finish("street_sign_bus", BUDGET["street_sign_bus"], 0.2)


def street_sign_crossing() -> bpy.types.Object:
    """Pedestrian crossing sign: a blue square with a white triangle and a walking figure, an amber beacon on top."""
    b = Builder()
    _sign_post(b, 0.66)
    z = 0.58
    b.box((0, 0.006, z), (0.16, 0.008, 0.16), lin("#8b9096"))
    b.box((0, -0.001, z), (0.155, 0.006, 0.155), lin("#1f5aa8"))
    for k in range(6):  # white triangle, stepped
        w = 0.13 - k * 0.02
        b.box((0, -0.005, z - 0.05 + k * 0.018), (w, 0.004, 0.018), lin("#f4f2ec"))
    b.box((0, -0.008, z - 0.005), (0.014, 0.004, 0.05), lin("#141414"))
    b.sphere((0, -0.008, z + 0.03), (0.009, 0.004, 0.009), lin("#141414"), seg=6, rings=4)
    b.box((0, -0.008, z - 0.04), (0.04, 0.004, 0.01), lin("#141414"))
    b.sphere((0, 0, 0.7), (0.03, 0.03, 0.03), lin("#ffc247"), seg=10, rings=6)  # beacon
    return b.finish("street_sign_crossing", BUDGET["street_sign_crossing"], 0.2)


ADS = {
    "ad_led_screen": ad_led_screen,
    "ad_hologram": ad_hologram,
    "ad_column": ad_column,
    "ad_billboard": ad_billboard,
    "ad_billboard_travel": ad_billboard_travel,
    "ad_billboard_car": ad_billboard_car,
    "road_sign": road_sign,
    "road_sign_no_entry": road_sign_no_entry,
    "road_sign_parking": road_sign_parking,
    "street_sign": street_sign,
    "street_sign_bus": street_sign_bus,
    "street_sign_crossing": street_sign_crossing,
}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="apps/web/public/models")
    ap.add_argument("--only", default="")
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    wanted = [n for n in args.only.split(",") if n] or list(ADS)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ok = True
    for name in wanted:
        obj = ADS[name]()
        obj.name = name
        tris, size = bm.export(obj, args.out)
        flag = "ok" if tris <= BUDGET[name] * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:16s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

"""Shared building blocks for the realistic village, town-prop and zoo models (build_village, build_town_props, build_zoo).

All of them write into a `build_models.Builder` and use the raw-hex `lin()` of build_ocean, so the colour typed is the
colour stored. Closed solids only (the Builder orients normals of the whole mesh at once):

- `extrude_x`: a closed prism swept along +X from any (y, z) outline, every face painted by `color_fn(centre, normal)`.
  Cut into cells, the colour function paints stones, tiles and plaster patch by patch (no flat single colour).
- `masonry`: a rectangular block of cells in varied stone / brick tones.
- `gable_roof`: a real gable roof (closed, thick, with a tile grid and gable cheeks) instead of stacked boxes.
- `gable_wall`: the house body whose top is the gable triangle, in patchy plaster or stone.
- `tube`: a tapered tube through points with a radius per point (limbs, necks, tails), smooth joints.
- `hv`: a deterministic hash in [-1, 1] for per-cell colour variation.
"""

from __future__ import annotations

import math

import bmesh
from mathutils import Euler, Matrix, Vector

from build_models import Builder, shade

PI = math.pi


def hv(*ints: int) -> float:
    """Deterministic hash of integers in [-1, 1] (no random state, so every build gives the same file)."""
    h = 2166136261
    for i in ints:
        h = ((h ^ (int(i) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
        h ^= h >> 13
    h = (h * 1274126177) & 0xFFFFFFFF
    return ((h >> 8) & 0xFFFF) / 32767.5 - 1.0


def vary(color, amount: float, *ints: int, warm: float = 0.0):
    """A colour darkened / lightened by `amount` (0.1 = about 10 %) with a hash, and a slight warm/cool drift."""
    k = 1.0 + amount * hv(*ints)
    d = warm * hv(*ints, 7)
    return (
        min(1.0, max(0.0, color[0] * (k + d))),
        min(1.0, max(0.0, color[1] * k)),
        min(1.0, max(0.0, color[2] * (k - d))),
        1.0,
    )


def rbox(b: Builder, center, size, color, rot=(0.0, 0.0, 0.0)):
    """Box with full XYZ Euler rotation (no bevel: 12 triangles)."""
    m = (
        Matrix.Translation(center)
        @ Euler(rot, "XYZ").to_matrix().to_4x4()
        @ Matrix.Diagonal((size[0] / 2, size[1] / 2, size[2] / 2, 1.0))
    )
    return b._add(bmesh.ops.create_cube, m, color, size=2.0)


def yawed(b: Builder, pivot, yaw: float, build, shift=(0.0, 0.0)):
    """Run `build()` and turn everything it created by `yaw` radians about the vertical axis through `pivot` (x, y)."""
    before = set(b.bm.verts)
    build()
    new = [v for v in b.bm.verts if v not in before]
    if yaw:
        bmesh.ops.rotate(b.bm, verts=new, cent=(pivot[0], pivot[1], 0.0), matrix=Matrix.Rotation(yaw, 3, "Z"))
    if shift != (0.0, 0.0):
        bmesh.ops.translate(b.bm, verts=new, vec=(shift[0], shift[1], 0.0))


def extrude_x(b: Builder, section, xs, color_fn):
    """Closed prism: the (y, z) outline `section` (counter-clockwise seen from +X) swept through the stations `xs`."""
    n = len(section)
    rings = [[b.bm.verts.new((x, y, z)) for (y, z) in section] for x in xs]
    faces = []
    for i in range(len(xs) - 1):
        for k in range(n):
            faces.append(b.bm.faces.new([rings[i][k], rings[i][(k + 1) % n], rings[i + 1][(k + 1) % n], rings[i + 1][k]]))
    faces.append(b.bm.faces.new(rings[0][::-1]))
    faces.append(b.bm.faces.new(rings[-1]))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    for f in faces:
        b._paint([f], color_fn(f.calc_center_median(), f.normal))
    return faces


def stone_fn(base, seed: int = 0, cell: float = 0.09, course: float = 0.05, amount: float = 0.16, warm: float = 0.05, moss=None, moss_below: float = 0.0):
    """Colour function for stone or brick cells: a hashed tone per (cell, course); optional moss near the ground."""

    def fn(p, n):
        u = p.x if abs(n.x) < 0.7 else p.y
        r = math.floor(p.z / course + 1e-6)
        c = math.floor(u / cell + 0.5)
        col = vary(base, amount, c, r, seed, warm=warm)
        if moss is not None and p.z < moss_below:
            col = tuple(col[i] + (moss[i] - col[i]) * 0.55 * max(0.0, hv(c, r, seed + 5)) for i in range(3)) + (1.0,)
        return col

    return fn


def masonry(b: Builder, x0, x1, y0, y1, z0, z1, base, seed=0, cell=0.09, course=0.05, amount=0.16, warm=0.05, moss=None, moss_below=0.0, top=None):
    """A block of stone / brick cells (closed). `top` colours the top face (default a shade of `base`)."""
    cols = max(2, round((x1 - x0) / cell))
    xs = [x0 + (x1 - x0) * i / cols for i in range(cols + 1)]
    rows = max(1, round((z1 - z0) / course))
    zs = [z0 + (z1 - z0) * i / rows for i in range(rows + 1)]
    cols_y = max(1, round((y1 - y0) / cell))
    ys = [y0 + (y1 - y0) * i / cols_y for i in range(cols_y + 1)]
    # counter-clockwise from +X: bottom-left up the left side, along the top, down the right side, back along the bottom
    sec = [(y0, z) for z in zs[:-1]] + [(y, z1) for y in ys[:-1]] + [(y1, z) for z in reversed(zs[1:])] + [(y, z0) for y in reversed(ys[1:])]
    inner = stone_fn(base, seed, cell, course, amount, warm, moss, moss_below)
    topc = top or shade(base, 1.08)

    def fn(p, n):
        if n.z > 0.7:
            return vary(topc, 0.08, int(p.x * 40), int(p.y * 40), seed)
        if n.z < -0.7:
            return shade(base, 0.5)
        return inner(p, n)

    return extrude_x(b, sec, xs, fn)


def gable_wall(b: Builder, x0, x1, hw, z0, z_eave, z_apex, color_fn, cols=None, rows=None):
    """The body of a gable house: a rectangle (half-width `hw` in y) topped by the gable triangle, swept from x0 to x1."""
    cols = cols or max(3, round((x1 - x0) / 0.14))
    xs = [x0 + (x1 - x0) * i / cols for i in range(cols + 1)]
    rows = rows or max(2, round((z_eave - z0) / 0.14))
    zs = [z0 + (z_eave - z0) * i / rows for i in range(rows + 1)]
    sec = [(-hw, z) for z in zs[:-1]] + [(-hw, z_eave), (0.0, z_apex), (hw, z_eave)] + [(hw, z) for z in reversed(zs[1:-1])] + [(hw, zs[0])]
    # the section runs up the -y side, over the gable and down the +y side: reverse it so it is counter-clockwise
    return extrude_x(b, sec[::-1], xs, color_fn)


def gable_roof(
    b: Builder,
    cx: float,
    cy: float,
    base_z: float,
    length_x: float,
    width_y: float,
    height_z: float,
    color,
    overhang: float = 0.11,
    courses: int = 5,
    gable_color=None,
    seed: int = 0,
    thick: float = 0.04,
    yaw: float = 0.0,
    ridge: bool = True,
    cell: float = 0.09,
    moss=None,
):
    """A closed gable roof: a thick slab with a grid of tile cells on each slope (one colour per cell, darker courses),
    an eave fascia, and a ridge cap. Ridge along X (turned by `yaw` about (cx, cy))."""
    lx = length_x + overhang * 2
    hy = width_y / 2 + overhang
    cols = max(3, round(lx / cell))
    xs = [cx - lx / 2 + lx * i / cols for i in range(cols + 1)]
    zr = base_z + height_z
    drop = thick * math.hypot(hy, height_z) / hy
    sec = []
    for r in range(courses + 1):
        t = r / courses
        sec.append((cy - hy * (1 - t), base_z + height_z * t))
    for r in range(1, courses + 1):
        t = 1 - r / courses
        sec.append((cy + hy * (1 - t), base_z + height_z * t))
    sec += [(cy + hy, base_z - drop), (cy, zr - drop), (cy - hy, base_z - drop)]
    gcol = gable_color or shade(color, 0.7)
    step = lx / cols

    def fn(p, n):
        if abs(n.x) > 0.8:
            return gcol
        if n.z > 0.15:
            t = 1 - abs(p.y - cy) / hy
            row = min(courses - 1, max(0, math.floor(t * courses)))
            col = math.floor((p.x - xs[0]) / step)
            side = 1 if p.y > cy else 0
            c = vary(color, 0.14, col, row, seed + side * 31, warm=0.05)
            c = shade(c, 0.9 + 0.1 * (row % 2) - 0.06 * (1 - t))
            if moss is not None and hv(col, row, seed + 3) > 0.62:
                c = tuple(c[i] + (moss[i] - c[i]) * 0.5 for i in range(3)) + (1.0,)
            return c
        return shade(color, 0.45)

    def build():
        extrude_x(b, sec, xs, fn)
        if ridge:
            b.cylinder((cx - lx / 2 + 0.01, cy, zr + 0.004), (cx + lx / 2 - 0.01, cy, zr + 0.004), 0.03, 0.03, shade(color, 0.7), seg=6)

    yawed(b, (cx, cy), yaw, build)


def tube(b: Builder, pts, radii, color, seg: int = 7, cap: bool = True, joint: bool = True):
    """A tapered tube through `pts` with a radius per point; spheres at the joints keep it smooth (limbs, necks, tails).
    `color` may be a colour or a function of the position along the tube (0..1)."""
    from build_ocean import ell  # local import: build_ocean imports the Builder module too

    n = len(pts) - 1
    for i in range(n):
        col = color(i / max(1, n - 1)) if callable(color) else color
        b.cylinder(pts[i], pts[i + 1], radii[i], radii[i + 1], col, seg=seg, cap=(cap and i == n - 1))
        if joint and 0 < i:
            ell(b, pts[i], (radii[i],) * 3, col, seg=seg, rings=4)
    if joint:
        col = color(0.0) if callable(color) else color
        ell(b, pts[0], (radii[0],) * 3, col, seg=seg, rings=4)


def lathe(b: Builder, profile, seg: int, color_fn, closed: bool = False, phase: float = 0.0, squash=(1.0, 1.0)):
    """Surface of revolution about the vertical axis through the origin. `profile` = [(radius, z), ...]; a radius of 0 is a
    single vertex on the axis. Open profiles must start and end on the axis (a closed solid) or set `closed=True`
    (a ring section: wall with an inside). `color_fn(centre, normal)` paints every face."""
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([b.bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append([b.bm.verts.new((r * squash[0] * math.cos(phase + 2 * PI * k / seg), r * squash[1] * math.sin(phase + 2 * PI * k / seg), z)) for k in range(seg)])
    faces = []
    last = len(rings) if closed else len(rings) - 1
    for i in range(last):
        a, c = rings[i], rings[(i + 1) % len(rings)]
        for k in range(seg):
            quad = [a[k % len(a)], a[(k + 1) % len(a)], c[(k + 1) % len(c)], c[k % len(c)]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                faces.append(b.bm.faces.new(uniq))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    for f in faces:
        b._paint([f], color_fn(f.calc_center_median(), f.normal))
    return faces


def catmull(pts, n: int):
    """`n` points along the Catmull-Rom curve through `pts` (a smooth path for necks, trunks, legs, tails)."""
    p = [Vector(q) for q in pts]
    if len(p) == 2:
        return [p[0].lerp(p[1], i / (n - 1)) for i in range(n)]
    ext = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    segs = len(p) - 1
    out = []
    for i in range(n):
        t = i / (n - 1) * segs
        k = min(int(t), segs - 1)
        u = t - k
        p0, p1, p2, p3 = ext[k], ext[k + 1], ext[k + 2], ext[k + 3]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u**3))
    return out


def ring_tube(b: Builder, pts, radii, color_fn, seg: int = 8, n: int = 8, squash=(1.0, 1.0), cap: bool = True):
    """A smooth tapered tube along the curve through `pts`, radius interpolated through `radii`; every face painted by
    `color_fn(centre, normal, t)` (t = 0..1 along the tube). Closed at both ends (a radius of 0 closes to a point)."""
    path = catmull(pts, n)
    m = len(radii) - 1

    def rad(i):
        t = i / (n - 1) * m
        k = min(int(t), m - 1)
        return radii[k] + (radii[k + 1] - radii[k]) * (t - k)

    rings = []
    normal = None
    for i, c in enumerate(path):
        tan = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        if normal is None:
            ref = Vector((0, 0, 1)) if abs(tan.z) < 0.9 else Vector((1, 0, 0))
            normal = tan.cross(ref).normalized()
        else:
            normal = (normal - tan * normal.dot(tan)).normalized()
        binorm = tan.cross(normal)
        r = rad(i)
        if r <= 1e-5:
            rings.append([b.bm.verts.new(c)])
        else:
            rings.append([b.bm.verts.new(c + (normal * math.cos(2 * PI * k / seg) * squash[0] + binorm * math.sin(2 * PI * k / seg) * squash[1]) * r) for k in range(seg)])
    faces = []
    for i in range(n - 1):
        a, c = rings[i], rings[i + 1]
        for k in range(seg):
            quad = [a[k % len(a)], a[(k + 1) % len(a)], c[(k + 1) % len(c)], c[k % len(c)]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                faces.append((b.bm.faces.new(uniq), i / (n - 1)))
    if cap:
        for ring, t in ((rings[0], 0.0), (rings[-1], 1.0)):
            if len(ring) > 2:
                faces.append((b.bm.faces.new(ring if t else ring[::-1]), t))
    bmesh.ops.recalc_face_normals(b.bm, faces=[f for f, _ in faces])
    for f, t in faces:
        b._paint([f], color_fn(f.calc_center_median(), f.normal, t))
    return path


def cells(p, size: float, seed: int = 0):
    """3D Voronoi cells of the given size: (cell id, margin to the nearest border in cell units). Patches of a giraffe coat."""
    gx, gy, gz = p.x / size, p.y / size, p.z / size
    ix, iy, iz = math.floor(gx), math.floor(gy), math.floor(gz)
    best, second, bid = 9.0, 9.0, (0, 0, 0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                cx, cy, cz = ix + dx, iy + dy, iz + dz
                fx = cx + 0.5 + 0.42 * hv(cx, cy, cz, seed, 1)
                fy = cy + 0.5 + 0.42 * hv(cx, cy, cz, seed, 2)
                fz = cz + 0.5 + 0.42 * hv(cx, cy, cz, seed, 3)
                d = math.sqrt((gx - fx) ** 2 + (gy - fy) ** 2 + (gz - fz) ** 2)
                if d < best:
                    second, best, bid = best, d, (cx, cy, cz)
                elif d < second:
                    second = d
    return bid, second - best

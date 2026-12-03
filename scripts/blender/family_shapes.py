"""Shared sculpting helpers for the Halloween and Fantasy model scripts (bpy 5, run inside the build scripts).

    rings_surface  a skin through stacked rings of points (the base of everything below)
    lathe          a surface of revolution from a (radius, z) profile, with an optional per-vertex modifier
    tube           a smooth tube through control points (Catmull-Rom), radius per point, parallel-transport frames
    extrude        a convex or simple polygon pushed along a vector (gable roofs, mansard profiles, slabs)
    decal          a flat polygon laid on a surface (carved faces, runes, windows) with an optional dark rim
    vary           a seeded multiplicative colour variation (no flat single colour on a big part)

Colours are written raw (see `lin` in build_ocean.py). The Builder's `finish` welds, orients and triangulates.
"""

from __future__ import annotations

import math

from mathutils import Vector, noise

PI = math.pi


def vn(p, seed: float = 0.0, scale: float = 1.0) -> float:
    """Seeded 3D noise in about [-1, 1]."""
    v = Vector(p) * scale
    return noise.noise(v + Vector((seed * 1.31, seed * 0.77, seed * 1.93)))


def vary(color, p, seed: float = 0.0, scale: float = 3.0, amount: float = 0.18, warm: float = 0.0):
    """Colour times a noise factor; `warm` shifts the hue a little toward red (positive) or blue (negative)."""
    n = vn(p, seed, scale)
    k = 1.0 + amount * n
    return (min(1.0, max(0.0, color[0] * (k + warm * n))), min(1.0, max(0.0, color[1] * k)), min(1.0, max(0.0, color[2] * (k - warm * n))), 1.0)


def rings_surface(b, rings, color_fn, cap0: bool = False, cap1: bool = False):
    """Skin through `rings` (lists of Vectors, same length, closed round). Coincident ring points share one vertex.
    `color_fn(point, t, u)` gives the colour of each VERTEX (t along the rings, u round): colours are per vertex so
    neighbouring faces share vertices in the GLB (a per-face colour splits every vertex and triples the file)."""
    bm = b.bm
    n = len(rings[0])
    m = len(rings)
    rows = []
    cols = {}
    for i, r in enumerate(rings):
        pts = [Vector(p) for p in r]
        t = i / max(1, m - 1)
        if max((p - pts[0]).length for p in pts) < 1e-6:
            v = bm.verts.new(pts[0])
            cols[v] = color_fn(pts[0], t, 0.5)
            rows.append([v] * n)
        else:
            row = []
            for k, p in enumerate(pts):
                v = bm.verts.new(p)
                cols[v] = color_fn(p, t, k / n)
                row.append(v)
            rows.append(row)
    faces = []

    def add(vs):
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        b._paint([f], cols[vs[0]])
        for loop in f.loops:
            loop[b.layer] = cols[loop.vert]
        faces.append(f)

    for i in range(m - 1):
        for k in range(n):
            quad = [rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                add(uniq)
    for cap, row in ((cap0, rows[0]), (cap1, rows[-1])):
        if cap and len(set(row)) >= 3:
            add(list(dict.fromkeys(row)))
    return faces


def _col(color):
    return color if callable(color) else (lambda c, t, u: color)


def lathe(b, profile, seg, color, centre=(0.0, 0.0), mod=None, cap0=True, cap1=True, phase=0.0):
    """Surface of revolution round the Z axis. `profile` = [(radius, z), ...] bottom to top.
    `mod(r, z, a, t)` returns the new (r, z) (lobes, folds, noise). `color` is a colour or `fn(centre, t, u)`."""
    rings = []
    m = len(profile)
    for i, (r, z) in enumerate(profile):
        ring = []
        for k in range(seg):
            a = phase + 2 * PI * k / seg
            rr, zz = (r, z) if mod is None else mod(r, z, a, i / max(1, m - 1))
            ring.append(Vector((centre[0] + rr * math.cos(a), centre[1] + rr * math.sin(a), zz)))
        rings.append(ring)
    return rings_surface(b, rings, _col(color), cap0 and profile[0][0] > 1e-6, cap1 and profile[-1][0] > 1e-6)


def catmull(pts, sub: int):
    """Smooth samples through `pts` (Vectors). Returns (points, control-index parameter of each)."""
    pts = [Vector(p) for p in pts]
    if len(pts) == 2:
        return [pts[0].lerp(pts[1], s / sub) for s in range(sub + 1)], [s / sub for s in range(sub + 1)]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out, par = [], []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1 : i + 3]
        for s in range(sub):
            t = s / sub
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            par.append(i - 1 + t)
    out.append(pts[-1])
    par.append(len(pts) - 1)
    return out, par


def tube(b, pts, radii, seg=8, sub=2, color=None, cap0=True, cap1=True, mod=None, twist=0.0):
    """Smooth tube through control points; `radii` is one radius per control point. `mod(t, a)` scales a radius
    (flares, buttresses, ridges). Radius 0 at an end closes it to a point."""
    path, par = catmull(pts, sub)
    n = len(path)
    nr = len(radii)
    rings = []
    tang = []
    for i in range(n):
        a, c = path[max(0, i - 1)], path[min(n - 1, i + 1)]
        tang.append((c - a).normalized())
    ref = Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))
    nrm = tang[0].cross(ref).normalized()
    for i in range(n):
        T = tang[i]
        nrm = (nrm - T * nrm.dot(T))
        if nrm.length < 1e-6:
            nrm = T.cross(Vector((0, 1, 0)))
        nrm = nrm.normalized()
        bn = T.cross(nrm)
        f = par[i]
        j = min(int(f), nr - 2)
        r = radii[j] + (radii[j + 1] - radii[j]) * (f - j)
        t = i / max(1, n - 1)
        ring = []
        for k in range(seg):
            a = 2 * PI * k / seg + twist * t
            s = 1.0 if mod is None else mod(t, a)
            ring.append(path[i] + (nrm * math.cos(a) + bn * math.sin(a)) * r * s)
        rings.append(ring)
    return rings_surface(b, rings, _col(color), cap0 and radii[0] > 1e-6, cap1 and radii[-1] > 1e-6)


def extrude(b, poly, vec, color, cap=True):
    """A polygon (3D points, in order) pushed along `vec`: side walls plus both caps. Colours per vertex."""
    bm = b.bm
    vec = Vector(vec)
    cf = _col(color)
    n = len(poly)
    lo = [bm.verts.new(Vector(p)) for p in poly]
    hi = [bm.verts.new(Vector(p) + vec) for p in poly]
    cols = {}
    for k in range(n):
        cols[lo[k]] = cf(lo[k].co.copy(), 0.0, k / n)
        cols[hi[k]] = cf(hi[k].co.copy(), 1.0, k / n)
    faces = []

    def add(vs):
        f = bm.faces.new(vs)
        b._paint([f], cols[vs[0]])
        for loop in f.loops:
            loop[b.layer] = cols[loop.vert]
        faces.append(f)

    for k in range(n):
        add([lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]])
    if cap:
        add(lo)
        add(hi[::-1])
    return faces


def decal(b, poly2d, surf, color, rim=None, rim_grow=1.0, lift=0.004, sub=2):
    """A flat patch laid on a surface. `poly2d` = [(u, v)] in the surface parameter plane, `surf(u, v, lift)` -> 3D
    point. A fan from the centre; `rim` (a darker colour) is painted first as a slightly larger patch."""
    bm = b.bm
    cu = sum(p[0] for p in poly2d) / len(poly2d)
    cv = sum(p[1] for p in poly2d) / len(poly2d)

    def fan(poly, col, lf, lo):
        pts = []
        for i in range(len(poly)):
            a, c = poly[i], poly[(i + 1) % len(poly)]
            for s in range(sub):
                t = s / sub
                pts.append((a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t))
        n = len(pts)
        top_c = bm.verts.new(surf(cu, cv, lf))
        bot_c = bm.verts.new(surf(cu, cv, lo))
        top = [bm.verts.new(surf(u, v, lf)) for u, v in pts]
        bot = [bm.verts.new(surf(u, v, lo)) for u, v in pts]
        for k in range(n):
            k2 = (k + 1) % n
            for quad in ([top_c, top[k], top[k2]], [bot_c, bot[k2], bot[k]], [top[k], bot[k], bot[k2], top[k2]]):
                try:
                    f = bm.faces.new(quad)
                except ValueError:
                    continue
                b._paint([f], col(f.calc_center_median()) if callable(col) else col)

    if rim is not None:
        grown = [(cu + (u - cu) * rim_grow, cv + (v - cv) * rim_grow) for u, v in poly2d]
        fan(grown, rim, lift, -lift * 3)
    fan(poly2d, color, lift * 2.5, -lift * 3)


def rect_ring(cx, cy, hx, hy, z, nx=4, ny=3, rot=0.0, round_=0.0):
    """Points round a rectangle (hx, hy half sides) at height z; `nx` / `ny` points per x / y side; `round_` blends to an ellipse."""
    pts = []
    corners = [(hx, -hy), (hx, hy), (-hx, hy), (-hx, -hy)]
    counts = [ny, nx, ny, nx]
    for c in range(4):
        a, d = corners[c], corners[(c + 1) % 4]
        for s in range(counts[c]):
            t = s / counts[c]
            pts.append((a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t))
    out = []
    ca, sa = math.cos(rot), math.sin(rot)
    for x, y in pts:
        if round_ > 0:
            ang = math.atan2(y / max(hy, 1e-6), x / max(hx, 1e-6))
            ex, ey = hx * math.cos(ang), hy * math.sin(ang)
            x, y = x + (ex - x) * round_, y + (ey - y) * round_
        out.append(Vector((cx + x * ca - y * sa, cy + x * sa + y * ca, z)))
    return out


def box_rings(b, levels, color, nx=4, ny=3, cx=0.0, cy=0.0, rot=0.0, cap0=True, cap1=True, round_=0.0):
    """A tessellated closed solid: `levels` = [(z, hx, hy), ...] bottom to top (shrinking hx/hy make a mansard or a taper);
    `color` is a colour or `fn(centre, t, u)`."""
    rings = [rect_ring(cx, cy, hx, hy, z, nx, ny, rot, round_) for z, hx, hy in levels]
    return rings_surface(b, rings, _col(color), cap0, cap1)


def superlathe(b, profile, seg, power, color, centre=(0.0, 0.0), mod=None, cap0=True, cap1=True):
    """Rounded-rectangle cross sections stacked up Z. `profile` = [(half_x, half_y, z)]; `power` > 2 squares the section."""
    rings = []
    m = len(profile)
    for i, (hx, hy, z) in enumerate(profile):
        ring = []
        for k in range(seg):
            a = 2 * PI * k / seg
            c, s = math.cos(a), math.sin(a)
            x = hx * math.copysign(abs(c) ** (2.0 / power), c)
            y = hy * math.copysign(abs(s) ** (2.0 / power), s)
            zz = z
            if mod is not None:
                x, y, zz = mod(x, y, z, a, i / max(1, m - 1))
            ring.append(Vector((centre[0] + x, centre[1] + y, zz)))
        rings.append(ring)
    return rings_surface(b, rings, _col(color), cap0 and min(profile[0][0], profile[0][1]) > 1e-6, cap1 and min(profile[-1][0], profile[-1][1]) > 1e-6)


def sheet(b, outline, thick, color, sag=0.0, mid=0.55):
    """A thin closed membrane inside `outline` (3D points, in order): a skin with a top, a bottom and an edge, sagging
    toward the middle by `sag` (wing webs, banners, pennants)."""
    pts = [Vector(p) for p in outline]
    c = sum(pts, Vector()) / len(pts)
    off = Vector((0, 0, thick / 2))
    sg = Vector((0, 0, -sag))
    top = [c + sg + off] * len(pts)
    midr = [c + (p - c) * mid + sg * 0.6 + off for p in pts]
    outr = [p + off for p in pts]
    bot_o = [p - off for p in pts]
    bot_m = [c + (p - c) * mid + sg * 0.6 - off for p in pts]
    bot_c = [c + sg - off] * len(pts)
    return rings_surface(b, [top, midr, outr, bot_o, bot_m, bot_c], _col(color))


def xform(b, faces, matrix):
    """Transform every vertex of `faces` (e.g. lean a headstone)."""
    import bmesh as _bm

    verts = list({v for f in faces for v in f.verts})
    _bm.ops.transform(b.bm, matrix=matrix, verts=verts)


def interp(profile, z):
    """Linear interpolation of a radius along a (radius, z) profile sorted by z."""
    if z <= profile[0][1]:
        return profile[0][0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if z <= z1:
            return r0 + (r1 - r0) * (z - z0) / max(1e-9, z1 - z0)
    return profile[-1][0]


def finish_shared(b, name: str, budget: int, ao: float = 0.3, sharp: float = 1.05):
    """Like `Builder.finish`, but the baked shading depends only on the vertex height, so the colour of a vertex is the
    same on every face that uses it and the GLB exporter keeps vertices shared (the stock bake uses the face normal and
    splits every vertex: about half as many bytes per triangle here)."""
    import bmesh as _bm

    _bm.ops.remove_doubles(b.bm, verts=b.bm.verts, dist=1e-5)
    _bm.ops.recalc_face_normals(b.bm, faces=b.bm.faces)
    for e in b.bm.edges:  # crisp box and rod corners, smooth curves
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > sharp:
            e.smooth = False
    zs = [v.co.z for v in b.bm.verts]
    lo, span = min(zs), max(1e-6, max(zs) - min(zs))
    for f in b.bm.faces:
        for loop in f.loops:
            h = (loop.vert.co.z - lo) / span
            k = (1.0 - ao) + ao * (0.35 + 0.65 * h)
            c = loop[b.layer]
            loop[b.layer] = (c[0] * k, c[1] * k, c[2] * k, 1.0)
    return b.finish(name, budget, 0.0)

"""Shared modelling helpers of the ocean models (`build_ocean.py`): a lofted body with different upper and lower depths,
and a swept, lens-section fin. Same pipeline as `build_models.py` (bmesh, per-loop vertex colours, MIT, no asset).
"""

from __future__ import annotations

import math

from build_models import Builder, bmesh, noise
from mathutils import Vector

PI = math.pi


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def smooth(e0: float, e1: float, x: float) -> float:
    t = clamp01((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def mix4(a, b, t: float):
    t = clamp01(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1.0)


def body(b: Builder, stations, color_fn, seg: int = 16, radial_fn=None, extra_x=()):
    """Loft along +X. `stations` = (x, up, down, half_width, centre_z[, squareness]); a zero station closes an end.

    The section is a superellipse: `up` / `down` are the half heights above / below the centre z, `squareness` 1 is an
    ellipse and below 1 a squarer section. `color_fn(point, normal)` is evaluated per vertex (smooth gradients);
    `radial_fn(x, angle, station_index)` scales a vertex out of its section (grooves, ridges). Returns `surf(x)` giving
    the interpolated (up, down, half_width, centre_z) so that eyes, gills and fins can be seated on the surface."""
    stations = list(stations)
    for ex in extra_x:  # extra sections (linear blend) so thin colour bands have vertices of their own
        j = next((q for q in range(len(stations) - 1) if stations[q][0] < ex < stations[q + 1][0]), None)
        if j is not None:
            a, c = stations[j], stations[j + 1]
            t = (ex - a[0]) / (c[0] - a[0])
            stations.insert(j + 1, tuple(a[q] + (c[q] - a[q]) * t for q in range(len(a))))
    rings, norms = [], {}
    for i, st in enumerate(stations):
        x, up, down, hw, cz = st[:5]
        e = st[5] if len(st) > 5 else 1.0
        if up <= 0 and hw <= 0:
            v = b.bm.verts.new((x, 0.0, cz))
            norms[v] = Vector((1.0 if i else -1.0, 0, 0))
            rings.append([v])
            continue
        ring = []
        for k in range(seg):
            a = 2 * PI * k / seg
            c, s = math.cos(a), math.sin(a)
            m = radial_fn(x, a, i) if radial_fn else 1.0
            z = (up if c >= 0 else down) * math.copysign(abs(c) ** e, c) * m
            y = hw * math.copysign(abs(s) ** e, s) * m
            v = b.bm.verts.new((x, y, cz + z))
            norms[v] = Vector((0, s, c)).normalized()
            ring.append(v)
        rings.append(ring)
    faces = []
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(max(len(r0), len(r1))):
            quad = [r0[k % len(r0)], r0[(k + 1) % len(r0)], r1[(k + 1) % len(r1)], r1[k % len(r1)]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                faces.append(b.bm.faces.new(uniq))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    b._paint(faces, (0.5, 0.5, 0.5, 1.0))
    for f in faces:
        for loop in f.loops:
            loop[b.layer] = color_fn(loop.vert.co.copy(), norms.get(loop.vert, f.normal))

    def surf(x: float):
        xs = [s[0] for s in stations]
        j = max(0, min(len(stations) - 2, next((q for q in range(len(xs) - 1) if xs[q] <= x <= xs[q + 1]), len(xs) - 2)))
        t = clamp01((x - xs[j]) / max(1e-6, xs[j + 1] - xs[j]))
        a, c = stations[j], stations[j + 1]
        return tuple(a[q] + (c[q] - a[q]) * t for q in (1, 2, 3, 4))

    return surf


def fin(b: Builder, root, span_dir, chord_dir, chord: float, span: float, color_fn, sweep: float = 0.0, taper: float = 0.7,
        thick: float = 0.02, curve: float = 0.0, notch: float = 0.0, ns: int = 5, nc: int = 4, up=(0.0, 0.0, 1.0)):
    """A fin: a lens-section blade starting at `root`, growing `span` along `span_dir`, `chord` wide along `chord_dir`
    (leading edge to trailing edge); `up` says which way the upper face looks. `sweep` moves the leading edge backward along the chord with the span, `curve`
    bends it further near the tip (sickle fins), `taper` narrows the chord to the tip, `notch` pulls the trailing edge
    of the root forward (flukes). `color_fn(s, u, side)`: s 0 root to 1 tip, u 0 leading to 1 trailing edge, side +1 upper face, -1 lower."""
    sd = Vector(span_dir).normalized()
    cd = Vector(chord_dir)
    cd = (cd - sd * cd.dot(sd)).normalized()
    nd = sd.cross(cd).normalized()
    if nd.dot(Vector(up)) < 0:
        nd = -nd
    root = Vector(root)
    rings = []
    for i in range(ns + 1):
        s = i / ns
        ch = chord * (1 - taper * s ** 1.15)
        le = sweep * span * s + curve * span * s * s
        trail_cut = notch * chord * (1 - s) ** 2
        ring = []
        for j in range(2 * nc):
            u = j / nc if j <= nc else (2 * nc - j) / nc
            side = 1 if j < nc else -1
            th = thick * (1 - 0.55 * s) * (math.sin(PI * u) ** 0.75) * side
            ex = le + u * ch - trail_cut * smooth(0.5, 1.0, u)
            ring.append(b.bm.verts.new(root + sd * (span * s) + cd * ex + nd * th))
        rings.append(ring)
    faces = []
    for i in range(ns):
        for j in range(2 * nc):
            f = b.bm.faces.new([rings[i][j], rings[i][(j + 1) % (2 * nc)], rings[i + 1][(j + 1) % (2 * nc)], rings[i + 1][j]])
            faces.append(f)
            sm = (i + 0.5) / ns
            if j < nc:
                um, side = (j + 0.5) / nc, 1
            else:
                um, side = (2 * nc - j - 0.5) / nc, -1
            b._paint([f], color_fn(sm, um, side))
    for ring in (rings[0], rings[-1]):
        faces.append(b.bm.faces.new(ring))
        b._paint([faces[-1]], color_fn(0.0 if ring is rings[0] else 1.0, 0.5, 1))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    return faces


def est_tris(b: Builder) -> int:
    return sum(len(f.verts) - 2 for f in b.bm.faces)


def blotch(p: Vector, scale: float, seed: float) -> float:
    """Seeded noise in 0..1 for mottling."""
    return 0.5 + 0.5 * noise.noise(Vector((p.x * scale + seed, p.y * scale + seed * 0.5, p.z * scale)))


def fin_edge(root, span_dir, chord_dir, span: float, sweep: float, curve: float, s: float, u: float = 0.0, chord: float = 0.0, taper: float = 0.0):
    """Point of a `fin()` at span fraction `s` and chord fraction `u` (0 = leading edge)."""
    sd = Vector(span_dir).normalized()
    cd = Vector(chord_dir)
    cd = (cd - sd * cd.dot(sd)).normalized()
    ch = chord * (1 - taper * s ** 1.15)
    return Vector(root) + sd * (span * s) + cd * (sweep * span * s + curve * span * s * s + u * ch)


def tube(b: Builder, pts, radii, color_fn, seg: int = 6, cap_end: bool = True, flat: float = 1.0):
    """A smooth tapered tube through the points `pts` (radius `radii[i]` at point i), with parallel-transported rings.

    `color_fn(t, angle)` gives the colour of the faces between two rings (t 0..1 along the tube, angle of the face round
    the tube, 0 = the side the first ring's normal points to). `flat` < 1 squashes the section along its binormal (arms
    lying on the floor). Far lighter than a chain of cylinders and spheres: one quad per segment and side."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    tans = []
    for i in range(n):
        a = pts[max(0, i - 1)]
        c = pts[min(n - 1, i + 1)]
        tans.append((c - a).normalized())
    ref = Vector((0, 0, 1)) if abs(tans[0].z) < 0.9 else Vector((1, 0, 0))
    nrm = (ref - tans[0] * ref.dot(tans[0])).normalized()
    rings = []
    for i in range(n):
        t = tans[i]
        nrm = (nrm - t * nrm.dot(t)).normalized()
        bn = t.cross(nrm)
        r = radii[i] if not callable(radii) else radii(i / max(1, n - 1))
        rings.append([b.bm.verts.new(pts[i] + (nrm * math.cos(2 * PI * k / seg) + bn * math.sin(2 * PI * k / seg) * flat) * r) for k in range(seg)])
    faces = []
    for i in range(n - 1):
        for k in range(seg):
            f = b.bm.faces.new([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]])
            faces.append(f)
            b._paint([f], color_fn(i / max(1, n - 2), 2 * PI * (k + 0.5) / seg))
    if cap_end:
        for ring in (rings[-1], rings[0][::-1]):
            f = b.bm.faces.new(ring)
            faces.append(f)
            b._paint([f], color_fn(1.0 if ring is rings[-1] else 0.0, 0.0))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    return rings


def lathe(b: Builder, prof, color_fn, seg: int = 16, radial_fn=None):
    """Surface of revolution about the Z axis through the profile points `prof` = (radius, z); radius 0 makes a pole.
    `color_fn(point, normal)` per vertex; `radial_fn(angle, z)` scales the radius (scalloped rims, ribs)."""
    rings, norms = [], {}
    n = len(prof)
    for i, (r, z) in enumerate(prof):
        a0, a1 = prof[max(0, i - 1)], prof[min(n - 1, i + 1)]
        dr, dz = a1[0] - a0[0], a1[1] - a0[1]
        ln = math.hypot(dr, dz) or 1.0
        nr, nz = dz / ln, -dr / ln
        if r <= 0:
            v = b.bm.verts.new((0.0, 0.0, z))
            norms[v] = Vector((0, 0, 1.0 if nz >= 0 else -1.0))
            rings.append([v])
            continue
        ring = []
        for k in range(seg):
            a = 2 * PI * k / seg
            m = radial_fn(a, z) if radial_fn else 1.0
            v = b.bm.verts.new((math.cos(a) * r * m, math.sin(a) * r * m, z))
            norms[v] = Vector((math.cos(a) * nr, math.sin(a) * nr, nz)).normalized()
            ring.append(v)
        rings.append(ring)
    faces = []
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(max(len(r0), len(r1))):
            quad = [r0[k % len(r0)], r0[(k + 1) % len(r0)], r1[(k + 1) % len(r1)], r1[k % len(r1)]]
            uniq = list(dict.fromkeys(quad))
            if len(uniq) >= 3:
                faces.append(b.bm.faces.new(uniq))
    bmesh.ops.recalc_face_normals(b.bm, faces=faces)
    b._paint(faces, (0.5, 0.5, 0.5, 1.0))
    for f in faces:
        for loop in f.loops:
            loop[b.layer] = color_fn(loop.vert.co.copy(), norms.get(loop.vert, f.normal))
    return faces

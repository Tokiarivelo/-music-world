"""Build the authored 3D models of Music World headlessly with Blender (the `bpy` module).

    python -I scripts/blender/build_models.py [--out apps/web/public/models] [--only tree,car]

Every model is modelled here from primitives (bevelled boxes, tapered cylinders, noise-displaced spheres, tori), so there
is no third-party asset: the output is MIT like the repository (see `apps/web/public/models/LICENSE.md`). Pipeline per
model: build in one bmesh with a vertex color per part, displace organic parts with seeded noise, bake a cheap ambient
occlusion into the vertex colors (darker toward the ground and in crevices), triangulate, merge close vertices,
decimate to the triangle budget, check, export one-mesh GLB (positions, normals, COLOR_0, no materials, no textures).

Axes in Blender (Z up): the GLB exporter turns +Z into +Y and +Y into -Z. Conventions of `xr/shapes/model-catalog.ts`:
trees, bicycle, airplane, cloud have their length along +X with the nose / front at +X (`forward: 'x'`); the car has its
length along Blender Y with the nose toward -Y (`forward: 'z'`).
"""

from __future__ import annotations

import argparse
import math
import os
import sys

import bpy  # first: it registers the bmesh and mathutils modules
import bmesh  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402

BUDGET = {"tree": 3800, "conifer": 1200, "bush": 800, "cloud": 700, "car": 4200, "airplane": 1800, "bicycle": 1800}


def lin(hex_color: str, gain: float = 1.0) -> tuple[float, float, float, float]:
    """`#rrggbb` (sRGB) to linear RGBA."""
    h = hex_color.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c]
    return (c[0] * gain, c[1] * gain, c[2] * gain, 1.0)


class Builder:
    """One bmesh; every primitive gets a color layer value so parts keep their own look."""

    def __init__(self) -> None:
        self.bm = bmesh.new()
        self.layer = self.bm.loops.layers.color.new("Col")
        # Editable parts (spec 13-authored-models): `part()` names what is built next; `finish` then exports one mesh per part.
        self.part_layer = self.bm.faces.layers.int.new("part")
        self.parts: list[tuple[str, str | None]] = []
        self.current = 0
        # Parameters (spec 13-authored-models, phase 2): shape keys and anchors, exported with a parted model.
        self.morphs: list[tuple[str, tuple[float, float, float]]] = []
        self.anchors: list[tuple[str, tuple[float, float, float]]] = []

    def morph(self, name: str, scale: tuple[float, float, float]) -> None:
        """A shape key `name` on every part: the whole model scaled by `scale` (x length, y width, z height) about the centre of
        its base, so parts stay joined. `gros` (fat), `haut` (tall) and `large` (wide) are the names the editor expects."""
        if any(n == name for n, _ in self.morphs):
            raise ValueError(f"shape key {name!r} defined twice")
        self.morphs.append((name, scale))

    def anchor(self, name: str, position: tuple[float, float, float]) -> None:
        """A named point (`anchor:<name>` empty) other code can place or animate things at: the tip of a trunk, a door."""
        if any(n == name for n, _ in self.anchors):
            raise ValueError(f"anchor {name!r} defined twice")
        self.anchors.append((name, position))

    def part(self, name: str, role: str | None = None) -> None:
        """Everything built from now on belongs to the editable part `name` (calling it again continues that part). `role` (`primary`, `accent`,
        `secondary`, `glass`, `glow`...) gives the part the material `mw:<role>`, which follows the template palette: its
        faces are then painted white (only the shading stays), instead of with their own colour."""
        for i, (n, r) in enumerate(self.parts):
            if n == name:
                if r != role:
                    raise ValueError(f"part {name!r} was started with the role {r!r}")
                self.current = i + 1
                return
        self.parts.append((name, role))
        self.current = len(self.parts)

    def _paint(self, faces, color) -> None:
        for f in faces:
            f[self.part_layer] = self.current
            for loop in f.loops:
                loop[self.layer] = color

    def _add(self, geom_fn, matrix: Matrix, color, **kw):
        before = set(self.bm.verts)
        geom_fn(self.bm, matrix=matrix, **kw)
        verts = [v for v in self.bm.verts if v not in before]
        faces = {f for v in verts for f in v.link_faces}
        self._paint(faces, color)
        return verts

    def sphere(self, center, radii, color, seg=8, rings=6, noise_amp=0.0, seed=0.0, rot=(0, 0, 0)):
        m = Matrix.Translation(center) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Diagonal((*radii, 1.0))
        verts = self._add(bmesh.ops.create_uvsphere, m, color, u_segments=seg, v_segments=rings, radius=1.0)
        if noise_amp:
            for v in verts:
                n = noise.noise(v.co * 1.7 + Vector((seed, seed * 0.7, seed * 1.3)))
                v.co += (v.co - Vector(center)).normalized() * n * noise_amp * max(radii)
        return verts

    def cylinder(self, p0, p1, r0, r1, color, seg=8, cap=True):
        """Tapered cylinder from p0 (radius r0) to p1 (radius r1)."""
        a, b = Vector(p0), Vector(p1)
        d = b - a
        length = d.length
        rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        m = Matrix.Translation((a + b) / 2) @ rot
        verts = self._add(
            bmesh.ops.create_cone, m, color, cap_ends=cap, cap_tris=False, segments=seg, radius1=r0, radius2=r1, depth=length
        )
        return verts

    def box(self, center, size, color, bevel=0.0, rot_z=0.0):
        m = Matrix.Translation(center) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((size[0] / 2, size[1] / 2, size[2] / 2, 1.0))
        verts = self._add(bmesh.ops.create_cube, m, color, size=2.0)
        if bevel > 0:
            edges = {e for v in verts for e in v.link_edges}
            res = bmesh.ops.bevel(self.bm, geom=list(edges) + verts, offset=bevel, segments=2, affect="EDGES", profile=0.6)
            self._paint(res["faces"], color)
        return verts

    def torus(self, center, major, minor, color, axis="Y", seg=14, ring=5):
        # A torus lying in the XZ plane (wheel turning around Y), built as a lathe of a small circle.
        verts = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            for j in range(ring):
                b = 2 * math.pi * j / ring
                r = major + minor * math.cos(b)
                v = self.bm.verts.new((r * math.cos(a), minor * math.sin(b), r * math.sin(a)))
                verts.append(v)
        for i in range(seg):
            for j in range(ring):
                v00 = verts[i * ring + j]
                v10 = verts[((i + 1) % seg) * ring + j]
                v11 = verts[((i + 1) % seg) * ring + (j + 1) % ring]
                v01 = verts[i * ring + (j + 1) % ring]
                f = self.bm.faces.new((v00, v10, v11, v01))
                self._paint([f], color)
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(center) @ (Matrix.Rotation(math.pi / 2, 4, "Z") if axis == "X" else Matrix.Identity(4)), verts=verts)
        return verts

    def finish(self, name: str, budget: int, ao_strength: float = 0.45, flat_bottom: float | None = None):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # weld first: normals are then oriented as one surface
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        zs = [v.co.z for v in bm.verts]
        zmin, zmax = min(zs), max(zs)
        span = max(1e-6, zmax - zmin)
        for v in bm.verts:
            if flat_bottom is not None and v.co.z < zmin + flat_bottom:
                v.co.z = zmin + flat_bottom
        for f in bm.faces:
            role = self.parts[f[self.part_layer] - 1][1] if f[self.part_layer] > 0 else None
            for loop in f.loops:
                h = (loop.vert.co.z - zmin) / span
                up = max(0.0, f.normal.z)
                shade = (1.0 - ao_strength) + ao_strength * (0.55 * h + 0.45 * up)
                c = (1.0, 1.0, 1.0, 1.0) if role else loop[self.layer]
                loop[self.layer] = (c[0] * shade, c[1] * shade, c[2] * shade, 1.0)
        if self.parts:
            return self._finish_parts(name, budget)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for p in mesh.polygons:
            p.use_smooth = True
        tris = len(mesh.polygons)
        if tris > budget:
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new("decimate", "DECIMATE")
            mod.ratio = budget / tris
            bpy.ops.object.modifier_apply(modifier=mod.name)
        return obj


    def _finish_parts(self, name: str, budget: int):
        """One mesh per named part under an empty called `name`; `mw:<role>` parts get a material of that name."""
        bm = self.bm
        if len(bm.faces) > budget * 1.05:
            raise ValueError(f"{name}: {len(bm.faces)} triangles, budget {budget} (parted models are not decimated)")
        root = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(root)
        groups: dict[int, list] = {}
        for f in bm.faces:
            groups.setdefault(f[self.part_layer], []).append(f)
        lo = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
        hi = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
        for index, faces in sorted(groups.items()):
            pname, role = self.parts[index - 1] if index > 0 else ("body", None)
            part = bmesh.new()
            layer = part.loops.layers.color.new("Col")
            made: dict = {}
            for f in faces:
                verts = [made.setdefault(v, part.verts.new(v.co)) for v in f.verts]
                nf = part.faces.new(verts)
                for src, dst in zip(f.loops, nf.loops):
                    dst[layer] = src[self.layer]
            mesh = bpy.data.meshes.new(pname)
            part.to_mesh(mesh)
            part.free()
            for p in mesh.polygons:
                p.use_smooth = True
            if role:
                mat = bpy.data.materials.get(f"mw:{role}") or bpy.data.materials.new(f"mw:{role}")
                mesh.materials.append(mat)
            obj = bpy.data.objects.new(pname, mesh)
            obj.parent = root
            bpy.context.scene.collection.objects.link(obj)
            self._shape_keys(obj, lo, hi)
        bm.free()
        for aname, position in self.anchors:
            empty = bpy.data.objects.new(f"anchor:{aname}", None)
            empty.empty_display_size = 0.02
            empty.location = position
            empty.parent = root
            bpy.context.scene.collection.objects.link(empty)
        return root

    def _shape_keys(self, obj, lo: Vector, hi: Vector) -> None:
        """Adds the model's shape keys to a part: each moves a vertex as the whole model scaled about its base centre."""
        if not self.morphs:
            return
        centre = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
        obj.shape_key_add(name="Basis", from_mix=False)
        for name, (sx, sy, sz) in self.morphs:
            key = obj.shape_key_add(name=name, from_mix=False)
            for i, v in enumerate(obj.data.vertices):
                d = v.co - centre
                key.data[i].co = centre + Vector((d.x * sx, d.y * sy, d.z * sz))


def shade(color, k: float) -> tuple[float, float, float, float]:
    return (min(1.0, color[0] * k), min(1.0, color[1] * k), min(1.0, color[2] * k), 1.0)


def mix(a, b, t: float) -> tuple[float, float, float, float]:
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1.0)


def tint(color, seed: float, amount: float = 0.22) -> tuple[float, float, float, float]:
    """A seeded variation of a color (value and a slight hue drift toward yellow-green), like real foliage."""
    n = noise.noise(Vector((seed, seed * 1.7, seed * 0.6)))
    k = 1.0 + amount * n
    return (min(1.0, color[0] * (k + 0.08 * n)), min(1.0, color[1] * k), min(1.0, color[2] * (k - 0.1 * n)), 1.0)


def tree() -> bpy.types.Object:
    """A broadleaf street tree (London plane / linden): a flared trunk forking into limbs and twigs, and a crown of
    clusters of leaf clumps rather than a few balls, so its outline is ragged and light falls through it. The clumps sit
    at the ends of the twigs; inner and lower ones are darker (self shadow), sunlit top ones lighter and yellower."""
    b = Builder()
    bark, bark_dark = lin("#9a7b5c"), lin("#6e5640")
    leaf_dark, leaf, leaf_sun = lin("#3f8a35"), lin("#6cc45f"), lin("#b0de72")
    rng = __import__("random").Random(7)  # seeded: the same tree every build
    # Trunk: root flare, a gently leaning bole, then a fork.
    b.cylinder((0, 0, -0.02), (0, 0, 0.1), 0.13, 0.08, bark_dark, seg=10)
    b.cylinder((0, 0, 0.08), (0.02, 0.01, 0.5), 0.08, 0.06, bark, seg=10)
    tips = []
    for k in range(7):
        a = k / 7 * 2 * math.pi + rng.uniform(-0.3, 0.3)
        z0 = 0.42 + 0.04 * (k % 3)
        out = rng.uniform(0.2, 0.34)
        mid = (0.02 + math.cos(a) * out * 0.55, 0.01 + math.sin(a) * out * 0.55, z0 + rng.uniform(0.25, 0.4))
        b.cylinder((0.02, 0.01, z0), mid, 0.045, 0.028, bark, seg=7)
        for j in range(2):
            a2 = a + (j - 0.5) * rng.uniform(0.6, 1.0)
            reach = rng.uniform(0.14, 0.24)
            tip = (mid[0] + math.cos(a2) * reach, mid[1] + math.sin(a2) * reach, mid[2] + rng.uniform(0.1, 0.3))
            b.cylinder(mid, tip, 0.026, 0.012, bark, seg=5)
            tips.append(tip)
    tips.append((0.02, 0.0, 1.35))
    # Crown: a cluster of 3 to 4 lumpy clumps at every twig end, plus fill clumps inside so no hole shows the sky.
    clumps = []
    for i, t in enumerate(tips):
        for j in range(2 + (i % 2)):
            c = (t[0] + rng.uniform(-0.1, 0.1), t[1] + rng.uniform(-0.1, 0.1), t[2] + rng.uniform(-0.05, 0.12))
            clumps.append((c, rng.uniform(0.09, 0.14)))
    for i in range(6):
        a = i / 6 * 2 * math.pi
        clumps.append(((math.cos(a) * 0.14, math.sin(a) * 0.14, 1.05 + 0.08 * (i % 2)), 0.17))
    zs = [c[2] for c, _ in clumps]
    zlo, zhi = min(zs), max(zs)
    for i, (c, r) in enumerate(clumps):
        up = (c[2] - zlo) / max(1e-6, zhi - zlo)
        outer = min(1.0, math.hypot(c[0], c[1]) / 0.45)
        light = max(0.0, min(1.0, 0.55 * up + 0.45 * outer))
        col = mix(leaf_dark, leaf, min(1.0, light * 1.6)) if light < 0.62 else mix(leaf, leaf_sun, (light - 0.62) / 0.38)
        col = tint(col, i * 2.9, 0.18)
        verts = b.sphere(c, (r, r * 0.92, r * 0.8), col, seg=8, rings=5)
        # Lumps at the scale of the clump (noise frequency grows as the clump shrinks), so every clump is a ragged
        # bunch of leaves, not a ball.
        cv = Vector(c)
        for v in verts:
            d = v.co - cv
            n = noise.noise(d * (2.4 / r) + Vector((i * 1.7, i * 0.9, i * 2.3)))
            v.co += d.normalized() * n * r * 0.5
    return b.finish("tree", BUDGET["tree"], 0.3)


def conifer() -> bpy.types.Object:
    b = Builder()
    bark, leaf = lin("#7a5636"), lin("#4fae68")
    b.cylinder((0, 0, 0), (0, 0, 0.35), 0.075, 0.05, bark, seg=7)
    tiers = 8
    for i in range(tiers):
        z = 0.2 + i * 0.2
        r = 0.5 - i * 0.055
        col = tint(shade(leaf, 0.78 + 0.05 * i), i * 2.9, 0.15)
        verts = b.cylinder((0, 0, z), (0.004 * i, 0.003 * i, z + 0.34), r, 0.015, col, seg=14, cap=True)
        for v in verts:  # ragged, drooping rim: the lower ring is pushed in and out and pulled down
            rim = v.co.z < z + 0.1
            if rim:
                n = noise.noise(Vector((v.co.x * 5 + i, v.co.y * 5, i * 1.3)))
                v.co.x *= 1.0 + 0.18 * n
                v.co.y *= 1.0 + 0.18 * n
                v.co.z -= 0.045 * (1 + n)
    return b.finish("conifer", BUDGET["conifer"], 0.3)


def bush() -> bpy.types.Object:
    b = Builder()
    leaf = lin("#74c866")
    clumps = [((0, 0, 0.22), (0.4, 0.34, 0.24)), ((0.28, 0.08, 0.17), (0.26, 0.24, 0.18)), ((-0.27, -0.06, 0.17), (0.28, 0.25, 0.18)), ((0.02, 0.2, 0.3), (0.2, 0.2, 0.16)), ((-0.04, -0.2, 0.28), (0.22, 0.2, 0.15)), ((0.15, -0.15, 0.14), (0.2, 0.18, 0.13)), ((-0.18, 0.14, 0.15), (0.2, 0.19, 0.13)), ((0.0, 0.0, 0.38), (0.22, 0.2, 0.15)), ((0.4, -0.02, 0.1), (0.15, 0.14, 0.1))]
    for i, (c, r) in enumerate(clumps):
        b.sphere(c, r, tint(shade(leaf, 0.82 + 0.06 * (i % 4)), i * 4.1), seg=9, rings=6, noise_amp=0.26, seed=i * 2.3)
    return b.finish("bush", BUDGET["bush"], 0.32, flat_bottom=0.02)


def cloud() -> bpy.types.Object:
    b = Builder()
    white = lin("#f4f7ff")
    puffs = [((0.3, 0.12, 0.6), (0.3, 0.26, 0.24)), ((-0.35, -0.12, 0.55), (0.28, 0.24, 0.22)), ((0, 0, 0.3), (0.5, 0.4, 0.3)), ((0.45, 0.05, 0.22), (0.38, 0.32, 0.22)), ((-0.46, -0.04, 0.2), (0.4, 0.33, 0.22)), ((0.14, 0.12, 0.5), (0.34, 0.3, 0.26)), ((-0.18, -0.1, 0.46), (0.3, 0.26, 0.22)), ((0.75, 0.0, 0.14), (0.24, 0.2, 0.14)), ((-0.8, 0.02, 0.13), (0.24, 0.2, 0.13))]
    for i, (c, r) in enumerate(puffs):
        b.sphere(c, r, white, seg=11, rings=7, noise_amp=0.16, seed=i * 4.7)
    return b.finish("cloud", BUDGET["cloud"], 0.35, flat_bottom=0.05)


# ---------------------------------------------------------------------------------------------------------------
# Cars. Modelled in metres (nose toward -Y, ground at z = 0) from reference photographs of real cars, then scaled to
# the plate units. The body is two lofted shells (lower body, glasshouse) smoothed with a subdivision step, the wheel
# arches are cut with a boolean, the parts (wheels, lamps, grille, mirrors) are added on top.
# ---------------------------------------------------------------------------------------------------------------
CAR_SCALE = 0.45


def body_ring(st):
    """One cross-section of the single-shell body: hull, beltline shoulder, tapered glasshouse (tumblehome), roof."""
    hw, z0, zb, zt, gw, rw = st["hw"], st["z0"], st["zb"], max(st["zt"], st["zb"] + 0.02), st["gw"], st["rw"]
    gh = zt - zb
    right = [
        (0.0, z0), (hw * 0.7, z0), (hw * 0.95, z0 + 0.04), (hw, z0 + 0.13), (hw, zb - 0.1), (hw * 0.975, zb),
        (gw + 0.05, zb + 0.015), (gw, zb + 0.03 + 0.02 * gh), (rw + 0.45 * (gw - rw), zb + 0.55 * gh), (rw, zt - 0.05 * gh - 0.01),
        (rw * 0.7, zt - 0.005), (0.0, zt),
    ]
    left = [(-x, z) for x, z in reversed(right[1:-1])]
    return [(x, st["y"], z) for x, z in right + left]


def body_object(name, stations):
    """Closed single shell through the sections (nose first)."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in body_ring(st)] for st in stations]
    n = len(rings[0])
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    for ring, flip in ((rings[0], True), (rings[-1], False)):
        cap = bm.verts.new((0, ring[0].co.y, sum(v.co.z for v in ring) / n))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((ring[j], ring[i], cap) if flip else (ring[i], ring[j], cap))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def densify(stations, per=3):
    """Catmull-Rom interpolation of the numeric keys between stations: a smooth loft without a subdivision step."""
    keys = ("y", "hw", "z0", "zb", "zt", "gw", "rw")
    out = []
    for i in range(len(stations) - 1):
        p0 = stations[max(0, i - 1)]
        p1, p2 = stations[i], stations[i + 1]
        p3 = stations[min(len(stations) - 1, i + 2)]
        for k in range(per):
            t = k / per
            st = {}
            for key in keys:
                a0, a1, a2, a3 = p0[key], p1[key], p2[key], p3[key]
                st[key] = 0.5 * ((2 * a1) + (-a0 + a2) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t * t + (-a0 + 3 * a1 - 3 * a2 + a3) * t ** 3)
            out.append(st)
    out.append(dict(stations[-1]))
    return out


def car_shell(name, stations, classify, paint, glass_col, dark):
    """The body as faces (coords, color); the glasshouse faces are chosen by `classify`."""
    body = body_object(name, densify(stations))
    mesh = body.data
    out = []
    for poly in mesh.polygons:
        coords = [tuple(mesh.vertices[v].co) for v in poly.vertices]
        out.append((coords, classify(Vector(poly.center), Vector(poly.normal), paint, glass_col, dark)))
    bpy.data.objects.remove(body)
    return out


def wheel_well(b, x, y, z, radius, hw, dark):
    side = 1 if x > 0 else -1
    b.cylinder((side * (hw - 0.1), y, z), (side * (hw + 0.004), y, z), radius, radius, dark, seg=20)


def add_faces(b, faces):
    for coords, color in faces:
        try:
            f = b.bm.faces.new([b.bm.verts.new(c) for c in coords])
            b._paint([f], color)
        except ValueError:
            pass


def wheel(b, x, y, radius, width, tire, rim, dark, spokes=5, hub=0.05, fuchs=False):
    side = 1 if x > 0 else -1
    z = radius
    b.torus((x, y, z), radius - width * 0.5, width * 0.5, tire, axis="X", seg=16, ring=5)
    b.cylinder((x - side * 0.01, y, z), (x + side * 0.02, y, z), radius * 0.74, radius * 0.74, dark, seg=14)  # dish
    for k in range(spokes):
        a = k * 2 * math.pi / spokes
        r1 = radius * (0.2 if fuchs else 0.12)
        b.cylinder((x + side * 0.03, y + r1 * math.cos(a), z + r1 * math.sin(a)), (x + side * 0.03, y + radius * 0.68 * math.cos(a), z + radius * 0.68 * math.sin(a)), radius * 0.075, radius * (0.06 if fuchs else 0.1), rim, seg=5)
    b.cylinder((x + side * 0.03, y, z), (x + side * 0.05, y, z), hub, hub, rim, seg=10)


def scale_car(b, k=CAR_SCALE):
    bmesh.ops.scale(b.bm, vec=(k, k, k), verts=b.bm.verts)


def hatchback() -> bpy.types.Object:
    """Compact five-door hatchback (Toyota Matrix / Hyundai Matrix type): short raked bonnet, tall glasshouse, high tail."""
    b = Builder()
    paint, glass, dark, tire, rim = lin("#d8dde6"), lin("#18202c"), lin("#15171c"), lin("#101114"), lin("#c4cad6")
    S = lambda y, hw, z0, zb, zt, gw, rw: dict(y=y, hw=hw, z0=z0, zb=zb, zt=zt, gw=gw, rw=rw)
    stations = [
        S(-2.15, 0.6, 0.44, 0.72, 0.73, 0.3, 0.25), S(-2.0, 0.8, 0.34, 0.8, 0.81, 0.5, 0.4), S(-1.45, 0.88, 0.3, 0.92, 0.93, 0.7, 0.6),
        S(-0.62, 0.9, 0.3, 0.98, 1.0, 0.72, 0.66), S(-0.28, 0.9, 0.3, 1.0, 1.3, 0.76, 0.68), S(0.3, 0.9, 0.3, 1.02, 1.52, 0.76, 0.66),
        S(1.25, 0.9, 0.3, 1.03, 1.56, 0.76, 0.66), S(1.85, 0.88, 0.32, 1.06, 1.48, 0.72, 0.6), S(2.1, 0.8, 0.36, 1.03, 1.22, 0.66, 0.52),
        S(2.22, 0.6, 0.44, 0.95, 1.0, 0.45, 0.35),
    ]
    wheels = [(0.8, -1.3, 0.33), (-0.8, -1.3, 0.33), (0.8, 1.3, 0.33), (-0.8, 1.3, 0.33)]

    def classify(c, n, paint_, glass_, dark_):
        if c.z < 0.42 and abs(c.x) > 0.5:
            return dark_  # black sill cladding
        if c.z > 1.045 and n.z < 0.74 and -0.66 < c.y < 2.16:
            return paint_ if abs(c.y - 0.72) < 0.05 else glass_  # B pillar
        return paint_

    add_faces(b, car_shell("hatch", stations, classify, paint, glass, dark))
    for x, y, z in wheels:
        wheel_well(b, x, y, z, 0.42, 0.9, dark)
    for sx in (-1, 1):
        wheel(b, sx * 0.82, -1.3, 0.33, 0.21, tire, rim, dark, spokes=5)
        wheel(b, sx * 0.82, 1.3, 0.33, 0.21, tire, rim, dark, spokes=5)
        b.sphere((sx * 0.62, -1.97, 0.82), (0.2, 0.06, 0.085), lin("#f3f1e4", 1.2), seg=10, rings=6)  # swept headlamps
        b.sphere((sx * 0.62, -2.08, 0.5), (0.1, 0.03, 0.05), dark, seg=8, rings=5)  # fog lamps
        b.box((sx * 0.76, 2.12, 0.98), (0.14, 0.06, 0.17), lin("#c8261e", 1.1), bevel=0.02)  # tail lamps
        b.box((sx * 0.98, -0.3, 1.03), (0.16, 0.12, 0.1), paint, bevel=0.03)  # mirrors
    for sx in (-1, 1):
        for y in (-0.32, 0.72, 1.62):  # door and tailgate shut lines
            b.box((sx * 0.905, y, 0.7), (0.012, 0.014, 0.5), dark)
        b.box((sx * 0.905, -0.32, 0.5), (0.012, 0.014, 0.014), dark)
        for y in (0.05, 0.9):
            b.box((sx * 0.915, y, 0.88), (0.02, 0.15, 0.028), lin("#c4cad6"), bevel=0.008)  # door handles
    b.box((0, -2.16, 0.78), (0.6, 0.04, 0.07), dark, bevel=0.015)  # upper grille
    b.box((0, -2.14, 0.5), (0.95, 0.05, 0.15), dark, bevel=0.03)  # lower grille
    b.sphere((0, -2.2, 0.78), (0.07, 0.015, 0.045), rim, seg=8, rings=4)  # badge
    b.box((0, 1.98, 1.53), (0.9, 0.2, 0.04), paint, bevel=0.015)  # roof spoiler
    b.box((0, 2.2, 0.4), (1.3, 0.1, 0.14), dark, bevel=0.03)  # rear valance
    scale_car(b)
    return b.finish("car", BUDGET["car"], 0.35)


def coupe() -> bpy.types.Object:
    """Classic rear-engined sports coupe (Porsche 911 type): low nose, round lamps on raised wings, fastback, ducktail."""
    b = Builder()
    paint, glass, dark, tire, rim, chrome = lin("#cfd4de"), lin("#18202c"), lin("#15171c"), lin("#101114"), lin("#c4cad6"), lin("#e6eaf2")
    S = lambda y, hw, z0, zb, zt, gw, rw: dict(y=y, hw=hw, z0=z0, zb=zb, zt=zt, gw=gw, rw=rw)
    stations = [
        S(-2.07, 0.52, 0.3, 0.6, 0.61, 0.25, 0.2), S(-1.85, 0.7, 0.22, 0.72, 0.73, 0.4, 0.3), S(-1.45, 0.78, 0.2, 0.9, 0.91, 0.5, 0.4),
        S(-0.9, 0.74, 0.2, 0.8, 0.81, 0.55, 0.45), S(-0.55, 0.74, 0.2, 0.82, 0.86, 0.62, 0.52), S(-0.2, 0.76, 0.2, 0.84, 1.17, 0.66, 0.56),
        S(0.5, 0.82, 0.2, 0.9, 1.3, 0.66, 0.56), S(1.0, 0.86, 0.2, 0.96, 1.27, 0.66, 0.54), S(1.55, 0.9, 0.2, 1.0, 1.08, 0.62, 0.5),
        S(1.95, 0.82, 0.22, 0.94, 0.98, 0.5, 0.4), S(2.1, 0.66, 0.3, 0.88, 0.9, 0.4, 0.3),
    ]
    wheels = [(0.78, -1.2, 0.32), (-0.78, -1.2, 0.32), (0.82, 1.08, 0.33), (-0.82, 1.08, 0.33)]

    def classify(c, n, paint_, glass_, dark_):
        if c.z < 0.3 and abs(c.x) > 0.55:
            return dark_
        if c.z > 0.9 and n.z < 0.72 and -0.58 < c.y < 1.6:
            return paint_ if abs(c.y - 0.12) < 0.04 else glass_
        return paint_

    add_faces(b, car_shell("coupe", stations, classify, paint, glass, dark))
    for x, y, z in wheels:
        wheel_well(b, x, y, z, 0.4, 0.8 if y < 0 else 0.88, dark)
    for sx in (-1, 1):
        wheel(b, sx * 0.8, -1.2, 0.32, 0.19, tire, chrome, dark, spokes=5, fuchs=True)
        wheel(b, sx * 0.84, 1.08, 0.33, 0.24, tire, chrome, dark, spokes=5, fuchs=True)
        b.sphere((sx * 0.6, -1.78, 0.8), (0.11, 0.1, 0.11), chrome, seg=12, rings=7)  # round lamps on the wings
        b.sphere((sx * 0.6, -1.84, 0.8), (0.085, 0.07, 0.085), lin("#f3f1e4", 1.3), seg=10, rings=6)
        b.sphere((sx * 0.62, -2.0, 0.42), (0.07, 0.04, 0.04), lin("#ff9d1a", 1.2), seg=8, rings=5)  # indicators
        b.sphere((sx * 0.8, -0.12, 0.98), (0.07, 0.07, 0.05), chrome, seg=8, rings=5)  # mirrors
        b.box((sx * 0.66, 2.02, 0.76), (0.12, 0.05, 0.08), lin("#c8261e", 1.1), bevel=0.015)  # tail lamps
    for sx in (-1, 1):
        b.box((sx * 0.86, 0.35, 0.62), (0.012, 0.014, 0.4), dark)  # door shut line
        b.box((sx * 0.865, 0.1, 0.78), (0.02, 0.14, 0.025), chrome, bevel=0.008)  # door handle
    b.box((0, -2.1, 0.34), (1.35, 0.1, 0.1), chrome, bevel=0.03)  # chrome bumpers with a rubber strip
    b.box((0, -2.13, 0.34), (1.0, 0.04, 0.05), dark, bevel=0.01)
    b.box((0, 2.12, 0.36), (1.4, 0.1, 0.1), chrome, bevel=0.03)
    b.box((0, 2.08, 1.0), (1.2, 0.3, 0.05), paint, bevel=0.02)  # ducktail
    scale_car(b)
    return b.finish("car_coupe", BUDGET["car"], 0.35)


def retro() -> bpy.types.Object:
    """Small retro city car (2CV type): tall rounded cabin, long wings in a second color, round lamps, narrow wheels."""
    b = Builder()
    paint, wing, glass, dark, tire, rim = lin("#d8dde6"), lin("#f0a8c0"), lin("#18202c"), lin("#15171c"), lin("#101114"), lin("#f2f2ee")
    S = lambda y, hw, z0, zb, zt, gw, rw: dict(y=y, hw=hw, z0=z0, zb=zb, zt=zt, gw=gw, rw=rw)
    stations = [
        S(-1.9, 0.56, 0.34, 0.7, 0.71, 0.3, 0.25), S(-1.7, 0.7, 0.3, 0.84, 0.85, 0.5, 0.4), S(-0.95, 0.74, 0.3, 0.95, 1.05, 0.6, 0.5),
        S(-0.72, 0.74, 0.3, 0.95, 1.45, 0.68, 0.56), S(0.0, 0.76, 0.3, 0.98, 1.62, 0.7, 0.58), S(1.3, 0.76, 0.3, 1.0, 1.6, 0.7, 0.58),
        S(1.8, 0.7, 0.3, 0.96, 1.36, 0.62, 0.5), S(1.92, 0.55, 0.36, 0.9, 1.1, 0.5, 0.4),
    ]
    wheels = [(0.74, -1.12, 0.3), (-0.74, -1.12, 0.3), (0.74, 1.12, 0.3), (-0.74, 1.12, 0.3)]

    def classify(c, n, paint_, glass_, dark_):
        if c.z > 1.03 and n.z < 0.75 and -0.96 < c.y < 1.9:
            pillar = abs(c.y - 0.1) < 0.045 or abs(c.y - 0.78) < 0.045 or c.y > 1.78
            return paint_ if pillar else glass_
        return paint_

    add_faces(b, car_shell("retro", stations, classify, paint, glass, dark))
    for sx in (-1, 1):
        for y in (-1.12, 1.12):
            wheel(b, sx * 0.76, y, 0.3, 0.16, tire, rim, rim, spokes=0, hub=0.12)
            b.sphere((sx * 0.76, y, 0.52), (0.13, 0.5, 0.28), wing, seg=12, rings=7)  # wing over each wheel
        b.sphere((sx * 0.62, -1.78, 0.88), (0.11, 0.08, 0.11), lin("#fff3b0", 1.3), seg=10, rings=6)
        b.sphere((sx * 0.6, 1.9, 0.9), (0.06, 0.04, 0.06), lin("#c8261e", 1.1), seg=8, rings=5)
        b.sphere((sx * 0.84, -0.7, 1.2), (0.06, 0.05, 0.04), rim, seg=8, rings=5)
    b.box((0, -1.96, 0.4), (0.9, 0.06, 0.09), rim, bevel=0.02)
    b.box((0, 1.96, 0.42), (0.9, 0.06, 0.09), rim, bevel=0.02)
    scale_car(b)
    return b.finish("car_retro", BUDGET["car"], 0.35)


def car() -> bpy.types.Object:
    return hatchback()


def rotate_axis(obj, _name):
    return obj


def hull(b: Builder, pts, color) -> None:
    """Convex hull of points painted in one colour (a wing, a fin, a wedge)."""
    verts = [b.bm.verts.new(p) for p in pts]
    res = bmesh.ops.convex_hull(b.bm, input=verts)
    b._paint([g for g in res["geom"] if isinstance(g, bmesh.types.BMFace)], color)


def quad(b: Builder, pts, color) -> None:
    """A single flat quad (2 triangles): a window, a door outline, a decal."""
    b._paint([b.bm.faces.new([b.bm.verts.new(p) for p in pts])], color)


def airplane() -> bpy.types.Object:
    """A single-aisle airliner (Airbus A320 family, photo: Aegean A320 at Milan, Boeing 737 for the engines), 1 unit = 14.4 m.

    Real numbers: length 37.6 m (2.6), span 35.8 m (2.5), fuselage diameter 4.0 m (0.29), fin tip 7.8 m above the axis (0.54).
    Parts: round-nosed fuselage rising into an upswept tail cone, low wing swept 25 degrees with a dihedral, flap and
    aileron panels, a sharklet at each tip, two under-wing turbofans on pylons (dark intake, core cone), belly fairing,
    swept fin and tailplane, cockpit windscreen wedge, a row of cabin windows and four doors. Livery: white with grey
    belly, a navy tail sweeping forward along the underside, navy engines. Nose toward +X, wings along Y, up is +Z, axis at z = 0."""
    from build_ocean import ell, lin as raw, loft

    b = Builder()
    white, grey, navy, glass = raw("#f1f3f6"), raw("#c3c9d1"), raw("#1f3d73"), raw("#1b2431")
    wing, flap, nose = raw("#d5dae1"), raw("#b4bcc7"), raw("#b9bfc8")

    def livery(p, n):
        navy_edge = -0.80 + 0.35 * max(-0.3, min(1.0, -p.z / 0.14))
        if p.x < navy_edge:
            return navy
        if p.x > 1.2:
            return nose
        return grey if n.z < -0.6 else white

    st = [(-1.31, 0, 0, 0, 0.10), (-1.28, .022, .018, 0, .095), (-1.15, .06, .05, 0, .075), (-0.95, .10, .095, 0, .04), (-0.65, .135, .135, 0, .01),
          (-0.45, .145, .145, 0, 0), (0.55, .145, .145, 0, 0), (0.80, .14, .14, 0, -.003), (1.0, .125, .125, 0, -.012), (1.15, .098, .098, 0, -.02),
          (1.25, .06, .06, 0, -.025), (1.295, .025, .025, 0, -.027), (1.31, 0, 0, 0, -.027)]
    loft(b, st, livery, seg=14)
    hull(b, [(1.065, -.10, .06), (1.065, .10, .06), (1.065, -.052, .105), (1.065, .052, .105), (1.145, -.075, .07), (1.145, .075, .07), (1.145, -.04, .095), (1.145, .04, .095)], glass)
    for s in (-1, 1):
        quad(b, [(1.0, s * 0.1235, 0.03), (1.06, s * 0.1195, 0.03), (1.06, s * 0.1195, 0.062), (1.0, s * 0.1235, 0.062)][::s], glass)  # side cockpit window
    # wing: root chord 0.44 at y = 0.06, tip chord 0.10 at y = 1.24, swept and rising
    def wp(t, c, top=True):
        le, te = 0.30 + (-0.27 - 0.30) * t, -0.14 + (-0.37 + 0.14) * t
        zt, zb = -0.045 + 0.09 * t, -0.105 + 0.14 * t
        return (le + (te - le) * c, 0.06 + 1.18 * t, zt if top else zb)

    for s in (-1, 1):
        pts = []
        for t in (0.0, 1.0):
            for c in (0.0, 1.0):
                for top in (True, False):
                    x, y, z = wp(t, c, top)
                    pts.append((x, s * y, z))
        hull(b, pts, wing)
        for t0, t1, c0, col in ((0.12, 0.62, 0.74, flap), (0.70, 0.96, 0.78, flap)):  # flaps, ailerons
            a, d = wp(t0, c0), wp(t1, c0)
            e, f = wp(t0, 0.97), wp(t1, 0.97)
            hull(b, [(p[0], s * p[1], p[2] + dz) for p in (a, d, e, f) for dz in (0.0, 0.004)], col)
        for t in (0.25, 0.5, 0.75):  # flap-track fairings under the trailing edge
            x, y, z = wp(t, 0.9, False)
            ell(b, (x, s * y, z - 0.008), (0.07, 0.011, 0.011), grey, seg=6, rings=4)
        x, y, z = wp(1.0, 0.0)  # sharklet
        hull(b, [(x, s * (y - 0.01), z - 0.005), (x - 0.10, s * (y - 0.01), z), (x, s * (y + 0.012), z - 0.005), (x - 0.10, s * (y + 0.012), z), (x - 0.17, s * (y + 0.035), z + 0.17), (x - 0.24, s * (y + 0.035), z + 0.17), (x - 0.17, s * (y + 0.02), z + 0.17), (x - 0.24, s * (y + 0.02), z + 0.17)], white)
        # turbofan on a pylon
        ey, ez = s * 0.42, -0.155
        loft(b, [(0.50, .062, .062, ey, ez), (0.46, .071, .071, ey, ez), (0.40, .075, .075, ey, ez), (0.28, .072, .072, ey, ez), (0.20, .056, .056, ey, ez), (0.15, .036, .036, ey, ez), (0.14, 0, 0, ey, ez)], lambda p, n: navy if p.x < 0.46 else white, seg=12)
        b.cylinder((0.495, ey, ez), (0.46, ey, ez), 0.054, 0.054, glass, seg=10)  # the dark intake
        ell(b, (0.155, ey, ez), (0.05, 0.03, 0.03), glass, seg=8, rings=4)  # the exhaust cone
        b.box((0.30, s * 0.42, -0.095), (0.34, 0.022, 0.07), wing)  # pylon
    ell(b, (0.05, 0, -0.14), (0.42, 0.12, 0.05), grey, seg=10, rings=5)  # belly fairing
    # fin and tailplane
    for yy in (-0.016, 0.016):
        hull(b, [(-0.80, yy, 0.09), (-1.27, yy, 0.09), (-1.10, yy * 0.5, 0.54), (-1.245, yy * 0.5, 0.54)], navy)
    for s in (-1, 1):
        hull(b, [(-1.00, s * 0.04, 0.055), (-1.26, s * 0.04, 0.055), (-1.00, s * 0.04, 0.09), (-1.26, s * 0.04, 0.09), (-1.19, s * 0.43, 0.092), (-1.285, s * 0.43, 0.092), (-1.19, s * 0.43, 0.10), (-1.285, s * 0.43, 0.10)], wing)
        hull(b, [(-0.97, s * 0.018, 0.30), (-1.04, s * 0.018, 0.30), (-1.12, s * 0.012, 0.5), (-1.17, s * 0.012, 0.5)], raw("#7fa2d6"))  # the pale swoosh on the fin
        yw = s * 0.1435
        for i in range(26):  # cabin windows, two per pitch (flat quads on the fuselage flank)
            x = 0.92 - i * 0.0685
            quad(b, [(x - 0.025, yw, 0.029), (x + 0.025, yw, 0.029), (x + 0.025, yw, 0.055), (x - 0.025, yw, 0.055)][::s], glass)
        for x in (0.88, 0.60, -0.62, -0.90):  # doors
            quad(b, [(x - 0.028, yw, -0.06), (x + 0.028, yw, -0.06), (x + 0.028, yw, 0.055), (x - 0.028, yw, 0.055)][::s], raw("#dfe3e8"))
    ell(b, (-0.4, 0, 0.148), (0.05, 0.006, 0.014), grey, seg=6, rings=4)  # antenna blade
    return b.finish("airplane", BUDGET["airplane"], 0.3)


def bicycle() -> bpy.types.Object:
    """A Dutch city bicycle (omafiets, photo: orange Dutch roadster and a Vélib), 1 unit = 1 m, wheels on z = 0.

    Real numbers: 28 inch wheels (0.71 m), wheelbase 1.12 m, saddle 0.95 m, upright handlebar at 1.06 m swept toward the rider.
    Parts: deep green step-through frame (curved top tube, down tube, seat and chain stays), twin fork blades, black wrap-round
    mudguards, rear carrier with a tail lamp, chain guard over a chainring, cranks and pedals, brown leather saddle on a
    chrome post, swept handlebar with brown grips and a bell, headlamp, spoked wheels (rim, 16 laced spokes, hub, tyre).
    Front wheel at +X, wheels turning around Y."""
    from build_ocean import ell, chain, lin as raw
    from build_village import rbox

    b = Builder()
    frame, black, chrome, leather, tire = raw("#2e6b57"), raw("#17181b"), raw("#b9bfc7"), raw("#6b4327"), raw("#1d1e22")
    ax, az, R = 0.56, 0.36, 0.333
    for x in (-ax, ax):
        b.torus((x, 0, az), R, 0.027, tire, axis="Y", seg=20, ring=5)
        b.torus((x, 0, az), 0.309, 0.009, chrome, axis="Y", seg=18, ring=3)
        b.cylinder((x, -0.03, az), (x, 0.03, az), 0.016, 0.016, chrome, seg=8)
        for k in range(12):  # laced spokes, alternate flanges
            a = 2 * math.pi * k / 12 + (0.15 if k % 4 > 1 else 0)
            fy = 0.024 if k % 2 == 0 else -0.024
            b.cylinder((x, fy, az), (x + math.cos(a) * 0.309, fy * 0.2, az + math.sin(a) * 0.309), 0.0018, 0.0018, chrome, seg=3, cap=False)
    # mudguards: arcs of thin plates round the upper wheel
    for cx, a0, a1 in ((ax, -0.55, 1.75), (-ax, -1.75, 0.55)):
        n = 6
        for i in range(n):
            th = a0 + (a1 - a0) * (i + 0.5) / n
            r = 0.375
            rbox(b, (cx + math.sin(th) * r, 0, az + math.cos(th) * r), ((a1 - a0) / n * r * 1.12, 0.07, 0.006), black, rot=(0, th, 0))
    bb, seat_top, rear_axle, head_top, head_bot = (0.03, 0, 0.30), (-0.17, 0, 0.86), (-ax, 0, az), (0.50, 0, 0.88), (0.46, 0, 0.72)
    tube = 0.014
    b.cylinder(bb, seat_top, tube, tube, frame, seg=6)  # seat tube
    b.cylinder(head_bot, head_top, 0.018, 0.018, frame, seg=6)  # head tube
    for p0, p1 in (((0.485, 0, 0.82), (0.32, 0, 0.71)), ((0.32, 0, 0.71), (0.12, 0, 0.63)), ((0.12, 0, 0.63), (-0.11, 0, 0.60))):
        b.cylinder(p0, p1, tube, tube, frame, seg=5)  # curved top tube
    b.cylinder(head_bot, bb, 0.017, 0.016, frame, seg=6)  # down tube
    for s in (-1, 1):
        b.cylinder((-0.15, s * 0.012, 0.80), (-ax, s * 0.05, az), 0.009, 0.008, frame, seg=5)  # seat stay
        b.cylinder((bb[0], s * 0.035, bb[2]), (-ax, s * 0.05, az), 0.011, 0.008, frame, seg=5)  # chain stay
        b.cylinder((0.47, s * 0.025, 0.74), (ax, s * 0.045, az), 0.011, 0.008, frame, seg=6)  # fork blade
        b.cylinder((-ax, s * 0.05, az + 0.02), (-0.34, s * 0.05, 0.66), 0.006, 0.006, black, seg=4)  # carrier stay
    b.cylinder((0.49, 0, 0.86), (0.465, 0, 1.0), 0.011, 0.011, chrome, seg=6)  # stem
    b.cylinder((0.37, -0.31, 1.0), (0.43, -0.25, 1.05), 0.011, 0.011, chrome, seg=5)
    for p0, p1 in (((0.43, -0.25, 1.05), (0.465, -0.1, 1.065)), ((0.465, -0.1, 1.065), (0.465, 0.1, 1.065)), ((0.465, 0.1, 1.065), (0.43, 0.25, 1.05))):
        b.cylinder(p0, p1, 0.011, 0.011, chrome, seg=5)
    b.cylinder((0.37, 0.31, 1.0), (0.43, 0.25, 1.05), 0.011, 0.011, chrome, seg=5)
    for s in (-1, 1):
        b.cylinder((0.34, s * 0.32, 0.985), (0.40, s * 0.265, 1.03), 0.016, 0.016, leather, seg=7)  # grips
    ell(b, (0.465, 0.17, 1.085), (0.022, 0.022, 0.018), chrome, seg=6, rings=4)  # bell
    b.cylinder((0.50, 0, 0.935), (0.58, 0, 0.99), 0.006, 0.006, black, seg=4)
    ell(b, (0.60, 0, 0.99), (0.04, 0.03, 0.03), raw("#d9d8cf"), seg=8, rings=4)  # headlamp
    b.cylinder((-0.172, 0, 0.84), (-0.19, 0, 0.925), 0.009, 0.009, chrome, seg=6)  # seat post
    ell(b, (-0.2, 0, 0.94), (0.105, 0.075, 0.03), leather, seg=8, rings=4)  # saddle (wide rear)
    ell(b, (-0.07, 0, 0.935), (0.07, 0.025, 0.02), leather, seg=6, rings=4)  # saddle nose
    b.box((-0.27, 0.07, 0.33), (0.60, 0.007, 0.075), black)  # chain guard
    b.cylinder((bb[0], 0.052, bb[2]), (bb[0], 0.062, bb[2]), 0.075, 0.075, raw("#7e848c"), seg=16)  # chainring
    for s, a in ((1, -0.6), (-1, 2.54)):  # cranks and pedals
        end = (bb[0] + math.cos(a) * 0.17, s * 0.075, bb[2] + math.sin(a) * 0.17)
        b.cylinder((bb[0], s * 0.07, bb[2]), end, 0.009, 0.009, chrome, seg=5)
        b.box((end[0], s * 0.115, end[2]), (0.095, 0.05, 0.016), black)
    b.box((-0.50, 0, 0.64), (0.34, 0.125, 0.012), black)  # rear carrier
    ell(b, (-0.67, 0, 0.62), (0.014, 0.025, 0.016), raw("#c8362f"), seg=5, rings=3)  # tail lamp
    b.cylinder((0.0, 0.045, 0.28), (-0.04, 0.045, 0.215), 0.006, 0.006, black, seg=4)  # folded kickstand
    return b.finish("bicycle", BUDGET["bicycle"], 0.3)


# The cars are built by `build_cars.py` (car, car_sedan, car_suv, car_city); the old hatchback, coupe and retro
# functions above are kept only as helpers (`wheel`, `add_faces`).
MODELS = {"tree": tree, "conifer": conifer, "bush": bush, "cloud": cloud, "airplane": airplane, "bicycle": bicycle}


def export(obj, out_dir: str) -> tuple[int, int]:
    bpy.ops.object.select_all(action="DESELECT")
    parted = obj.type == "EMPTY"  # a model with editable parts: the empty and its meshes, with their `mw:` materials
    meshes = [c for c in obj.children_recursive if c.type == "MESH"] if parted else [obj]
    anchors = [c for c in obj.children_recursive if c.type == "EMPTY"] if parted else []
    for o in [obj, *meshes, *anchors] if parted else [obj]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.join(out_dir, f"{obj.name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="EXPORT" if parted else "NONE",
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_morph=True,
        export_morph_normal=False,  # positions only: the file stays small (a shape key costs ~12 bytes per vertex)
    )
    return sum(len(o.data.polygons) for o in meshes), os.path.getsize(path)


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
        tris, size = export(obj, args.out)
        flag = "ok" if tris <= BUDGET.get(name, BUDGET.get("car")) * 1.05 else "OVER BUDGET"
        ok &= flag == "ok"
        print(f"{name:9s} {tris:5d} triangles  {size / 1024:6.1f} KB  {flag}")
        bpy.data.objects.remove(obj)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

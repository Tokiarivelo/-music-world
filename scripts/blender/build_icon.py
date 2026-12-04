"""Render the Music World project icon headlessly with Blender (bpy 5): a turning 3D world wearing headphones, with a
music note orbiting it. Everything moves: the globe spins, the ear cups pulse on the beat, the note circles (and goes
behind the globe). The loop is seamless.

    ~/.venvs/bpy/bin/python scripts/blender/build_icon.py [--out /tmp/icon] [--frames 48] [--size 512]

Writes `frame-NN.png` (transparent background) into `--out`. `scripts/make-icon.sh` turns them into the animated GIF
and the favicons (`apps/web/src/app/icon.png`, `apple-icon.png`, `favicon.ico`, `apps/web/public/brand/`).
Colours are the app tokens (`globals.css`): primary #b04cff, accent #ff4fd8, cyan sea.
"""

from __future__ import annotations

import argparse
import math
import os

import bpy
from mathutils import Vector

PI = math.pi
GLOBE_R = 1.0
BAND_R = 1.3


def lin(hex_colour: str) -> tuple[float, float, float, float]:
    """sRGB hex to the linear RGBA Blender wants."""
    h = hex_colour.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4  # noqa: E731
    return (f(c[0]), f(c[1]), f(c[2]), 1.0)


def material(name: str, colour: str, rough: float = 0.4, metal: float = 0.0, emit: float = 0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = lin(colour)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit:
        p.inputs["Emission Color"].default_value = lin(colour)
        p.inputs["Emission Strength"].default_value = emit
    return m


def globe_material():
    """Sea and land from one noise, lit from inside a little so the globe reads at 16 px."""
    m = bpy.data.materials.new("globe")
    m.use_nodes = True
    nt = m.node_tree
    nodes, links = nt.nodes, nt.links
    p = nodes["Principled BSDF"]
    coord = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.2
    noise.inputs["Detail"].default_value = 5
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = lin("#1d2fd6")  # deep sea
    ramp.color_ramp.elements[0].position = 0.0
    e = ramp.color_ramp.elements.new(0.44)
    e.color = lin("#3fe3ff")  # shallows
    e = ramp.color_ramp.elements.new(0.50)
    e.color = lin("#ff4fd8")  # land (the accent)
    e = ramp.color_ramp.elements.new(0.66)
    e.color = lin("#ffd6f5")  # peaks
    links.new(coord.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    links.new(ramp.outputs["Color"], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.1
    p.inputs["Roughness"].default_value = 0.5
    return m


def glow_material(colour: str, strength: float):
    m = bpy.data.materials.new("glow")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = lin(colour)
    emit.inputs["Strength"].default_value = strength
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return m


def atmosphere_material():
    """A thin halo: emission weighted by a fresnel, transparent in the middle."""
    m = bpy.data.materials.new("atmosphere")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = lin("#8fd8ff")
    emit.inputs["Strength"].default_value = 2.2
    weight = nt.nodes.new("ShaderNodeLayerWeight")
    weight.inputs["Blend"].default_value = 0.35
    nt.links.new(weight.outputs["Fresnel"], mix.inputs["Fac"])  # 1 at the rim: glow only there
    nt.links.new(clear.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emit.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return m


def smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def build_band(mat):
    """Half torus over the top of the globe (in the XZ plane, the camera looks along +Y)."""
    curve = bpy.data.curves.new("band", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.085
    curve.bevel_resolution = 6
    spline = curve.splines.new("POLY")
    steps = 48
    spline.points.add(steps)
    for i in range(steps + 1):
        a = PI * i / steps
        spline.points[i].co = (BAND_R * math.cos(a), 0, BAND_R * math.sin(a), 1)
    obj = bpy.data.objects.new("band", curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def build_cup(side: int, mat_shell, mat_pad, mat_glow):
    """An ear cup on the +X / -X side: a shell, a soft pad towards the globe and a glowing ring on the outside."""
    root = bpy.data.objects.new(f"cup{side}", None)
    bpy.context.collection.objects.link(root)
    root.location = (side * BAND_R, 0, 0)
    parts = []

    def cyl(name, radius, depth, x, mat):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius, depth=depth, location=(0, 0, 0))
        o = bpy.context.object
        o.name = name
        o.rotation_euler = (0, PI / 2, 0)  # axis along X
        o.location = (side * x, 0, 0)
        o.data.materials.append(mat)
        o.parent = root  # local coordinates, identity parent inverse
        smooth(o)
        parts.append(o)
        return o

    cyl("shell", 0.46, 0.34, 0.0, mat_shell)
    cyl("pad", 0.4, 0.14, -0.2, mat_pad)
    cyl("ring", 0.3, 0.05, 0.19, mat_glow)
    return root


def build_note(mat):
    """An eighth note lying in the XZ plane: oval head, stem, one flag."""
    root = bpy.data.objects.new("note", None)
    bpy.context.collection.objects.link(root)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.5, location=(0, 0, 0))
    head = bpy.context.object
    head.scale = (1.25, 0.55, 0.9)
    head.rotation_euler = (0, -0.35, 0)
    smooth(head)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.085, depth=1.9, location=(0.58, 0, 0.95))
    stem = bpy.context.object
    # flag: two quads curling down from the top of the stem
    mesh = bpy.data.meshes.new("flag")
    pts = [(0.58, 0, 1.9), (1.25, 0, 1.45), (1.15, 0, 0.95), (0.58, 0, 1.45)]
    pts += [(1.05, 0, 0.55), (0.58, 0, 1.05)]
    mesh.from_pydata(pts, [], [(0, 1, 2, 3), (3, 2, 4, 5)])
    flag = bpy.data.objects.new("flag", mesh)
    bpy.context.collection.objects.link(flag)
    solid = flag.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.1
    for o in (head, stem, flag):
        o.data.materials.append(mat)
        o.parent = root
    root.scale = (0.62, 0.62, 0.62)
    return root


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/music-world-icon")
    ap.add_argument("--frames", type=int, default=48)
    ap.add_argument("--size", type=int, default=512)
    ap.add_argument("--samples", type=int, default=24)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = args.size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"

    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=GLOBE_R, location=(0, 0, 0))
    globe = smooth(bpy.context.object)
    globe.data.materials.append(globe_material())
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=GLOBE_R * 1.07, location=(0, 0, 0))
    halo = smooth(bpy.context.object)
    halo.data.materials.append(atmosphere_material())

    shell = material("shell", "#b04cff", rough=0.28, metal=0.35, emit=0.15)
    pad = material("pad", "#2a1052", rough=0.7)
    glow = glow_material("#ff4fd8", 4.0)
    build_band(shell)
    cups = [build_cup(s, shell, pad, glow) for s in (-1, 1)]
    note = build_note(glow_material("#fff0fb", 3.0))

    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 1.8
    sun_obj = bpy.data.objects.new("sun", sun)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(70), 0, math.radians(-30))

    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = 4.3
    cam_obj = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (0, -8, 0.12)
    cam_obj.rotation_euler = (PI / 2, 0, 0)
    scene.camera = cam_obj

    n = args.frames
    for f in range(n):
        phase = f / n
        globe.rotation_euler = (0, 0, 2 * PI * phase)
        # two beats per loop: the cups swell and the rings flash
        beat = max(0.0, math.cos(4 * PI * phase)) ** 3
        for cup in cups:
            cup.scale = (1 + 0.1 * beat, 1 + 0.12 * beat, 1 + 0.12 * beat)
        glow.node_tree.nodes["Emission"].inputs["Strength"].default_value = 3.0 + 6.0 * beat
        # the note circles the world on a tilted ring (behind it for half the turn) and sways
        theta = 2 * PI * phase - PI / 4
        note.location = Vector((1.72 * math.cos(theta), 1.9 * math.sin(theta), 0.9 * math.sin(theta) + 0.05))
        note.rotation_euler = (0, 0.25 * math.sin(4 * PI * phase), 0.18 * math.sin(2 * PI * phase))
        scene.render.filepath = os.path.join(args.out, f"frame-{f:02d}.png")
        bpy.ops.render.render(write_still=True)
        print("frame", f)


main()

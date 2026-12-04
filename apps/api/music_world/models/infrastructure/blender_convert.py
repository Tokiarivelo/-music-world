"""Runs INSIDE headless Blender (`blender -b --factory-startup --python blender_convert.py -- <in> <out>`).

Never imported by the API.

Reads the file by its extension (a .blend is opened without its UI and, with `--disable-autoexec` on the command line,
without running its embedded scripts; a .py is the user's script building the scene, run only inside the bwrap jail
and only when the API allows it), bakes modifiers and writes a GLB without cameras, lights or animations.
The result is only a candidate: the API validates and rebuilds it like any uploaded GLB.
"""

import sys

import bpy  # type: ignore[import-not-found]  # provided by Blender


def main() -> None:
    src, dst = sys.argv[sys.argv.index("--") + 1 :][:2]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ext = src.rsplit(".", 1)[-1].lower()
    if ext == "fbx":
        bpy.ops.import_scene.fbx(filepath=src)
    elif ext == "obj":
        try:
            bpy.ops.wm.obj_import(filepath=src)  # Blender 3.2 and later
        except AttributeError:
            bpy.ops.import_scene.obj(filepath=src)
    elif ext in ("usd", "usda", "usdc"):
        bpy.ops.wm.usd_import(filepath=src)
    elif ext == "blend":
        bpy.ops.wm.open_mainfile(filepath=src, load_ui=False)
    elif ext == "py":
        with open(src, encoding="utf-8") as handle:
            source = handle.read()
        exec(compile(source, "user_script.py", "exec"), {"__name__": "__main__", "bpy": bpy})  # noqa: S102 - jailed
    else:
        raise SystemExit(f"unsupported extension: {ext}")
    for obj in list(bpy.data.objects):
        if obj.type not in {"MESH", "EMPTY"}:
            bpy.data.objects.remove(obj, do_unlink=True)
    options = {
        "filepath": dst,
        "export_format": "GLB",
        "export_apply": True,
        "export_cameras": False,
        "export_lights": False,
        "export_animations": False,
        "export_yup": True,
    }
    try:
        bpy.ops.export_scene.gltf(export_image_format="NONE", **options)  # Blender 3.6 and later
    except TypeError:
        bpy.ops.export_scene.gltf(**options)  # older Blender: images are dropped by the API validator anyway


main()

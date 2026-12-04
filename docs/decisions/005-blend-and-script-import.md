# 005. Import of .blend files and Blender Python scripts
**Date:** 2026-12-04 · **Status:** Accepted
## Context
ADR 003 imports GLB, and FBX / OBJ / USD through headless Blender under bubblewrap. Creators work in Blender: they want to
drop a `.blend` file, or a Python script that builds an object, and get a world object.
## Decision
- **`.blend`** (`ModelFormat.BLEND`): detected by the magic `BLENDER` at offset 0, or by a zstd (`28 B5 2F FD`) or gzip
  (`1F 8B`) payload with the extension `.blend`. `blender_convert.py` opens it with
  `bpy.ops.wm.open_mainfile(load_ui=False)`. The command line always carries `--disable-autoexec`, so scripts embedded in the
  file (drivers, registered handlers, text blocks) never run. Then the usual cleanup (meshes and empties only) and GLB export.
- **Script** (`ModelFormat.PY`): extension `.py`, UTF-8 text without NUL, at most 256 KB. The script is executed in an empty
  scene with `exec(compile(source, "user_script.py", "exec"), {"__name__": "__main__", "bpy": bpy})`, then the same cleanup
  and export. It is **opt-in**: `BLENDER_ALLOW_SCRIPTS` (default `false`); otherwise `ModelUnsupportedError`.
- **Sandbox** (unchanged, `blender_converter.py`): bubblewrap with `--unshare-all` (no network, no host PID, IPC or user
  namespace), read-only `/usr` and `/etc`, a tmpfs `/tmp`, one writable scratch directory, empty environment, CPU, address-space
  and file-size rlimits, a wall-clock timeout, and a kill when the API goes away. Nothing runs without `bwrap`.
- **Never trusted output**: the GLB a script or file produces goes through `read_glb`, `optimise` and `write_glb`, like an
  upload: external URIs refused, budgets enforced, the stored file rebuilt from validated arrays.
## Why scripts are opt-in
A `.blend` is data opened with autoexec off. A script is arbitrary code written by a user we may not know. Even jailed, it
can burn CPU up to the limits, read the read-only system tree, and it widens the kernel surface it can reach (syscalls,
namespaces). A deployment decides to accept that; the default is off.
## Consequences
- Residual risk: a Linux kernel or bubblewrap escape from a script would reach the API host (and its secrets). Mitigations: keep
  the host patched, run the API container without extra privileges, leave the setting off when the audience is unknown.
  `/etc` is readable inside the jail (names of users, not secrets); no key is passed to the process (environment cleared).
- Scripts need Blender plus `bwrap`; where either is missing, `.py` is refused like the other converted formats.
- A script that needs textures, addons or other files fails (no network, no host files); only geometry and base colours survive.
- Asset ids stay `a_` + 128 random bits and the GLB route is public by design (a published template references it).

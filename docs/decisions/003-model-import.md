# 003. Model import: bounded GLB upload, Python validator and optimiser
**Date:** 2026-12-01 · **Status:** Accepted
## Context
Spec 13 (requirements 7 and 8): a user imports a glTF/GLB model, the editor edits its parts and morphs, and the world
draws it. An imported file is hostile data: it is parsed, bounded and sanitised, never executed.
## Decision
- **Endpoint.** `POST /api/models` (multipart: `file`, `name`, `license`, `author`), signed in, CSRF, owner-scoped quota. The
  plan said `/templates/{id}/assets`, but a template is a draft in the editor and has no server id before it is saved; a model
  belongs to its owner and a recipe references it. `GET /api/models/{id}.glb` is public and immutable (cache one year);
  `GET /api/models` lists the caller's models; `DELETE /api/models/{id}` removes one (409 while a stored template uses it
  is not enforced in v1: a missing file falls back to the procedural shape, requirement 9).
- **Reference.** `model.file` is `a_<32 hex>` (matches the existing `^[a-z0-9_]{1,48}$`); a name that starts with `a_` is loaded
  from `/api/models/<id>.glb`, any other name from `/models/<name>.glb` as today.
- **Limits** (constants in `models/domain/limits.py`, mirrored in the web import dialog): file 2 MiB; 6000 triangles after
  optimisation (input up to 60000 is simplified to it); 64 nodes; 24 meshes; 16 materials; 16 morph targets per mesh; 8
  distinct morph names; bounding box 100 m per side; names 40 characters. Quota per user: 20 models and 20 MiB.
- **Sanitising.** Only a binary GLB (magic `glTF`, version 2, one BIN chunk). No external URI (a buffer or image with `uri` is
  refused), no `data:` URI. Extensions allow-list: `KHR_materials_emissive_strength`, `KHR_mesh_quantization`; any other
  required extension is refused (`EXT_meshopt_compression` and Draco need a decoder we do not ship). Textures and images are
  dropped; materials keep only base colour, emissive and their name (the `mw:` convention). Cameras, lights, animations and
  skins are dropped. The result is a freshly written GLB, never the uploaded bytes.
- **Optimiser.** Python and numpy (no Node toolchain on the API): weld equal vertices, remove unused data, vertex-clustering
  simplification to the triangle budget, bounds recentred (convention checker, task 3.6). A before / after report goes back
  to the editor. Meshopt compression and quantisation are not done in v1 (decoding needs wasm in the browser).
- **Licence.** `license` is one of `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `own`; `author` is required for the CC-BY and
  MIT choices. Both are stored with the asset and shown in the editor inventory.
- **Storage.** Port `ModelStore` (put, get, delete) with the same S3 / local adapter as audio (`shared/object_store.py`);
  metadata in table `model_assets` (id, owner, name, license, author, bytes, triangles, sha256, created_at).
## Why not glTF-Transform on the server
It needs Node. The API image is Python only, and adding a second runtime to the deploy for one step is worse than a bounded
numpy optimiser. The web build can use glTF-Transform later for offline checks.
## Consequences
- A hostile file can at worst be refused; the stored GLB is rebuilt from validated arrays, so no uploaded byte is served.
- Heavy models are simplified by clustering: the look can degrade; the report says by how much.
- FBX, OBJ and USD (phase 4) go through headless Blender and then the same validator. The conversion runs inside the request
  (a file is at most 2 MiB, Blender takes about 2 s; a queue would add a state machine for no gain). The format is decided from
  the first bytes and the extension (`formats.py`; ASCII FBX and USDZ archives are refused). Blender runs under bubblewrap (no
  network, read-only system, one scratch directory), with a memory, CPU and file-size limit, and is killed after
  `BLENDER_TIMEOUT_SECONDS`; without `bwrap` or `BLENDER_BIN` nothing runs and only GLB is accepted. Blender (GPL) is only
  executed as an external tool: never linked, bundled or shipped.

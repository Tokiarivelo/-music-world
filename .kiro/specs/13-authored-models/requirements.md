# Requirements — 13 authored models (editable, parametric, importable)

Goal: an authored 3D model (Blender or any external tool, delivered as glTF/GLB) is a first-class, editable object of the
template editor: it keeps its named parts, takes the template palette, exposes parameters, and can be imported by a user.
Today a GLB is merged into one mesh (`loadModelFile`) and the editor cannot touch it.

1. **Named parts.** A model keeps one part per named mesh of the GLB. The object editor lists them (outliner) and can
   select, hide, move, rotate, scale and recolour each one.
2. **Overrides are data.** Edits to a model are stored in the recipe as `overrides` keyed by part name. They are
   validated, never executed. The GLB file is never rewritten by the editor.
3. **Palette-driven colours.** Materials named `mw:<role>` (`primary`, `accent`, `secondary`, `glass`, `glow`…) follow the
   template palette; any other material keeps its own colour. Existing baked vertex-colour models keep working.
4. **Parameters.** Morph targets (shape keys) of the GLB are exposed as sliders (0–1), plus global scale, rotation and
   tint. Values are stored in the recipe and applied at build time.
5. **Anchors.** Empties named `anchor:<name>` are readable points (door, foot, antenna) for placement and animation hooks.
6. **One draw call per kind.** Whatever is edited, the runtime bakes parts, overrides and morphs into a single geometry per
   kind and variant (one `InstancedMesh`). Triangle and draw-call budgets of `tech.md` are unchanged.
7. **Import.** A user can import a glTF/GLB; FBX, OBJ and USD are converted to GLB server-side. The file is validated
   (size, triangles, materials, node count, no external URIs, no scripts), optimised, and stored as a template asset.
8. **Safety.** An imported file is data: parsed, bounded and sanitised, never executed. Licence and author are recorded.
   No GPL/AGPL dependency enters the repository (Blender stays an external tool).
9. **Fallback.** A model that cannot load keeps the procedural shape; the editor shows a clear note, never an empty stage.
10. **Reference view (done).** A recipe without parts shows its model read-only in the viewport (`setReference`).
11. **Fidelity.** The default look of existing templates does not change (`world-template` fidelity check).

## Everything editable (added)

12. **No dead end.** Every object a template can show is editable in the object editor, by one of three routes: a part recipe
    (data), a parametric generator with exposed parameters (data), or an authored model (requirements 1–9). A TypeScript
    generator that has none of these is a gap to close, listed in the editability inventory.
13. **Richer primitives.** Part recipes gain revolve (lathe), extrude along a profile, taper/loft, bevel and a bounded
    `mesh` node (explicit triangles), so spikes, crystals, clouds, bushes, bicycles, aircraft, trains and cabins are
    expressible without code.
14. **Bake to mesh.** Any built-in geometry can be baked into a `mesh` node (quantised positions, bounded triangles) and then
    edited: transform, face-group colours, vertex move with falloff, boolean with primitives. The original generator stays
    as the fallback and as "Reset".
15. **Generated structures.** Roads, rivers, bridges, ground and rails are not objects but generators. Their parameters
    (street scale, river width, `BridgeSpec`, rail gauge…) are exposed as typed controls with live preview, and their
    pieces (bridge tower, deck segment, rail tie, lamp) are recipes the generator instances along its path.
16. **Same budgets.** Editing never raises the triangle or draw-call budgets: a recipe over budget is refused with a clear
    message, as today.

## Import details (added, see `docs/decisions/003-model-import.md`)

7.1 Limits: 2 MiB file, 6000 triangles after optimisation, 64 nodes, 24 meshes, 16 materials, 16 morph targets per mesh,
100 m bounding box. Quota 20 models and 20 MiB per user.
7.2 A model carries a licence (`CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `own`) and an author (required unless CC0 or own).
8.1 Only a binary GLB with no external or `data:` URI and an allow-listed extension is accepted; textures, cameras, lights,
animations and skins are dropped; the stored file is rebuilt from validated data.

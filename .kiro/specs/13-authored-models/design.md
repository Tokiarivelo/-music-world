# Design — 13 authored models

## Data

`ShapeRecipe` gains an optional `model` block (pydantic, then `make schemas`; web types are generated):

```
model: {
  file: str                      # asset id or /models name
  forward: 'x'|'z'; flip: bool   # as ModelSpec today
  scale: float; rotation: [x,y,z]
  tint: str | null               # multiplies natural colours
  morphs: { <target name>: 0..1 }
  overrides: { <part name>: { hidden?, position?, rotation?, scale?, colorRole?, color? } }
}
```

Limits mirror Python and TS: ≤ 64 parts, ≤ 16 morphs, ≤ 32 overrides, numbers bounded. `MODELS` in `model-catalog.ts` stays
the default spec of a kind; the recipe `model` block overrides it field by field.

## Loading

`loadModelFile` keeps its merged geometry for the runtime. A new `loadModelParts(file)` returns
`{ parts: [{ name, geometry, material, morphTargets }], anchors, morphNames }`, parsed once and cached like `loadModelFile`.
Both go through one parser so they cannot drift.

## Baking

Pure `bakeModel(parts, model, palette)` returns one `BufferGeometry` with vertex colours:
overrides applied per part → morph weights applied to positions and normals → `mw:<role>` materials resolved from the
palette, other materials keep their colour → merged. The runtime and the editor both call it (single build path, like
`buildNodePieces`). `worldStateAt` stays pure; nothing here runs in the playback loop except the one-time bake at load.

## Editor

`ObjectStage` gains model parts next to node parts: same pick, outline, gizmo and outliner, but edits write to
`model.overrides` instead of `nodes`. A "Model" inspector tab holds scale, rotation, tint and one slider per morph.
Recipes with both `nodes` and `model` draw both (a procedural tail on a GLB body is allowed).

## Import

Web: file picker, size pre-check, upload. API: `POST /templates/{id}/assets` (multipart, auth, quota) →
validator (glTF-Transform `validate` + own bounds) → optimiser (dedup, weld, quantise, meshopt; simplify to the budget) →
store → returns an asset id the recipe references. FBX/OBJ/USD → headless Blender conversion in a sandboxed job, same
validator after. Assets are served from the existing static path with the template, never executed.

## Blender convention (documented in the `blender-3d-models` skill)

One mesh object per editable part, meaningful names; materials `mw:primary` etc.; shape keys named `gros`, `haut`…;
empties `anchor:<name>`; Y-up, metres, base at y = 0, longest side along +x. A checker script rejects a file that breaks it.

## Risks

- Draw calls: a part-level material would break instancing. Mitigation: bake to vertex colours, one material per kind.
- Morph on instances: baked per kind, so two instances of one kind share morph values; per-instance variation uses variants.
- Import abuse: bounded size, triangles, nodes, texture count (textures are dropped in v1), job timeout, per-user quota.

## Everything editable (added)

Three routes, chosen per object in an `editability` table (pure data, tested so no kind is missing):

| Route | Objects | Storage |
|---|---|---|
| Part recipe | builtin kinds (`spike`, `crystal`, `cluster`, `cloud`, `bush`, `bicycle`, `airplane`, `terrain_ridge`), train, cabin, plus the stock recipes and the nine buildings (done) | `recipe.nodes` |
| Parametric generator | roads, rivers, bridges, ground, rails, city layout | typed parameter blocks of the template (`UrbanNorm`, `BridgeSpec`…), plus recipes for the instanced pieces |
| Authored model | Blender / imported assets | `recipe.model` (phases 1–4) |

**New node primitives** (`node-builder.ts`, mirrored in pydantic limits): `lathe` (profile revolved), `extrude` (profile along y),
`loft` (two sections), `bevel` flag on box/prism, and `mesh` (positions as base64 int16 in a unit box, ≤ 2000 triangles per
node, ≤ 8000 per recipe). All stay CSG-compatible through `node-csg.ts` where manifold, otherwise union-only.

**Bake to mesh.** `bakeToMesh(geometry)` welds, quantises and writes a `mesh` node, keeping part groups as face groups so
colour roles survive. The stage edits it with the existing gizmo; a vertex-move tool (soft falloff) is added in phase 7.
"Reset" re-reads the TypeScript generator, which is never removed.

**Generated structures.** Each generator publishes a parameter schema (`name`, type, min, max, step, default). The editor
renders controls from it, so adding a parameter in code adds a control with no UI work. Pieces drawn many times along a
path (bridge towers, deck segments, rail ties, lamps) are recipes referenced by name; the generator places them with the
path transform, and the recipe is baked once per kind, so draw calls do not grow.

**Honest limits.** A baked mesh is edited with transforms and soft vertex moves, not rebuilt from parts: it is less
parametric than a recipe. Roads and rivers keep their algorithms (they follow the music); only their parameters and
pieces are editable, not their layout rules.

## As built (phase 1, `phase-K01-model-parts`)

- Schema: `ShapeRecipe.model` = `ModelBlock { file, forward, flip, scale, rotation, tint, overrides }`, `ModelOverride { hidden,
  position, rotation, scale, colorRole, color }` (`schemas/shape.py`). No `morphs` yet (phase 2); `file` is a `/models` name.
  A recipe with only a `model` is valid; its triangle count is 0 on the Python side (the GLB is budgeted by the web build).
- Web: `xr/shapes/model-parts.ts` (`partsOfScene`, `loadModelParts`, `parseModelParts`; colours normalised to float rgb so
  parts always merge), `xr/shapes/model-bake.ts` (`bakeParts`, `bakeModel`, `modelSpecOf`, `modelSide`). Position overrides are
  in units of the model's longest bounding-box side. `mw:glass` / `mw:glow` have fallback colours (`MODEL_ROLE_FALLBACK`).
  A flat override colour replaces the baked colour; a `mw:` material or a plain material multiplies it; `tint` multiplies all.
- Runtime: `StructureView.useModel` bakes a recipe's `model` block (`recipeModel(kind)`); models without a block are unchanged.
- Editor: `lib/model-edit.ts` (pure edits, `modelBlockOf`: a recipe with no nodes of a catalog kind opens its model),
  `ModelOutliner`, `ModelInspector`, `ObjectStage.setModelParts` (meshes picked by GLB name, gizmo on the part's centre,
  delta back through `onModelTransform`). In model mode the node tools are disabled; undo/redo go through the same history.
- Blender: `Builder.part(name, role)` (`build_models.py`); `finish` exports an empty plus one mesh per part. Rebuilt with named
  parts: `elephant` (natural colours, 1200 triangles) and `village_cottage` (windows `mw:glow`, 3548 triangles); same
  triangles and bounds as before.
- Not seen in a browser or on a Quest (software GL cannot render here): check the elephant and cottage in the object editor.

## As built (phase 2, `phase-K02-model-params`)

- Schema: `ModelBlock.morphs` (≤ 8 weights, -1 to 2, keyed by shape key name) and `RecipeVariant.morphs` (same type, laid over the
  block's own for that look). Unknown names are ignored at bake time; weights are clamped again by `bakeParts`.
- `loadModelParts` returns `ModelParts { parts, anchors, morphNames }`; each part carries `morphs` (`PartMorph`: per-vertex position
  offsets, world space, non-indexed). Absolute glTF targets are turned into offsets. Anchors are nodes named `anchor:<name>`;
  three.js strips `:` from node names, so the real name is read from `userData.name`.
- `bakeParts` adds the weighted offsets to positions (normals of a morphed part keep the base normals: morph normals are not
  exported, to keep files small) before the part override, so a morph and an override compose.
- `xr/shapes/model-anchors.ts`: `bakedAnchors` (editor frame, with the block's turn) and `anchorOf(model, block, spec, name,
  footprint, nominalHeight)` (instance frame, through `fitMatrix`, the matrix `fitModel` applies). Part overrides and morphs do
  not move an anchor.
- Editor: `ModelSettings` (scale, turn, tint, one slider per shape key, reset, anchor list), yellow anchor handles in the viewport
  (`ObjectStage.setAnchors`), morph weight fields per variant in `VariantsPanel`.
- Variants: `morphPresets(block, variants)` gives one block per variant when any variant has a weight; `StructureView.addLooks`
  adds one InstancedMesh per extra look (same material and slots, `slot % looks`). Cost: one draw call per look (at most 9).
- Blender: `Builder.morph(name, (sx, sy, sz))` (shape key on every part, model scaled about its base centre) and
  `Builder.anchor(name, pos)`. Elephant: `gros`, `haut`, `large`, anchors `trunk_tip`, `back`. Cottage: `haut`, `large`, anchors
  `door`, `chimney_top` (a third key would exceed the 256 KB file guard).
- Not seen on screen: open the elephant in the object editor, move the shape key sliders and check the yellow handles.

## As built (phase 5, `phase-K05-all-editable`)

- `template-editor/lib/editability.ts`: `EDITABILITY` (builtin kinds, engine objects, generators) with `route` (`recipe` / `generator` / `model`)
  and `state` (`parts` / `parameters` / `model` / `not-yet`); `editabilityOf(id)` (`patch.*` share one entry), `notYetEditable()`. The test fails when
  a builtin kind, building variant or engine object is missing, and when a kind marked `parts` has no stock recipe.
- Inventory: `InventoryObject.editState` and a badge per object (`inventory.edit.*`), checkbox "only objects not editable yet".
- Primitives: `extrude` and `bevel` (box) were already in from spec 12. New: `lathe` (`rings` 2 to 8 `{r, y}`, y strictly up, at least one radius;
  `latheTriangles` mirrors `lathe_triangles`) and `loft` (`loft` top section `{x, z, dx, dz}`, 12 triangles). Parity fixtures `node_lathe_vase` and
  `node_loft_tapered` in `apps/api/tests/fixtures/shape-recipes.json`. Inspector: ring table (add, remove, radius, height) and the four loft fields.
- Stock recipes for `spike`, `crystal`, `cluster`, `cloud`, `bush`, `bicycle`, `airplane`, `terrain_ridge`, `train` and `cabin`; `STOCK_OF` in
  `object-source.ts` maps each builtin kind to its recipe, so "customise" copies it. A test compares width and depth proportions with the procedural shape.
- Edits apply in the world (task 8.5b, done with phase 5): a template recipe named `kind_<kind>` replaces the built-in shape of that kind
  (`kindRecipe` / `buildShapeGeometry` in `builtin-shapes.ts`; it also beats the authored model of that kind in `structure-view.ts`), and "customise"
  on a builtin creates exactly that recipe (once). A recipe `train` or `cabin` replaces the metro train and the cable car cabin (`transit-recipes.ts`:
  the recipe is stretched onto the box of the built-in shape; it beats the authored model); both are listed as engine objects in the inventory.
  The city buildings keep `building_<variant>`. Proportions and the instance size stay those of the kind. In the inventory the recipe is shown on the
  builtin kind it stands in for (`InventoryObject.customised`, `recipeIndex` of the recipe), not as an object of its own; it cannot be renamed.
- Not seen on screen: the ring and loft inspector fields, the new stock objects in the object editor, the badge filter.

## As built (phase 8, `phase-K08-generator-params`)

- Schema: `WorldTemplate.generators` = `Generators { bridge, land, roads, rail }`, each a bounded pydantic model with optional
  values (`BridgeParams`, `LandParams`, `RoadParams`, `RailParams`); a missing value keeps the engine default. JSON keys are camelCase
  and equal the engine names (`BridgeSpec`, `LandNorm`, `RoadNorm`, `RailSpec`).
- Engine: `cityOf` passes `landOverrideOf` / `roadOverrideOf` to `buildCity` (they are part of the cache key) and lays the bridge
  proportions and the rail gauge on a copy of the cached city (`City.bridgeSpec`, `City.rail`). Overrides win over the template's urban norm.
- Editor: `lib/param-schema.ts` (`ParamDef`, clamp, resolve, prune: only values that differ from the default are stored),
  `ParamControls` (one slider per `ParamDef`), `lib/generator-params.ts` (the four groups and `withGeneratorValues`),
  `GeneratorsSection` in the template form. Defaults shown are those of the template's norm or of a town.
- Rail sleepers: a recipe named `rail_tie` is normalised to a unit footprint and placed by `tieMatrices` as one instanced mesh
  (`transit:ties`, one draw call, at most `MAX_TIES_PER_LINE` per line) in place of the box sleepers.
- Moderation page lists the groups a template tunes (`customisedGenerators`); values are validated by the schema on upload.
- Open: bridge tower, deck segment and lamp as recipes (8.5c: bridge geometry is one merged mesh per bridge); Quest check (8.7, human);
  `rail_tie` is not yet listed in the editor inventory (it is editable as an ordinary recipe). Nothing seen on screen.

- 8.5c: `bridgePieces(city)` gives the instances (`BridgePiece`: place, yaw, slope, size, same taller / wider mapping as the merged mesh) of recipes `bridge_lamp` (every bridge but timber), `bridge_tower` (suspension pylons) and `bridge_deck` (plain bridges); `buildBridgeGeometry(city, tone, skip)` leaves them out; `BridgeRecipePieces` draws one instanced mesh per kind (3 draw calls at most), deck then towers then lamps as `bridgeBuilt` grows. Tower-bridge and masonry towers stay in the merged mesh.

## As built (phase 6, `phase-K06-bake-to-mesh`)

- Schema: `PartNode.primitive = "mesh"` with `mesh: MeshData { positions, indices, groups, groupNames, groupColors }` (base64 little-endian int16 / uint16 / uint8). Unit space like the other primitives; the node size scales it. Limits `MAX_MESH_VERTICES` 1200, `MAX_MESH_TRIANGLES` 1000, `MAX_FACE_GROUPS` 16; triangles count in the recipe budget.
- Builder: `meshGeometry` / `meshTriangleGroups` (`node-builder.ts`); a triangle pointing outside the vertices is dropped whole. Group colours (palette role or hex) tint that group's triangles.
- Baking: `mesh-bake.ts` (`bakeToMesh`, `bakePiecesToMesh`). Editor: `object-source.ts` (`copyBuiltinAsMesh`, `resetBuiltinKind`), outliner group rows, `setMeshGroupColor`.
- Boolean: a union / subtract that involves a mesh runs only when both solids are closed (`isManifold`); otherwise it is drawn as an addition and the inspector says so.
- Open: soft vertex edit is phase 7.

## As built (phase 7, `phase-K07-vertex-edit`)

- `mesh-edit.ts`: `moveVertices(mesh, selection, delta, { radius, falloff, symmetry })` (a vertex follows its nearest handle with weight `falloffWeight`; with symmetry the vertex facing a selected one across x = 0 moves mirrored), `mirrorVertex`, `vertexPositions`.
- `lib/vertex-edit.ts`: object-space points of a mesh node, `pickVertexOnRay`, `toLocalDelta` (through the node's place and size), `moveNodeVertices`, `selectionCentre`. Stage: `setVertexEdit`, callbacks `onVertexPick` / `onVertexMove`; the marquee is off while the tool is on.
- `budget-model.ts` `meshBudget`: moves are refused while the recipe is over its triangle budget. A move never changes the triangle count.

## As built (phase 3, `phase-K03-model-import`)

- ADR `docs/decisions/003-model-import.md`: limits (2 MiB, 6000 triangles after optimising, 64 nodes, 24 meshes, 16 materials, 8 morph names), licences `CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0, MIT, own` (author required except CC0 and own), quota 20 models / 20 MiB per account.
- Deviation: the validator and optimiser are our own Python + numpy (`apps/api/music_world/models/domain/{glb,glb_writer,optimise}.py`), not glTF-Transform: nothing from the upload is trusted or copied. `read_glb` checks every bound, refuses external URIs and extensions outside `KHR_materials_emissive_strength`, drops textures, cameras, lights, animations and skins; `write_glb` rebuilds the stored file from the validated arrays. `optimise` welds, drops unused and degenerate faces, then clusters vertices on a grid (bisection on the cell size) until the model fits; the report (`trianglesBefore/After`, `verticesBefore/After`, `bytesAfter`, `simplified`) comes back with the import. Hypothesis tests feed hostile files.
- Deviation: the endpoint is `/api/models` (not `/templates/{id}/assets`): a model belongs to an account and is reused by any template. `POST` (multipart `file`, `name`, `license`, `author`; signed in, CSRF, 10 per hour, 3 MiB at Caddy), `GET /api/models` (owner), `GET /api/models/{id}.glb` (public, immutable), `DELETE /api/models/{id}` (owner, 404 otherwise). Table `model_assets` (migration `0008`), `ModelStore` / `ModelRepository` ports, S3 or local adapter. `.gitignore` had `models/`: the backend package is re-included.
- Web: `model.file` = `a_<32 hex>` is loaded from the API by `modelUrl` (`xr/shapes/model-parts.ts`); the other names stay in `/models`. `ImportModelDialog` (Recipes section) checks the form (`importProblems`), uploads, shows the report and adds a part-less recipe holding the model (`addImportedRecipe`).
- Convention checker (`lib/model-conventions.ts`, `ModelConventions`): generic part names, non-`mw:` materials, origin, length axis, size. The GLB is never rewritten: recentring, base on y = 0 and scale to the footprint are what `fitModel` already does at run time, so they are reported as handled by the world; the one fix offered is the length axis (`model.forward`).
- Open: phase 4 (FBX / OBJ / USD conversion, thumbnails with origin and licence, end-to-end test).

## As built (phase 4, `phase-K04-model-convert`)

- Conversion: `models/domain/formats.py` (`detect_format`: bytes then extension; ASCII FBX and USDZ refused), `models/infrastructure/blender_converter.py` + `blender_convert.py` (the script that runs inside Blender 3.0+; falls back to `import_scene.obj` and to a glTF export without `export_image_format`). The run is jailed with bubblewrap (`--unshare-all`, read-only `/usr` and `/etc`, tmpfs `/tmp`, one scratch directory, cleared environment), `RLIMIT_AS` 3 GiB, `RLIMIT_CPU`, `RLIMIT_FSIZE` 128 MiB (Blender itself writes about 40 MiB of scratch), killed after `BLENDER_TIMEOUT_SECONDS`. Without `BLENDER_BIN` or without `bwrap`, nothing runs and the use case answers 415. The result goes through `read_glb` / `optimise` / `write_glb` like an upload.
- Deviation: the conversion runs inside the import request, not in the job queue (2 MiB input, about 2 s): no state machine to store or poll.
- Licences: `tests/unit/test_licenses.py` (no GPL / AGPL package installed, `bpy` imported only by the in-Blender script), documented in `tech.md` and ADR 003.
- Inventory and thumbnails: `lib/model-origin.ts` (`modelOriginOf`, `fetchModelAssets`), `loadBlockMesh` for the thumbnail of a recipe with a `model` block; the row reads `imported model · <licence> · by <author>` or `authored`.
- End to end: `lib/model-import.acceptance.test.ts` (import → inventory → part and shape-key edits → save round trip → world bake) and `tests/unit/test_model_recipe_contract.py`.
- Open (human): 4.3 imported model in IWER and on a Quest, perf budget; the fallback when the file is missing is the existing `loadModelParts(...) = null` path (a recipe with no parts draws nothing).


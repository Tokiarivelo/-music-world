# Tasks — 13 authored models (editable, parametric, importable)

One task = one commit (`13-authored-models: <n> <summary>`). One phase = one branch `phase-K<nn>-<slug>`, one PR merged to
`main` when all its tasks are done and the tests pass. Tick a task when it is done and committed.

## Phase 0 — Already done

- [x] 0.1 Viewport shows the authored model read-only when a recipe has no parts (`ObjectStage.setReference`, `StageCanvas.modelKind`)
- [x] 0.2 Stage no longer forces a WebGL context loss on dispose (re-mount on the same canvas worked no more)

## Phase 1 — Named parts and overrides (`phase-K01-model-parts`)

- [x] 1.1 Spec review: requirements 1–3, 6, 9, 11 confirmed, deviations noted in the handoff
  - Deviations: phase 1 ships `model` without `morphs` (phase 2 adds them); `file` is a `/models` name only (asset ids come with phase 3); `natural` stays in `MODELS` (not in the recipe block).
  - _Requirements: 1–3, 6, 9, 11_
- [x] 1.2 Schema: `ShapeRecipe.model` (file, forward, flip, scale, rotation, tint, overrides) in pydantic with limits, `make schemas`, tests
  - _Requirements: 2, 4_
- [x] 1.3 Web: `loadModelParts(file)` (named meshes, materials, cached) sharing one parser with `loadModelFile`; tests with a small fixture GLB
  - _Requirements: 1_
- [x] 1.4 Pure `bakeModel(parts, model, palette)`: overrides, `mw:<role>` material resolution, vertex colours, one merged geometry; tests (parity with `loadModelFile` when no override)
  - _Requirements: 2, 3, 6_
- [x] 1.5 Runtime: kinds with a `model` recipe use `bakeModel`; models without it are unchanged; draw-call and triangle budget tests
  - _Requirements: 6, 9, 11_
- [x] 1.6 Editor: model parts in the outliner and viewport (select, hide, outline), edits write `model.overrides`; history and undo
  - _Requirements: 1, 2_
- [x] 1.7 Editor: gizmo move / rotate / scale and colour-role picker on a model part; i18n en/fr/mg
  - _Requirements: 1, 3_
- [x] 1.8 Blender convention: update `scripts/blender/` builders to emit `mw:*` materials and part names on the elephant, house and one animal; regenerate GLBs; fidelity check
  - _Requirements: 3, 11_
- [x] 1.9 Docs (`PROJECT.md` §6/§9, design.md, `blender-3d-models` skill), handoff, tick, PR merged

## Phase 2 — Parameters: morphs, anchors (`phase-K02-model-params`)

- [x] 2.1 `loadModelParts` exposes morph target names and anchors (`anchor:<name>` empties); tests
  - _Requirements: 4, 5_
- [x] 2.2 `bakeModel` applies morph weights (positions and normals) with bounds; tests
  - _Requirements: 4, 6_
- [x] 2.3 Editor "Model" inspector: scale, rotation, tint, one slider per morph, reset; values saved in the recipe
  - _Requirements: 4_
- [x] 2.4 Anchors shown as handles in the viewport; `anchorOf(kind, name)` pure helper for placement and animation hooks
  - _Requirements: 5_
- [x] 2.5 Blender: shape keys (`gros`, `haut`, `large`) on the elephant and one building; `build_*.py` and checker updated
  - _Requirements: 4_
- [x] 2.6 Variants: a recipe can name N morph presets used as instance variants (one `InstancedMesh` per variant, budget test)
  - _Requirements: 4, 6_
- [x] 2.7 Docs, handoff, tick, PR merged

## Phase 3 — Import (`phase-K03-model-import`)

- [x] 3.1 Requirements 7–8 detailed: limits (bytes, triangles, nodes, materials), quota, licence field; ADR `docs/decisions/NNN-model-import.md`
  - _Requirements: 7, 8_
- [x] 3.2 API: `POST /api/models` (multipart, auth, quota), asset store port and adapter, error contract in `api-specs.md`
  - _Requirements: 7, 8_
- [x] 3.3 Validator: own Python reader and writer (no glTF-Transform) with bounds (no external URIs, no extensions outside an allow-list, textures dropped); property tests with hostile files
  - _Requirements: 7, 8_
- [x] 3.4 Optimiser: weld, drop unused, cluster-simplify to the triangle budget; before/after report returned to the editor
  - _Requirements: 7, 6_
- [x] 3.5 Web: import dialog (pick, progress, report, licence and author), asset referenced by `model.file`
  - _Requirements: 7_
- [x] 3.6 Convention checker for imported files: shows what is missing (part names, `mw:` materials, scale, origin) and offers auto-fixes (recentre, base at y = 0, scale to footprint)
  - _Requirements: 3, 7_
- [x] 3.7 Docs, handoff, tick, PR merged

## Phase 4 — FBX / OBJ / USD and polish (`phase-K04-model-convert`)

- [x] 4.1 Server job: headless Blender conversion to GLB, sandboxed, timeout, no network; same validator afterwards
  - _Requirements: 7, 8_
- [x] 4.2 Licence check: no GPL/AGPL dependency added; Blender stays an external tool (documented)
  - _Requirements: 8_
- [ ] 4.3 `xr-verify`: imported model in IWER and on a Quest, perf budget, fallback when the file is missing
  - _Requirements: 6, 9_
- [ ] 4.4 Thumbnails and inventory show imported and authored models with their origin and licence
  - _Requirements: 7_
- [ ] 4.5 End-to-end test: import a GLB → edit parts and morphs → save → play the world with it
  - _Requirements: 1–7_
- [ ] 4.6 Docs, handoff, tick, PR merged

## Phase 5 — Editability inventory and richer primitives (`phase-K05-all-editable`)

- [x] 5.1 `editability` table: every kind, engine object and generator mapped to a route (recipe, generator, model); test fails when a kind is missing
  - _Requirements: 12_
- [x] 5.2 Inventory badge per object (editable as parts / parameters / model / not yet), filter "not yet editable"
  - _Requirements: 12_
- [x] 5.3 Schema and builder: `lathe` and `extrude` primitives (pydantic limits, triangle-count mirror, parity test), `make schemas`
  - _Requirements: 13_
- [x] 5.4 Schema and builder: `loft`, `bevel` flag, tests; inspector controls for each
  - _Requirements: 13_
- [x] 5.5 Stock recipes for the remaining builtin kinds (`spike`, `crystal`, `cluster`, `cloud`, `bush`, `bicycle`, `airplane`, `terrain_ridge`): look compared with the procedural shape, budget tests
  - _Requirements: 12, 13, 16_
- [x] 5.6 Stock recipes for train and cabin (`transit-geometry.ts`); "Personnaliser" works for every builtin kind
  - _Requirements: 12, 13_
- [x] 5.7 Docs (`PROJECT.md` §6), handoff, tick, PR merged

## Phase 6 — Bake to mesh (`phase-K06-bake-to-mesh`)

- [x] 6.1 Schema and builder: `mesh` node (base64 int16 positions, face groups, limits per node and per recipe), tests with hostile data
  - _Requirements: 13, 14_
- [x] 6.2 Pure `bakeToMesh(geometry)`: weld, quantise, keep part groups as face groups; round-trip test (error under one quantum)
  - _Requirements: 14_
- [x] 6.3 Editor action "Convert to mesh" on any object with a generator and no recipe; "Reset" restores the generator
  - _Requirements: 12, 14_
- [x] 6.4 Face-group colours: colour roles per group, shown in the outliner
  - _Requirements: 14_
- [x] 6.5 Boolean of a `mesh` node with primitives (union, subtract) through `node-csg.ts`, falling back to union when not manifold, with a visible note
  - _Requirements: 14_
- [x] 6.6 Docs, handoff, tick, PR merged

## Phase 7 — Soft vertex edit (`phase-K07-vertex-edit`)

- [x] 7.1 Pure `moveVertices(mesh, selection, delta, falloff)` with symmetry (x mirror), undo-friendly, tests
  - _Requirements: 14_
- [x] 7.2 Stage tool: vertex picking, move with soft falloff, symmetry toggle, history
  - _Requirements: 14_
- [x] 7.3 Triangle budget guard and live counter while editing a mesh node
  - _Requirements: 14, 16_
- [x] 7.4 Docs, handoff, tick, PR merged

## Phase 8 — Generated structures (`phase-K08-generator-params`)

- [x] 8.1 Parameter schema type (`name`, type, bounds, default) and generic control renderer from it; tests
  - _Requirements: 15_
- [x] 8.2 Bridges: expose `BridgeSpec` (deck, tower, truss, cable proportions) with live preview, saved in the template
  - _Requirements: 15_
- [x] 8.3 Rivers and ground: expose river width and outward widening (`UrbanNorm.land.riverOuter`), plate and shore parameters
  - _Requirements: 15_
- [x] 8.4 Roads and rails: street scale, lane widths, rail gauge, tie spacing as controls
  - _Requirements: 15_
- [x] 8.5 Rail tie as a recipe (`rail_tie`): the metro places the named recipe along every line in one instanced draw call, replacing the box sleepers; cap per line, draw-call test
  - _Requirements: 15, 16_
- [x] 8.5c The same for the other pieces: recipes `bridge_lamp`, `bridge_tower` (suspension pylons), `bridge_deck` (plain deck segments) are left out of the merged mesh and placed as instances, laid by the music (`bridge-recipe-pieces.ts`)
  - _Requirements: 15, 16_
- [x] 8.5b Metro train and cable cabin read the template: `transit-view` draws the recipe `train` / `cabin` of the template when it has one (else the authored model, else `transit-geometry.ts`); both listed as engine objects in the inventory with "make recipe" / "edit recipe"; test that an edited recipe changes the drawn geometry, draw-call test; done early (with phase 5) for every builtin kind too: a recipe `kind_<kind>` replaces the built-in shape
  - _Requirements: 12, 15, 16_
- [x] 8.6 Template store and moderation: new fields validated and shown in the review page
  - _Requirements: 15_
- [ ] 8.7 `xr-verify` on a Quest with an edited bridge and river, perf budget
  - _Requirements: 16_
- [x] 8.8 Docs, handoff, tick, PR merged

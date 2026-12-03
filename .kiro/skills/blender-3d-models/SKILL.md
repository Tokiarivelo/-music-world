---
name: blender-3d-models
description: Model, preview, budget, export and wire authored 3D models (animals, plants, props, vehicles, village and city buildings) for Music World with headless Blender (bpy 5), always with the same philosophy (real photos, detail in an anti-aliased shader, judged and fixed from Walk view shots in the app) — setup, the Builder/loft helpers, the real-world quality checklist, vertex-color pitfalls, GLB export, the model catalog, natural colours, swimming and body-motion hooks, tests and docs. Use whenever a world object or village looks crude and must become a proper authored model, or a new creature, plant, building or object has to be made. Invoke automatically when this applies, without being asked, whatever the agent.
---

# Authored 3D models with Blender

Rules: `tech.md` (triangle budget, MIT, no GPL asset), `xr-iwsdk.md` (draw calls, fps), `product.md`. Related skills:
`shape-kind` (procedural recipes), `world-template` (use the model in a template), `xr-verify` (perf on Quest).
Existing scripts: `scripts/blender/build_models.py` (land: tree, conifer, bush, cloud, cars, airplane, bicycle), `scripts/blender/build_town_props.py` (bench, fountain, stall, fence, hedge, planter; reference photos fetched from Wikimedia Commons with a `User-Agent` header, compared with the preview after each build),
`scripts/blender/build_ocean.py` (23 ocean models, the most complete reference), `scripts/blender/preview_models.py`.

## 0a. Philosophy (the same for every object, every time)

Goal: when you walk among them, the objects should look like a real place, not low-poly 3D. Every generation (building,
tree, prop, animal, vehicle) follows the same five rules:

1. **Start from real photos.** Get references (the owner's photos, or Wikimedia Commons into `docs/reference/<area>/`,
   git-ignored). Write the real proportions, parts and colours as the docstring before you model. Name the real subject
   ("bowed glass slab of La Défense", "London plane"), not "a building".
2. **Silhouette, then detail, then surface.** Spend triangles on the outline (curves, setbacks, crowns, forks, ragged
   leaf clusters). Model the second and third level of detail the real thing has (bands, cornices, water tanks,
   limbs and twigs). Draw fine repeated detail (windows, bricks, panel joints, stains) in the **shader**, never as geometry.
3. **Colours are a contract with the shader.** The vertex colour tells the runtime what a surface is (see § 5c). Paint
   glass, lamps, masonry and stone with colours inside their range, or they will not shine, glow or get bricks.
4. **Sharp at every distance.** No pattern may be finer than a pixel without fading out (§ 5c). Grain, shimmer and
   "paper" glass are bugs, not style.
5. **Judge in the app, in the Walk view, and fix from what you see.** The Blender preview only checks the shape. The
   model passes only after in-app shots at eye height (§ 2 step 5), with at least two fix-and-look rounds. Never ship
   on "the tests pass".

## 0. Decide first

- A model replaces a **kind** (`tree`, `car`, `recipe:shark`) only in templates with `fx.material: "polished"`. Procedural
  shapes stay the fallback until the GLB has loaded and when it cannot load.
- One model = **one mesh**, colours in vertex colours, no material, no texture, no animation clip. Motion comes from the
  engine (pose) and the vertex shader (body motion), never from the file.
- No third-party asset, no traced photo. Model from primitives and lofted sections; reference photos only to read
  proportions and colours (`docs/reference/`, git-ignored). Licence: MIT, listed in `apps/web/public/models/LICENSE.md`.

## 1. Setup (once per machine)

The system `blender` binary is often old (here 3.0.1: its glTF exporter lacks `export_vertex_color`). Use the **`bpy`
module** (Blender 5.x) in a Python 3.13 venv, outside the repo:

```bash
uv venv -p 3.13 ~/.venvs/bpy && uv pip install -p ~/.venvs/bpy/bin/python bpy pillow   # about 410 MB download, a few minutes
~/.venvs/bpy/bin/python -c "import bpy; print(bpy.app.version_string)"                   # 5.x
```

Run scripts with that interpreter: `~/.venvs/bpy/bin/python scripts/blender/build_ocean.py --out apps/web/public/models --only shark`.
`make models` / `make ocean-models` use `PYTHON=<venv>/bin/python`. Never run the downloaded wheel's scripts from inside
an untrusted directory; keep scratch output in the session scratchpad, only final GLBs go in `apps/web/public/models`.

## 2. Workflow (never skip the loop)

1. **Brief**: the real subject (species, vehicle model, real tower), its length : height : width, its parts, its real
   colours, from reference photos (§ 0a). Write them as the docstring of the function. Pick the kind name
   (`recipe:<name>` for ocean life, plain for land, `city_<name>` for a city building).
2. **Model** a function `def <name>() -> bpy.types.Object` in a build script, using `Builder` and the helpers below.
3. **Build one**: `python scripts/blender/build_ocean.py --out <scratch> --only <name>`; read the triangle line (`ok` /
   `OVER BUDGET`).
4. **Look at it in Blender**: `python scripts/blender/preview_models.py <scratch> <scratch>/p --views 3q,side,top --only <name>`,
   then open the PNG / `sheet-*.png` with the Read tool. Judge it with § 4. **Fix and repeat until the checklist passes.**
5. **Look at it in the app, in the Walk view** (mandatory for anything a visitor walks past): copy the GLB into
   `apps/web/public/models/`, wire it (§ 6), then
   `MW_ANGLE=vulkan node apps/web/scripts/walk-shots.mjs "http://localhost:3001/play/demo?template=<store id>" <scratch>/w 25 '<poses>'`
   with 2 to 4 poses at the foot of the object and at a distance (`{"x","z","yaw","pitch"}`, world metres, anchor
   centre (0, -35)). Read every shot and judge it with § 4b. **Fix (model or shader) and shoot again**, at least two
   rounds. `MW_ANGLE=vulkan` uses the real GPU (~30 s a run); swiftshader is minutes and its Explore view times out.
6. **Export** to `apps/web/public/models/`, test (§ 8), document (§ 9) with what was seen and what was not, commit.

Long Blender runs (a build plus a preview takes 2 to 4 minutes) outlive the tool timeout: start them detached,
`setsid nohup sh -c '<build> > <scratch>/log 2>&1; <preview> >> <scratch>/log 2>&1' >/dev/null 2>&1 </dev/null & disown`,
then poll the log and the output folder with `sleep`.

## 3. Modelling toolkit (copy the helpers from `build_ocean.py`)

Blender is **Z-up**; the exporter turns +Z into +Y and +Y into -Z. Conventions: length along **+X, nose / front toward
+X**, base near z = 0, centred on x and y (the app re-centres with `fitModel`, scale 1 = longest horizontal side).
Cars are the exception (`forward: 'z'`, nose toward -Y).

- `Builder` (`build_models.py`): one bmesh, `sphere`, `cylinder` (tapered), `box` (bevel), `torus`, then
  `finish(name, budget, ao_strength, flat_bottom)` welds, orients normals, triangulates, bakes AO into the colours,
  decimates to the budget and returns the object.
- `ell(b, centre, radii, color, rot=(rx,ry,rz), seg, rings, amp, seed)`: rotated ellipsoid with seeded noise. Fins, flippers,
  leaves, pads, shells.
- `loft(b, stations, color_fn, seg)`: body through sections `(x, half_height, half_width, centre_y, centre_z)`; closed at a
  zero-radius section; the colour comes from a function of the face centre and normal (`countershade(back, belly)`).
  **This is the tool for any streamlined body** (fish, whale, shark, fuselage, hull). 8 to 10 sections, 10 to 14 sides.
- `chain(b, points, r0, r1, color)`: tapered tube through points (tentacles, arms, legs, stalks, tails, horns).
- `blade(...)`, `branch(...)`: leaf rising with a sway; recursive branching (coral, trees). Seeded, never random at import.
- Noise: `mathutils.noise.noise(Vector)` with a per-part `seed`; displace along the normal for organic surfaces; use a
  band-pass (`1 - abs(n)*2`) for ridges and mazes (brain coral); `sin(angle*k)` for ribs (scallop).
- Colour variation: `tint(color, seed)`, `shade(color, k)`, `mix(a, b, t)` (all in `build_models.py`); vary every repeated part slightly.
- Buildings (`build_city.py`): `frustum` (tapered box), `poly_prism(b, ring0, z0, ring1, z1, color)` (any convex section:
  round, oval, faceted), `ellipse(rx, ry, n, power)` (power 2 ellipse, 3 to 4 rounded rectangle), `chamfered(hx, hy, cut)`
  (cut corners), `arc_prism(...)` (bowed slab, roof height may be a function of the angle), `face_boxes`, `water_tank`,
  `fire_escape`. Model floor bands, setbacks, crowns and lobbies; leave the windows to the shader (§ 5c).
- Trees and bushes: a flared trunk forking into limbs then twigs, and **clusters** of 2 to 4 leaf clumps at each twig end
  (plus fill clumps inside); displace each clump with noise at its own scale (`noise(d * 2.4 / r)`, amplitude 0.5 r) so it
  is a ragged bunch of leaves, not a ball; darker inside and below, lighter and yellower on the sunlit top (`tree()` in `build_models.py`).
- Seeded randomness only: `random.Random(<constant>)` or `noise` with a seed, so every build gives the same file.

## 4. Quality checklist ("a perfect model")

Judge from the 3q, side and top previews. Every line must pass:

- [ ] **Silhouette reads at a glance** at 60 px: you can name it. Distinctive features exaggerated 10 to 20 % (the
      shark's dorsal fin, a seahorse's snout, a car's wheels) rather than averaged away.
- [ ] **Proportions** match the real subject (length : height : width, head size, fin sizes). Check with the real numbers.
- [ ] **Everything attached**: no floating fin, eye, flipper or wheel. Overlap parts into the body. Fins start inside the
      body surface. Test: the preview shows no gap, even from the top view.
- [ ] **Thin parts survive decimation**: never let a section radius go below about 15 to 20 % of the body (tail stalk,
      neck, stem). Decimation deletes thin geometry first and detaches the tail (seen on dolphin, shark, whale).
- [ ] **Single closed surface** per part, normals outward (`recalc_face_normals`), no duplicate vertices.
- [ ] **Colour is believable**: real palette of the subject; countershading for animals (dark back, pale belly, soft
      transition); a second tone for fins; accents (eyes, mouth, stripes) in few faces; no pure black (use 0.04 to 0.08),
      no flat single colour on a large part (add `tint` or a gradient).
- [ ] **Silhouette variety**: no two repeated parts identical (rotate / scale / tint each by its index).
- [ ] **Budget**: triangles under the model's `BUDGET` (hero 2000 to 2600, small 400 to 1200, whole school or crowd up
      to 3200; the catalog test caps at 4300). Spend triangles on the silhouette (loft sections, rounded ends), not on
      hidden detail.
- [ ] **Smooth shading looks smooth**: at least 9 to 12 sides on round parts, 5 to 6 on thin ones (stalks, spines).
- [ ] **Scale in context** (the town base shrinks every recipe by the same `TOWN_RECIPE_SCALE`, so only the *relative* sizes you write count; see `world-base`): footprint and `heightScale` of the recipe (see §6) keep it believable next to its neighbours
      (whale ≫ shark > dolphin > turtle ≫ clownfish).
- [ ] **File**: one mesh, `COLOR_0` present, a few tens of KB (under 130 KB), no material, no texture.

Typical fixes: floating part → move it inside the body; too dark → check §5; faceted → more sides or fewer sections to
get a wider decimation margin; boring → add the second and third level of detail the real subject has (gill slits,
suckers, scutes, ribs, pleats).

## 4b. In-app checklist (Walk view shots, § 2 step 5)

- [ ] **No grain, no shimmer, no "paper"**: windows, bricks and panels are crisp up close and melt into an even tone far away.
- [ ] **Reads as the real subject at eye height**: a tower has thin mullions, floor bands, a crown; a tree has limbs and a
      ragged crown, not balls on a stick.
- [ ] **Light is believable**: by day glass mirrors the sky and the sun; at night glass is dark, about one window in five
      is lit (amber flats, warm-white offices), crowns and lobbies glow, nothing burns flat white.
- [ ] **Surfaces have matter**: stains, streaks, brick courses, panel joints on walls; bark and foliage detail on plants.
- [ ] **Scale against its neighbours** (lamp posts, cars, trees) and nothing floating or sunk.
- [ ] Day, sunset, night and rain each seen once (weather menu) before the change is called done; say which were not.

## 5. Vertex-colour pitfalls (cost a pass already)

- Blender's **byte-colour layer is sRGB**; the glTF exporter linearises it. `build_models.py` `lin()` converts to linear
  first, so those colours come out **darkened twice** (the app compensates with `POLISH_GAIN`). `build_ocean.py` redefines
  `lin()` to write the **raw hex value**, so the file holds exactly the colour typed: use that one for new models whose
  colours must look natural. Never mix both conventions in one model.
- AO is baked by `Builder.finish` (`ao_strength` 0.12 to 0.35 for animals, 0.3 to 0.45 for plants and props). Too strong
  makes flat models black: check a flat model (manta, starfish, shell) on the preview.
- The preview shows raw vertex colours with studio light, darker than the app's lit result: judge hue and contrast, not
  brightness.

## 5c. Colour contract and shader rules (authored buildings, `city-materials.ts` `authoredBuildingMaterial`)

The building shader reads what a surface is from its vertex colour. Paint accordingly:

| Surface | Vertex colour | What the shader does |
|---|---|---|
| Glass, curtain wall | bluish and dark (`b / r ≥ 1.1`, luminance ≤ 0.5): `#2a6a96`, `#2f6f95`, grey-teal `#3b5163` | Pane grid, sky and sun reflection, lit windows at night (cool glass = offices, grey-teal = warm flats) |
| Lamps (crowns, lobbies, beacons) | bright and saturated (luminance > 0.55, saturation > 0.3): `#ffd890`, `#ffc247`, `#8ff3ff` | Glow after dusk |
| Masonry | red dominant (`r > 1.2 b`, `g < 0.92 r`): `#8d5a3d` | Brick courses and mortar |
| Stone, concrete | light, unsaturated (luminance ≥ 0.28): `#c8bca6`, `#b8aa94` | Panel joints every floor and bay |
| Steel, frames | light grey | Plain lit surface with a grazing sky sheen |

Cars (`build_cars.py`, `CAR_SHADED` in `polished-materials.ts`) have their own contract: magenta `#ff00ff` paint (takes the
instance colour), blue-black glass, near-black rubber, cool light grey metal, pure yellow headlamps, pure red tail lamps.
Adverts (`build_ads.py`, `AD_KINDS`): pure green `#00ff00` is an animated screen, pure blue `#0000ff` a hologram.

Round, oval, faceted or bowed buildings go in `CURVED_BUILDING_MODELS` (`model-catalog.ts`): their window columns follow
the angle round the axis (`MW_CURVED`) instead of bending. Size every building in `AUTHORED_BUILDING_SIZE`.

Shader rules (every material that draws a pattern: windows, bricks, tiles, planks, scales):

- **Per-instance seeds are small and `flat`** (`flat varying`, `floor(mod(position * 7.0, 97.0))`): a world position fed to
  a hash and interpolated is float noise at every pixel (the grain the owner saw up close).
- **No `fract(sin(x) * 43758.5453)` hash**: it breaks in float32 on large inputs. Use the sine-free `mwHash` (Hoskins).
- **Anti-alias every edge with `fwidth`** (`smoothstep(edge - fw, edge + fw, x)`), never a bare `step` on a fine grid.
- **Fade every pattern to its average** once a cell is a few pixels (`far = smoothstep(0.22, 0.6, fwidth(cell))`), so
  nothing shimmers at a distance or in VR.
- Lights stay under 1 (no flat white); night glass is dark and reflective; the light of the sun, sky, horizon, rain and
  night comes from `GLASS_LIGHT`, set every frame by the weather view (`lightGlass`): never hard-code a sun direction.
- Bump the `customProgramCacheKey` when a shader changes.

## 5b. Editable parts and palette materials (spec 13-authored-models)

A model the object editor can edit part by part follows this convention (the editor lists the meshes of the GLB; the
recipe stores `model.overrides` keyed by mesh name; `bakeModel` merges everything back into one geometry, so one kind is
still one draw call):

- **One mesh per editable part, meaningful names**: call `b.part("trunk")` before building a part (`Builder.part(name, role=None)`,
  `build_models.py`); calling it again with the same name continues that part. `finish` then exports an empty called after
  the model with one mesh child per part (`bm.export` handles it). Names are unique, at most 64 parts, at most 32 can be edited.
- **`mw:<role>` materials follow the template palette**: `b.part("roof", "accent")` gives the part the material
  `mw:accent` (`primary`, `accent`, `secondary`, `staff`, `line`, `glass`, `glow`). Its faces are painted white, only the
  baked shading stays; the runtime multiplies by the palette colour. Any other part keeps its own vertex colours.
  `glass` and `glow` have fixed colours when the palette does not define them (`MODEL_ROLE_FALLBACK`).
- **Do not change the default look**: a natural model (animal) keeps its colours (no role); use a role only where the
  palette colour is what the object should show. Compare the merged triangle count and bounds before and after
  (a parted model is never decimated: it must fit its budget).
- Y-up, metres, base at y = 0, longest side along +x. Parameters (phase 2): `b.morph("haut", (sx, sy, sz))` adds a shape key to every part (the model scaled about the centre of its base;
  names `gros`, `haut`, `large`), `b.anchor("door", (x, y, z))` adds an `anchor:<name>` empty. Both are exported with a parted model
  (positions only, no morph normals). A shape key costs ~12 bytes per vertex: keep the file under the 256 KB guard of
  `asset-budget.test.ts` (the cottage has two keys for that reason). three.js strips `:` from node names: the editor reads
  the real name from `userData.name`.
- Examples: `build_zoo.py` `elephant` (named parts, natural colours), `build_village.py` `village_cottage` (windows `mw:glow`).

## 6. Wiring in the app

1. **GLB** in `apps/web/public/models/<name>.glb`; add the row to `LICENSE.md`.
2. **Catalog** `apps/web/src/xr/shapes/model-catalog.ts` `MODELS`: `'recipe:<name>': { file, forward: 'x', natural: true }`.
   `natural: true` keeps the model's own colours (the palette tints 18 %): use it for animals, plants and anything whose
   colour is part of the object; omit it for objects that should follow the palette. Variants of a body: `MODEL_VARIANTS`.
3. **Recipe** in the template (`recipes[]`): the procedural fallback with `footprint` (metres of the longest side) and
   `heightScale`; the model is fitted to that footprint, so set it to the real relative size. Mappings and `scenery` use
   the kind `recipe:<name>`.
4. **Template**: `fx.material: "polished"` (and `fx.environment: "underwater"` for sea life).
5. **Motion** (optional but expected for living things):
   - Roaming: `apps/web/src/engine/swim.ts` `SWIMMERS['recipe:<name>']` (speed m per musical second, roam radius in
     half-plates, depth range as a fraction of the plate, wave period, `upright`, `sideways`, `wiggle`). Pure function of
     `(seed, id, tau)`: path, heading = velocity direction, pitch, roll. Animals that stay put (starfish, urchin, plants)
     are left out. For land creatures add a branch in `engine/motion.ts` `objectPoseAt` and `MOVING_KINDS`.
   - Body motion: `apps/web/src/xr/shapes/polished-materials.ts` `SWIM_MODES` (`tail`, `fluke`, `wing`, `pulse`, `plant`).
     Models are fitted nose toward +x, length 1, so `0.5 - position.x` is the distance behind the head. New mode = one
     GLSL line in `SWIM_BODY`; phase from `gl_InstanceID`, never from the position.
6. **City buildings** (`build_city.py`, no recipe): a building variant index maps to a file in `model-catalog.ts`
   (`BUILDING_VARIANT_MODELS`, `LIVING_CITY_MODELS`, `FULL_BUILDING_MODELS` per template id), sized by `AUTHORED_BUILDING_SIZE`
   (share of the lot and height / width range), drawn by `authoredBuildingMaterial` (§ 5c); curved ones also in `CURVED_BUILDING_MODELS`.
7. **Verify**: the Walk view shots (§ 2 step 5, § 4b), then `xr-verify` (draw calls, fps, the real scene with fog and lights).

## 7. Directions of life (how real animals move; keep when tuning)

- Heading is the direction of travel; the nose pitches with climb and dives; the body **banks into turns**.
- Speed varies slowly (never constant, never zero); big animals turn in wide arcs, small reef fish dart and wiggle.
- Dolphins porpoise (short vertical wave), whales cruise (long wave, slow), mantas glide, turtles paddle slowly, jellyfish
  drift and pulse, crabs walk sideways on the seabed, seahorses hover upright, schools move as one body.
- Plants and soft animals lean with the same current; nothing in the sea is static except rock, shells and stars.

## 8. Tests (all must pass before the task is ticked)

- `apps/web/src/xr/shapes/model-catalog.test.ts`: file exists, one coloured mesh, triangle cap; raise the catalog size cap
  only knowingly.
- Template test (`apps/web/src/templates/default/*.test.ts`): `isNaturalModel` for every recipe that has a model.
- `engine/swim.test.ts` and `xr/shapes/swim-materials.test.ts`: motion pure, bounded, heading matches velocity; every
  `SWIM_MODES` kind has a model.
- `pnpm -C apps/web exec vitest run` and `cd apps/api && uv run pytest tests/unit/templates`.

## 9. Documentation

`apps/web/public/models/LICENSE.md` (file, kind, budget), a section in `docs/improvements/` (what, why, known gaps),
`Makefile` target if a new script, handoff (`handoff` skill). Mention anything not seen on screen or on a Quest 3.

# i47 — Realistic shapes and colours for the Halloween and Fantasy authored models

**Date:** 2026-12-03

The owner's complaint: the 17 Halloween (`build_halloween.py`, Haunted Hollow store id
`00000000-0000-7000-8000-000000000007`) and Fantasy (`build_fantasy.py`, Enchanted Realm store id
`00000000-0000-7000-8000-000000000006`) models had "realistic-ish shapes but not realistic textures, and not really
realistic shapes" — flat single-colour primitives (a sphere pumpkin, a cone-roof blob castle, a smooth bedsheet cone
ghost) with no second level of detail.

## Method

Followed `blender-3d-models` skill philosophy: real photo references first, silhouette → detail → surface, colour as
a shader contract, judged in the app.

1. Downloaded 1–2 Wikimedia Commons photos per model (CC0/CC-BY/public-domain only) into
   `docs/reference/{halloween,fantasy}/<model>/` (git-ignored) with `sources.json` (title, description URL, licence).
   Wrote the real proportions/parts/colours into each function's docstring before modelling.
2. Added a shared sculpting toolkit, `scripts/blender/family_shapes.py`: `lathe` (surface of revolution with a
   per-vertex radius/height modifier — ribbed pumpkins, draped cloth, tapering towers, pots), `tube` (smooth
   Catmull-Rom tube through control points, used for limbs, branches, horns, bails, stair rails), `box_rings` /
   `superlathe` (tessellated rectangular or rounded-rectangle solids for buildings), `decal` (a flat carved patch
   glued onto a curved surface — pumpkin eyes, tombstone inscriptions, windows), `sheet` (a thin sagging membrane —
   wing webs), and `vary`/`vn` (seeded multiplicative colour noise so no part is a single flat colour). All of them
   paint colour **per vertex** (not per face) so neighbouring triangles share vertices in the exported GLB — this
   alone roughly halves file size versus a naive per-face bake. `finish_shared` bakes AO from vertex height with
   shared vertices and marks sharp edges from the face angle (crisp box/rod corners, smooth curves).
3. Rebuilt every one of the 17 models with the toolkit, built, previewed (`preview_models.py`, 3q/flank/rear3q),
   compared against the reference photos, and iterated (at least two rounds each; several had three).
4. Copied the final GLBs into `apps/web/public/models/` (same file names, no catalog changes needed — `natural`
   colours, `forward: 'x'`, base at z = 0 unchanged).
5. Verified in the running app (`walk-shots.mjs`, `MW_ANGLE=vulkan`, eye-height and close-up poses) on both store
   templates, at night (the only weather the demo song was played in — see Not seen below).
6. Ran `pnpm -C apps/web exec vitest run src/xr/shapes src/templates` — 402 tests pass.

## Per-model summary

| Model | Reference | Before | After | Triangles | Size |
|---|---|---|---|---|---|
| `jack_o_lantern` | "Jack-o'-lantern in Calcata" (Commons) | a plain sphere with boxy cut-outs, one flat orange | 12-rib lathed pumpkin, deeper orange in the grooves, pale ground spot, sunken fluted top, carved eyes/nose/grin as glowing decals with a dark cut rim, a curled fluted stem | 1100 | 35.1 KB |
| `haunted_manor` | Second Empire mansard house photo | a boxy single-colour box house | mansard roof with pedimented dormers, bracketed cornice, brick chimneys, a square tower with its own spire, a veranda with posts and a rail, individually lit/unlit windows with hoods, streaked and mossy siding | 1584 | 83.2 KB |
| `halloween_ghost` | bedsheet ghost costume photos | a smooth cone with two tube arms | a lathed draped shroud with seeded cloth folds and a scalloped dragging hem, two sleeve folds lifting the cloth where the arms push it, oval eye holes and round mouth cut as dark decals with a lighter rim | 1410 | 39.1 KB |
| `halloween_monster` | cathedral gargoyle photos | a lumpy hunched blob with stick wings | crouching gargoyle on a weathered/mossy plinth, haunches and clawed forearms gripping the edge, swept horns, tusks, ember eyes, three-fingered bat wings with a scalloped sagging web (`sheet`) | 2296 | 72.0 KB |
| `spooky_tree` | "There's still life in this old tree" (Commons) | a thin black stick figure | flared buttress-root trunk with ridge bark, lichen and moss, a dark knot-hole decal, two levels of forking limbs and twigs (recursive `_limb`), an iron lantern hanging from a hook with a glowing flame | 1406 | 62.2 KB |
| `gothic_tombstone` | mossy cemetery headstone photos | a flat grey box with a cut-out cross | a lathed grassy mound and stone footing, a leaning lancet-arch stone with rain streaks, lichen patches and moss built from noise, a carved cross and three rows of worn inscription as decals, grass tufts | 882 | 34.8 KB (growing sharper detail cost more vertices than the old box) |
| `witch_cauldron` | cast-iron cauldron photos | a smooth black sphere | a lathed bulging pot with a rust-bloom gradient, rolled lip, cast ears, a bail handle, three splayed legs, a domed glowing-green brew with bubbles | 1100 | 29.7 KB |
| `candle_cluster` | church vigil candle photos | (already lathed, kept, budget retuned) | five lathed tapers with melted lips, wax pools, drips as a per-candle ridge in the lathe profile, a rust-bloom iron dish | 1616 | 51.1 KB |
| `iron_gate` | wrought-iron cemetery gate photo | (already a reasonable gate, refined piers) | rusticated stone piers via `superlathe` with moss/lichen weathering, ball finials, carriage lanterns, two leaves of spear-topped bars with C-scroll decoration, an arched overthrow with a cross | 1864 | 94.1 KB |
| `castle` | Neuschwanstein Castle photos | a toy castle: flat battlements, cone towers, one grey | a rock crag (noise-displaced) with pines, a long gabled slate-roof hall with cross-gables and lit window decals, a tall round keep tower with a flag, three slimmer turrets (one weathered copper), a battlemented gatehouse wall | 2984 | 123.4 KB |
| `wizard_tower` | round brick tower photo | a wobbly cone stack | a tapering brick/stone lathed shaft on a rubble footing, a winding outside staircase, individual lit window boxes, an ivy patch, a corbelled balcony with a rail, a leaning blue slate hat roof with a gold band, a floating orb with motes | 2134 | 72.2 KB |
| `mushroom_house` | fly agaric (*Amanita muscaria*) photos | a plain red dome on a tan cylinder | a lathed bulb-footed stem wall, a domed cap with irregular warts and gills as a lathe profile zone, a round-top plank door and round lit windows as decals, a brick chimney with smoke puffs, moss and two bud mushrooms | 1750 | 56.2 KB |
| `giant_mushroom` | bioluminescent *Mycena* photos | three flat-coloured mushroom balls | a cluster of bell-cap lathed mushrooms (14-rib margin, violet-to-pale-to-glowing-rim gradient, luminous pink gills, two bud caps), speckled moss, drifting motes | 1700 | 47.9 KB |
| `crystal_cluster` | amethyst geode photos | flat-coloured cone spikes | hexagonal-prism crystals with a milky base / deep violet middle / clear point colour zoning, leaning and fanning from a noise-displaced rock, small druse crystals | 602 | 33.1 KB |
| `magic_tree` | old oak root photo | smooth trunk with ball-cluster canopy | buttress-root trunk with ridge bark and moss, a recursive two-level forking crown, ragged noisy leaf clumps (teal/jade/pink, dark inside and below, bright/yellow on top), glowing fruit motes, hanging vines, a glowing knot-hole | 2596 | 62.2 KB |
| `dragon` | Komodo dragon photos | a cartoon lizard with flat triangle wings | a lofted torso/neck/tail with countershaded belly, a long flat snout with tusk-like teeth, brow ridges, swept horns, a spine of bone spikes down neck/back/tail, forelegs and coiled hind legs with clawed toes, half-raised wings (arm + 3 finger bones + a sagging scalloped web via `sheet`) | 1954 | 73.4 KB |
| `glow_flower` | *Campanula rotundifolia* (bluebell) photos | flat cone bells on sticks | three arched stems with paired leaves, nodding five-petal bells with slightly curled tips, a glowing pollen heart, drifting motes, a mossy mound | 1196 | 47.8 KB |

All are within their triangle budgets (checked by `build_halloween.py` / `build_fantasy.py`'s own `ok` / `OVER BUDGET`
report) and the per-file 256 KB guard. None use the reserved marker colours (`#00ff00`, `#0000ff`, `#ff00ff`).

## Size budget

Family total before: 972,600 bytes. After: 1,027,152 bytes (+54,552 bytes, well inside the ±80 KB allowance). The
full `apps/web/public/models/` catalog is 10,657,904 bytes, under the 11 MB cap.

## Seen / not seen

Seen in the running app (`walk-shots.mjs`, `MW_ANGLE=vulkan`, Haunted Hollow and Enchanted Realm store templates, the
demo song, eye-height and close-up poses, night weather only — the demo ran at night by default):
`jack_o_lantern`, `haunted_manor`, `halloween_ghost`, `halloween_monster`, `spooky_tree`, `gothic_tombstone`,
`candle_cluster`, `iron_gate`, `giant_mushroom`, `magic_tree`, `crystal_cluster`, `glow_flower`, `mushroom_house`,
`wizard_tower`.

**Not seen in the running app**: `witch_cauldron`, `castle` and `dragon` did not spawn in the demo song's generated
world (the song/template's object-count and recipe-selection logic did not place them within the walked area) —
their Blender-preview (3q/flank/rear3q, vertex-colour studio light) renders were inspected instead and look correct,
but their in-app lit/shader look at eye height, and their look in day/sunset/rain weather for every model, is
unverified. Re-run the Walk-view check once a song/template places them, across all four weather settings, before
calling the whole family done.

## Files changed

- `scripts/blender/family_shapes.py` (new): shared sculpting helpers.
- `scripts/blender/build_halloween.py`: all 9 models rewritten.
- `scripts/blender/build_fantasy.py`: all 8 models rewritten.
- `apps/web/public/models/*.glb`: the 17 GLBs of both families (same file names).
- `apps/web/public/models/LICENSE.md`: updated rows and a note pointing at this document.
- No change to `apps/web/src/xr/shapes/model-catalog.ts`, templates, shaders or any other family's files.

# Design — 14 base plans

## Model

`engine/base-plan.ts`: `BasePlan` is data, `BASE_PLANS` a table, `planOf(id)` returns `ring` for unknown ids.

| Field | Meaning |
|---|---|
| `keepEvery` | keep every k-th street line (the central one always): bigger blocks, fewer streets |
| `lotWidth` | target lot width in a block, plate units (0 = two lots per side, the town default) |
| `town` | share of the river-bank radius that is built (the rest is farmland) |
| `river` | `{ lobes, amp, radius, width }` of the ring; `lobes` 5 and a large `amp` give a star |
| `land` | defaults for `LandNorm` (a template's own `generators.land` wins) |
| `density` | `BUILT_SHARE` per district |
| `walls` | rings: `{ at, height, thick, towers }`, `at` a share of the town radius, following the river shape |
| `bands` | density and variant mix per band of the plan (inside, between walls, outside) instead of per district only |
| `orient` | `grid` (lots face their street) or `radial` (lots face the centre / keep, in rings) |
| `keep` | `{ r }`: plinth at the centre, no lot inside, first monument spot |

## Plans

| id | Reads as | Town | Streets | Walls | River |
|---|---|---|---|---|---|
| `ring` | Living City base | 1 | all | none | ring |
| `hamlet` | farm village on a river bend | 0.5 | every 5th | none | 2 lobes, wide wobble |
| `districts` | three districts closed by two walls | 0.95 | every 4th | 2 (0.5, 0.95) | thin ring |
| `citadel` | walled capital, keep on a hill | 0.85 | every 3rd | 3 (0.3, 0.6, 0.9) | ring |
| `bastion` | star fort | 0.8 | every 4th | 1 (0.9, 5 lobes) | 5 lobes moat |
| `island` | town in a lake | 0.78 | every 3rd | none | wide ring (river 3, outer 1.35) |

## As built

- `buildCity(..., planId)` (`engine/city.ts`): the ring plan is byte-identical to the base (tested). A plan thins `lines`/`linesX`, cuts blocks by `lotWidth`, reads `bands` for the built share and the variant table, turns `radial` lots toward the centre (and drops their `plot`/`gate`, so no axis-aligned fence), skips lots on a wall or in the keep, and puts the keep first in `monuments` (key -1). `City` gained `plan`, `built`, `walls`, `keep`; `wallRadius`, `onStreet` are exported.
- Ground: `shapes/wall-geometry.ts` (walls, gate towers, keep plinth) and `shapes/farm-geometry.ts` (fields) add to the one ground mesh. Triangles: citadel walls about 10 000, hamlet fields under 3 000. A gate is a gap wherever `onStreet(.., 0.2)`; the streets of a plan keep every k-th line, so a wall has about 3 to 6 gates a side.
- Deviations: streets stay on the axis-aligned grid (traffic, lamps, metro, bridges and the walk map all read it), so a plan changes which streets exist, not their direction; "radial" is the orientation of the houses, not of the streets. The river is still a ring (its shape changes), so a plan has no river through the town. The editor shows the plan as a select with a hint, not a preview picture.
- Not seen in the browser or on a Quest: only a top view drawn from `buildCity` (lots, streets, walls, river) was checked.
- Featured templates: ids `...00a` to `...00e`, copies of the village without its zoo, with their own palette and `generators.plan`.

## As built (phase 2: 3D miniature carousel)

- `xr/miniature/miniature-scene.ts` (`buildMiniature(template, plan?)`, pure): ground (with walls and fields), water, mountains (`buildTerritory`) and a rotated house per lot (up to 1 500, about 24 triangles each), colours from the palette; a world without a town is a round plate with rocks. `orbit-state.ts` is the pure camera (turn, zoom, limits: never under the ground); `miniature-stage.ts` is the WebGL class (one canvas, basic vertex-coloured materials, pointer, pinch, wheel and key handlers, no picking).
- `features/world-view`: `WorldMiniature` (WebGL check, fallback note, reduced motion) and `MiniatureCarousel` (previous / next, dots, caption, an `actions` slot), both exported from the barrel. The carousel loads the miniature with `next/dynamic` so the light pages (`/templates`) do not carry three.js; `make bundle-check` passes.
- Users: the editor's plan picker (six plans drawn with the draft's own palette; "Use this ground plan" applies the shown one; the miniature is rebuilt only when name, palette, land, roads or terrain change) and the store (`TemplateCarousel` above the gallery, with the same use and edit-copy links).
- Not done: thumbnails in the player's template picker (2D and VR) still use the stored image; the miniature has no houses of the template's own recipes (boxes with roofs, not the authored models); nothing seen in a browser, on a phone or on a Quest.

## As built (phase 3: two choices, the world and the plan)

- Semantics: a plan chosen at play time replaces only `generators.plan` of the chosen world (`withPlan` in `engine/base-plan.ts`: `null` = the world's own, `ring` = the plain base, which is explicit and differs from "own" when the world has a plan). The plan stays when the world changes in the picker; "the world's own plan" is always the first item of the plan carousel.
- State: `useTemplateChoice(templates, preferredId, preferredPlan)` returns `plan` and `selectPlan`; `template` is the base world with the plan applied, so every consumer (scene, director layout, VR picker) sees one template. `useAiTemplateChoice` takes `store.requestedPlan` (`?plan=`).
- UI: `WorldPlanPicker` (`features/world-view`) = two `MiniatureCarousel`s (worlds; plans drawn with the chosen world), used by `/choose/<song>` and by the player's `TemplatePickerDialog` ("Apply and play again" applies both). The store gallery carousel (phase 2) chooses a world only and plays with its own plan; the editor carousel sets a template's default plan.
- URL and playlist: `?plan=<id>` on `/play/demo` and `/play/<id>` (invalid ids ignored), `PlaylistEntry.planRef`, `PLAY_PATH(project, template, plan)`.
- Not done: the VR panel picker still lists worlds only (no plan choice); not seen in a browser or on a Quest.

## As built (phase 4: list and walls)

- `MiniatureCarousel` takes `list`: the 3D preview with previous / next on the left, a scrolling vertical list of every item on the right (the current one highlighted and kept in view). `WorldPlanPicker` uses it for both choices and stacks them; the dots remain for the plain carousel.
- Citadel walls are 1.4 / 1.9 / 2.5 plate units high (houses are about 0.3 to 1), thick 0.22 / 0.28 / 0.36, towers further apart; same segment counts, so the triangle budget is unchanged.


## As built (phase 7: free roads)

- `BasePlan.paths` (`PathSpec`: rings as shares of the built radius, spokes, lanes, spiral, wobble) and `BasePlan.free`. `buildPaths` gives `RoadPath` polylines; `nearestPath` measures from the road edge. A free plan sets `City.streets = []` and draws no blocks: only the roads. Non-free plans (hamlet, island) keep the grid and add a lane or a shore road.
- Walls: `onStreet` also tests the paths, so a wall has a gate where a road crosses. A metro line (grid plans only) through a wall taller than the train runs through a stone tunnel (`tunnels` in `wall-geometry.ts`).
- Life on free roads (7.3): `lampSpots` also walks every path (a lamp every ~1.1 m, alternating kerbs); traffic (`traffic.ts` `ringRoutes`) circles each ring road in a right-hand lane, bicycles nearer the kerb, no signals; `walk-map.ts` draws the paths; lots of a free plan are inset only 0.04 from the old grid lines, so no empty cross remains. Still missing: metro and cable car (axis-aligned rail boxes), roadside furniture and traffic lights; houses are boxes.

## As built (circular plan fixes: vehicle follow, nothing on a road, walk start)

- Follow / "See my vehicle": a street car is drawn only once a car note has landed on its slot (`crowd.ts`), while the ride route of the car exists from the start, so the halo and the follow camera could point at an empty road. The roadster of `ride-cockpit.ts` is now drawn at the current car route's pose in every view (`world-host.ts` `updateRideCockpit`); the street car at the same place is skipped (`ride-car.ts`). The route pose is the traffic pose of the same slot (`free-traffic.test.ts`).
- Nothing on a road: the shared test is `onStreet(city, x, z, radius)` (grid streets and `city.paths`). Lots, garden spots, monuments and roadside spots are dropped when nearer to a path than `LOT_ROAD_CLEAR` / `GARDEN_ROAD_CLEAR` / `MONUMENT_ROAD_CLEAR` / `ROADSIDE_ROAD_CLEAR` (half the widest footprint of the class, `TOWN_MAX_FOOTPRINT`); the lot test also runs after its slide. Objects that take no town spot (recipes without a town class: stalls, wells…) are pushed off the streets by `settleOffStreets` in `spawn-plan.ts` (fixed 16 directions, pure). A free plan no longer gets lamps or signals on its invisible grid; a lamp of one road is dropped when it falls on another road.
- Walk: `groundHeightAt` includes the keep plinth (`KEEP_PLINTH_STEPS`, shared with the ground mesh), so the eye climbs it instead of sinking; the walk starts on the road nearest the usual start (`walkStartZ`), not inside a house or a fountain.
- Tests: `road-paths.test.ts` (clearances, walk start), `off-street.test.ts` (every plan, two seeds), `free-traffic.test.ts` (route pose = drawn car), `ground-height.test.ts`.
- Not done: hand-placed objects (`layout.placed`) keep the exact place the creator chose; the walker still passes through walls; the car waits at its first place before the town front reaches its road.

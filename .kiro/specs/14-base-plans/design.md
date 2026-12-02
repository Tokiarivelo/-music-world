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

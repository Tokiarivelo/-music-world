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
| `island` | town in a lake | 0.55 | every 3rd | none | wide ring (river 3, outer 1.35) |

## As built

(filled phase by phase)

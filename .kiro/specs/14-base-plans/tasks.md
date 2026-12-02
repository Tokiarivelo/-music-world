# Tasks — 14 base plans

One task = one commit (`14-base-plans: <n> <summary>`). One phase = one branch, one PR merged to `main`.

## Phase 1 — Plans (`phase-L01-base-plans`)

- [x] 1.1 `engine/base-plan.ts` table and `buildCity` reading a plan: street thinning, lot width, built share per band, orientation (grid / radial), tall variants near the keep, river shape, town share; tests (ring unchanged, every plan valid, placement differs per plan)
  - _Requirements: 1, 2, 6, 10_
- [x] 1.2 Walls with gates and a keep in the `City`; geometry in the ground mesh; tests
  - _Requirements: 3, 5, 9_
- [x] 1.3 Farmland band between town and river in the ground geometry; tests
  - _Requirements: 4, 9_
- [x] 1.4 Schema `generators.plan` (pydantic enum, `make schemas`, zod), `cityOf` reads it; contract test
  - _Requirements: 1, 7_
- [x] 1.5 Editor: plan picker in the generators panel (preview, i18n en/fr/mg)
  - _Requirements: 7_
- [x] 1.6 Featured templates: one per plan (`hamlet`, `districts`, `citadel`, `bastion`, `island`), notes-build-world and budget tests
  - _Requirements: 8_
- [x] 1.7 Docs (`PROJECT.md`, design.md as built, world-base skill), handoff, tick, PR merged

## Phase 2 — 3D miniature carousel (`phase-L02-plan-carousel`)

- [x] 2.1 Pure `buildMiniature(template, plan?)`: ground (walls, fields), water, mountains and houses on every lot, vertex colours from the palette; tests (every plan, budget, fallback for a world without a town)
  - _Requirements: 11_
- [x] 2.2 `MiniatureStage` (orbit and zoom only, damping, auto-turn, resize, dispose) and the `WorldMiniature` component with the WebGL fallback; tests
  - _Requirements: 11, 12_
- [x] 2.3 `MiniatureCarousel` (previous / next, dots, keyboard, one canvas, labels, i18n en/fr/mg); tests
  - _Requirements: 11, 12_
- [x] 2.4 Editor: the ground plan picker becomes a carousel of the six plans, drawn with the template's own palette and recipes
  - _Requirements: 11_
- [x] 2.5 Store: a carousel of 3D miniatures of the published templates above the gallery, "Use this template" under the current one
  - _Requirements: 11_
- [x] 2.6 Docs, handoff, tick, PR merged

## Phase 3 — Two choices: the world, then the plan (`phase-L03-template-and-plan`)

- [x] 3.1 `withPlan(template, plan)`; the template choice state carries a plan (null = the world's own); the player's picker shows two carousels (worlds, plans drawn with the chosen world)
  - _Requirements: 13_
- [x] 3.2 `?plan=<id>` on the play pages and `planRef` in the playlist, kept through replay; invalid ids ignored
  - _Requirements: 13_
- [x] 3.3 `/choose/<song>`: the same two carousels, "Play" carries both
  - _Requirements: 13_
- [x] 3.4 Docs, handoff, tick, PR merged

## Phase 4: long lists and tall walls

- [x] 4.1 The picker's carousels get a vertical list on the right (every item one click away, scrolls when long); dots stay for the plain carousel
- [x] 4.2 Citadel walls several times the height of a house (reference: the three walls of Paradis), the outer wall the tallest

## Phase 5: address parameters and transit under a plan

- [x] 5.1 The player's picker writes `?template=` and `?plan=` into the address when applied (`features/player/lib/choice-url.ts`)
- [x] 5.2 Metro trains floating above the track: the loop index `k` shadowed the city transit scale in `transit-view.ts`, so the cars got a height and size of 0, 1 and 2 times; renamed to `part`

## Phase 6: metro tunnels

- [x] 6.1 Where a metro line crosses a plan wall the wall closes over the track (stone lintel above the train, dark mouths, street open below): `tunnels` in `wall-geometry.ts`, lines passed by `CityView` for literal cities

## Phase 7: free roads (circular, spiral, winding) and three more plans

- [x] 7.1 `engine/road-paths.ts`: ring roads, spokes, winding lanes and a spiral as polylines (pure, seeded); `City.paths`, `City.free`; lots keep clear of a road and line up with the nearest one on a `path` plan; walls open a gate where a road crosses
- [x] 7.2 Ground ribbons for the free roads; plans without a grid (`free`): citadel (circular roads in each compartment, avenues through a gate in every wall), bastion, and three new plans: `wheel`, `organic`, `spiral`; schema, picker and editor names in en/fr/mg
- [x] 7.3 Life on free roads: lamps every ~1.1 m along each road, cars and bicycles circling the ring roads (right-hand lane), roads on the walk map, no empty cross where the old grid lines ran (lots tile right up to them); the spiral plan gets an outer ring. Not done: metro and cable car (rails are axis-aligned boxes; a free plan has none), houses stay boxes
- [x] 7.4 Metro loop on free plans: `metroLoop(city)` (`engine/transit.ts`) follows the middle ring road with 4 stations and 3 trains that stop at each; polyline ribbons for deck, parapets, rails, pillars and stations (`shapes/transit-geometry.ts`), cars that follow the curve (`views/transit-view.ts`); seen in the browser from a landing at the ring (viaduct, pillars, a train on the bend)

## Phase 8: what is left of the plans (continue here; context in `docs/plans-next-steps.md`)

- [x] 8.1 (wheel and bastion seen in headless Chromium during play: rings, spokes, gates, loop viaduct, towers; organic and spiral load clean) By-eye check of the other free plans in the walk view (wheel, organic, spiral, bastion): ground, walls, gates, houses, lamps, metro loop; fix what is wrong (the citadel was checked in phase L10)
- [x] 8.2 (seen: wall rings with gate towers, plinth, loop viaduct with blue trains from the walls; the keep is a spire built by the music) Citadel close-up: the gates where a road crosses a wall, the keep on its plinth (a monument built by the music, bare before the first notes), the stations of the metro loop up close
- [x] 8.3 (cars now also go out and back along every spoke; a signal of four heads at every ring × spoke crossing, `pathCrossings` in `road-paths.ts`, `freeRoutes` in `traffic.ts`, `free-traffic.test.ts`) Crossing rule for free roads: cars slow or stop where two paths cross (any angle), then traffic lights at those crossings driven by the same rule (`engine/traffic.ts`, `City.lights`); until then no lights on free roads
- [x] 8.4 (done without a new street model: the free-road system draws winding lanes and rings over the grid, hamlet now 6 lanes + a ring, island 2 rings + 4 lanes; lots keep clear, lamps follow) Slightly curved streets on the grid plans (hamlet, island): needs a street model that is not axis-aligned (lots, blocks, `onStreet`, bridges, traffic, walk map); design first, then implement behind the plan flag
- [x] 8.5 Metro tunnels under walls for the loop line when a ring crosses a wall: `loopTunnels` in `wall-geometry.ts` (lintel turned to the crossing segment, dark mouths), fed by `CityView` through `buildCityGeometry(…, loops)`; the citadel ring lies between walls so it draws none there
- [x] 8.6 Walk ground and unbuilt bridges: `groundHeightAt(city, x, z, built)` ignores the k-th of N bridges until `bridgeBuilt` reaches (k+1)/N (the host passes it); the viaduct and ramps stay unwalkable by design (the walker passes under the metro)
- [x] 8.7 (worlds on a plan use the authored brownstone, townhouse row and loft for house, villa and warehouse: `PLAN_BUILDING_MODELS`; the pagoda stays procedural; no new asset) Houses that are not boxes (Blender models, skill `blender-3d-models`)
- [x] 8.8 Explore / City views washed out pale: it was the fog. The fog reach used `VIEW_SCALE` but the camera pose is mapped with `VIEW_SCALE × wide` (`viewDistanceScale` in `scale.ts`), so on a wide town the camera sat beyond `fog.far`; fixed in `navigation-system.ts`, seen clear
- [ ] 8.9 Human: Quest check of the plan templates, the loop, the walk ground, and the perf budget

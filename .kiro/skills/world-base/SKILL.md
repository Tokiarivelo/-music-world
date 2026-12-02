---
name: world-base
description: The one base every Music World template stands on (land, sea, air, sky, space), and how a template builds its own objects on top of it. Use before creating or restyling any template, when a world shows a square slab, objects scattered on a plate, objects of the wrong size (a ghost taller than a house), or when a template "does its own thing" compared with Living City. Invoke automatically when this applies, without being asked, whatever the agent.
---

# World base

Living City is the reference: a wide world with no visible edge, objects built **from the centre outwards** on ready-made
spots, one scale for everything, one timing. Every template uses that same base; a template only decides *which objects*
stand on it and *how they look* (palette, recipes, models). Never add a template-specific placement path.

## The base (engine, do not fork per template)

| Part | Where | Rule |
|---|---|---|
| World size | `engine/city.ts` `worldSpan` | Town and city 6x the plate (`CITY_SPAN`, capped at 84 m), reef / open world 2x; the table-top view frames the middle 4 plates (`DIORAMA_FRAME_SPAN`) and the rest runs on past the frame; horizon trees are the lit authored models, placed from the world edge outward (`horizon-view.ts`); lakes are bridged wherever the asphalt touches them. Everything is placed, drawn and walked inside `worldSize`. |
| Spots | `engine/city.ts` (lots, gardens, monuments, streets), `engine/world-plan.ts` (`reefOf`, patches) | Ranked from the centre outwards: the music builds the world. |
| Kind class | `engine/town.ts` | A recipe is a `building` (lot), `garden` (garden spot) or `monument` (park); anything else keeps its own motion. |
| Open worlds | `engine/town.ts` `groundedKindsOf` + `world-plan.ts` `openReefOf` | A template with no town and no reef (sky, space, air) lays its objects in patches over the whole world. A kind that has a `zones` entry stays in its zone. |
| Size | `town.ts` `TOWN_RECIPE_SCALE`, `TOWN_MAX_FOOTPRINT`, `TOWN_CELLS`, `TOWN_GARDEN_GROW` | One factor for **every** recipe of a town, so relative sizes written in the recipes survive. A town has 2 lots per block side (0.8 m, twice a literal city's) and its built-in trees and bushes are twice as big. Too small on screen: raise `TOWN_RECIPE_SCALE` and `TOWN_CELLS` lot width together (a house must fit its lot). Living City (a literal city) is the unchanged reference. |
| Height | `environment-view.ts`, `horizon-view.ts` | Without a plate the ground of the environment rises to the height of the table-top world (`DIORAMA_POSITION.y`), and the horizon objects stand on it: nothing floats above the ground. The table-top camera stops where the world fills about 85 % of the width (`NAV_FIT_WORLD_WIDTH / aspect`, at most `NAV_DISTANCE_MAX_M`). The world is a disc (lots, lights and lakes inside `half`), not a square. |
| Edge | `territory-geometry.ts`, `city-view.ts` | A world never ends in a cut disc: a ring of mountains (sand dunes in a warm palette) with pines on the slopes closes it, the main streets run on through passes to the horizon (`exitsOf`), with a river and bridge, road posts, direction plaques and a "SAFE TRAVELS" / "WELCOME" sign at the gate. Not on the default plate. |
| Plan | `engine/base-plan.ts`, `generators.plan` | The shape of the ground a template stands on: `ring` (default), `hamlet`, `districts`, `citadel`, `bastion`, `island`. It thins the streets, sets the built share and the placement per band, the house orientation (grid or radial), the river shape, walls with gates, farmland and a keep. Lots, gardens, monuments and roadside spots are always cut from the plan, never from the ring grid: add a plan, do not fork `buildCity`. A new plan needs a `BASE_PLANS` entry, the pydantic `PlanId`, `make schemas`, i18n keys and a featured template. |
| Staff | `xr/views/ring-staff.ts`, `staff-view.ts` | Every template but the default plate draws the staff as a ring round the growing world (`cityFront`): notes travel round it to the playhead and leave one by one to build the world; in the last seconds the lines rise above the mountains and break up into fluorescent fireflies that scatter over the world. The default plate keeps its diagonal staff. In the aurora mode the notes hang on the horizon rings as neon sparks with orbiting sparks. |
| Street furniture | `engine/city.ts` (`roadside`), `engine/town.ts`, `stock-recipes.ts` | Billboards and signs (`recipe:billboard`, `recipe:road_sign`, `recipe:street_sign`) are class `roadside`: they stand on the sidewalk, front toward the road, ranked from the centre out like lots and gardens. Add a new piece by classing its recipe in `TOWN_RECIPE_CLASS`. |
| Object catalog | `template-editor/lib/object-catalog.ts` | The editor lists every object of the project (built-in shapes, stock recipes, authored models) and adds it to a template at the start (scenery) or by the notes (a rule before the catch-all). A new authored model needs only its entry in `MODELS`: it shows up in the catalog by itself. |
| Ground | `engine/town.ts` `templateKeepsPlate`, `xr/views/terrain-view.ts`, `horizon-view.ts`, `environment-view.ts` | No plate (it read as a draughts board): the world stands on the ground of its environment, which runs to the horizon, with the hills and the horizon objects (trees, props) starting where the world ends. Only the default `neon-nocturne` keeps its plate (reference image). Never add a ground mesh of your own: a big flat square under the world showed as a rectangle in Living City. |
| Timing | template `staff` | `lookahead` 5.0, `fallDuration` 1.2, `path: diagonal_curve` (Living City). Do not use 0.45 or 1.5. |

## Choosing the domain

| World | Environment | What stands on the base |
|---|---|---|
| Land (village, city, haunted, realm) | `land` | Classed recipes: buildings on lots, trees and props in gardens, monuments in parks. Streets, lakes and lights come with the town base. |
| Sea | `underwater` | Seabed life in patches (`BENTHIC_THEME`), swimmers above. |
| Sky, air, space | `land` (the schema has only `land` and `underwater`) | Floating objects (islands, planets, balloons) with no `zones` entry: laid out in patches. Flyers (clouds, planes, dragons) keep their motion. |

A new environment value (`sky`, `space`) is a schema change (`music_world/schemas/template.py`, then `make schemas`) and
a colour set in `xr/palette.ts` and `environment-view.ts`; do it only when the sky or space look needs it.

## Adding a template (checklist)

1. Start from the nearest sibling in `apps/api/music_world/templates/infrastructure/featured/`, not from scratch.
2. Class each building / prop recipe in `engine/town.ts` `TOWN_RECIPE_CLASS` (land towns). A recipe that flies or walks by itself goes in `NOT_GROUNDED`.
3. Write real relative sizes in the recipes: `footprint` and `heightScale` of a ghost smaller than a house, a tower taller than a cottage. The base scales them all alike.
4. `staff`: copy Living City (`lookahead` 5.0, `fallDuration` 1.2). `terrain.size` 14, `budget.instancesPerKind` 1000-2000.
5. No `zones` for classed kinds (lots decide); `zones` only for kinds you want in a fixed corner.
6. Mappings: pitch picks the building, stem picks the prop; end with a catch-all. **The notes build the town, one object at a time, as in Living City**: `scenery` holds only the living background (trees, conifers, bushes, clouds, a few cars or planes), never a house, a monument, a prop or a creature. Every recipe of the template (houses, windmills, benches, fountains, stalls, fences, hedges, planters, gates) needs a rule that spawns it, put **before the wide pitch rules** (a pitch range that covers every note hides every rule after it: props on `stem: other`, split by velocity and pitch; keep houses the most frequent). `src/templates/default/notes-build-world.test.ts` fails when a recipe is unreachable. A template that starts with its houses already standing is wrong.
7. Check: tsc, `pnpm -C apps/web exec vitest run src/engine src/templates src/xr`, then a screenshot at `/play/demo?template=<store id>` after 20 s of playing, and Walk view shots among the objects (`MW_ANGLE=vulkan node apps/web/scripts/walk-shots.mjs <url> <prefix> 25 '<poses>'`, checklist `blender-3d-models` § 4b); fix from what the shots show.

## Town furniture and variety

- Authored props (`scripts/blender/build_town_props.py`, `make town-props`): park bench, stone fountain, market stall, picket fence, boxwood hedge, flower planter. Class in `TOWN_RECIPE_CLASS`: bench, stall and planter `roadside`, fountain `monument`, fence and hedge `garden`. Models show in polished templates only.
- A town uses only a share of its lots (`USED_SHARE` in `spawn-plan.ts`), so houses never stand wall to wall; houses and monuments each get their own facade tone (`varyHouse`, `structure-view.ts`), and the windmill sails turn (`SWIM_MODES` `spin`).
- Street lanterns (`views/street-lamps.ts`) stand in every town; the fireflies, fairy lights and particles are spread over the whole disc, never a square.
- A touched object blinks in rainbow colours for 2.6 s; walls and roofs of buildings never flicker with the beat (only glass reflects it).

## Look checklist (what a reviewer must see)

- [ ] No plate, no square slab, no extra rectangle under the world: ground, hills and trees reach the horizon.
- [ ] The first frame already shows the template's own colours (the play page waits for a `?template=` store template, `useAiTemplateChoice.ready`), never the default look first.
- [ ] Objects appear from the centre outwards, on spots (lots, gardens, patches), never on a regular grid of a plate.
- [ ] Nothing out of scale: the biggest creature is not taller than the biggest building of the same world, no object is smaller than a lamp post.
- [ ] Colours come from the palette roles; the ground, the sky and the objects belong together (no black blobs, no neon on a daylight village).
- [ ] Notes fall in the same time and curve as in Living City.
- [ ] At t = 0 the world holds only vegetation and clouds: every house, prop and creature appears when a note builds it.
- [ ] Houses differ in colour and shape, none touch their neighbour, no two windmills side by side.
- [ ] Up close in the Walk view: no grain, shimmer or paper-like glass; walls and plants have surface detail (`blender-3d-models` § 0a, § 5c).

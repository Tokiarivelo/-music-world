# Base plans: next steps (spec 14, phase 8)

Resume line for a new session:

```text
Read docs/plans-next-steps.md and .kiro/specs/14-base-plans/tasks.md phase 8, then take the first unticked task.
```

State on `main` (PR #92 and #93 merged): spec 14 phases 1–7 done. Free plans (citadel, bastion, wheel, organic, spiral)
have roads as polylines (`engine/road-paths.ts`), land under them, lamps, ring traffic, a metro loop, tall walls.

## What was done in the last sessions (so it is not redone)

- Black rocks and flowers fixed (`meadow-decor.ts`: `vertexColors` needs a `color` attribute).
- Walk eye follows bridge decks (`engine/ground-height.ts`, `nav.setGroundHeight`, eased lift).
- Free plans get a grass disc (`groundDisc` in `city-geometry.ts`); the dome's meadow river is not added to worlds
  with a town (`environment-view.ts`); the walk starts south of the keep plinth (`WalkBounds.startDz`).
- Citadel walls 2.2 / 3 / 4. Metro loop: `metroLoop`, `loopFrame`, `loopTrainAt` in `engine/transit.ts`; ribbons in
  `shapes/transit-geometry.ts`; trains in `views/transit-view.ts`.

## Remaining work (same ids as `tasks.md` phase 8)

| Id | Task | Notes |
|---|---|---|
| 8.1 | Walk-view check of wheel, organic, spiral, bastion | Recipe below. Fix what is wrong. |
| 8.2 | Citadel close-up: gates, keep, metro stations | Gates open where a road crosses a wall (`wallSegments`, `onStreet`). |
| 8.3 | Crossing rule on free roads, then traffic lights | Grid lights are tied to traffic (`traffic.ts`, `City.lights`, `signalPhase`). Decorative lights would lie: do the rule first. |
| 8.4 | Slightly curved streets on grid plans (hamlet, island) | Everything assumes axis-aligned streets: `streetGrid`, blocks, lots, `onStreet`, bridges, traffic, walk map. Design first. |
| 8.5 | Loop metro tunnels under walls | `tunnels` in `wall-geometry.ts` takes `RailLine` (axis) only; the loop is a `LoopLine`. Not needed on the citadel (ring lies between walls). |
| 8.6 | Walk ground: viaduct, ramps, unbuilt bridges | `groundHeightAt` uses `city.bridges` only and ignores the reveal (bridges are built by the notes). |
| 8.7 | Non-box houses | Blender models (skill `blender-3d-models`), can wait. |
| 8.8 | Pale Explore / City views after Play | Seen in headless Chromium + SwiftShader; may be fog or exposure; not seen in the walk view. |
| 8.9 | Quest check (human) | Plans, loop, walk ground, perf. |

## How to look at a plan in a browser (headless, no GPU)

- A Next dev server is usually already running on port 3001 (`ss -ltnp | grep 3001`); else `pnpm -C apps/web exec next dev -p 3125`.
- Playwright Chromium: `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`, args `--use-angle=swiftshader
  --enable-unsafe-swiftshader --ignore-gpu-blocklist`; `playwright-core` is in `apps/web/node_modules`
  (see `apps/web/scripts/play-layout.mjs` for the launch code).
- URL: `/play/demo?plan=<citadel|wheel|organic|spiral|bastion|island|hamlet|districts>`. Click `Skip` (tour), then
  `Play`. **Walk is already on at load; the Walk button toggles it off, do not click it.**
- Dev hooks (development only): `globalThis.__mwWorld` (IWSDK world, `.scene`) and `globalThis.__mwNav` (navigation
  controller: `landAt(x, z)` in world metres, the anchor centre is (0, -35), `walkPose`, `mode`).
- Software rendering runs at about 1 fps: held keys barely move the walker. Use `__mwNav.landAt(x, z)` to put the
  camera near something (the metro ring of the citadel is at about 134 m from the centre), then wait 6 s and shoot.
- Find what draws something odd by hiding scene nodes one at a time and counting dark pixels (worked for the black
  rocks: `scene.traverse`, set `visible = false`, screenshot a crop, compare).
- Never click the song progress bar blindly; the world is built by the notes, so wait for the song (about 57 s) before
  judging walls, bridges or the metro.

## Pitfalls met

- `pkill -f` on a pattern that matches the shell kills the shell: stop background jobs by id.
- Property tests (`spawn-plan.test.ts`, `world-state.property.test.ts`) can time out when the machine is loaded
  (dev server and a browser running); rerun them alone before concluding they fail.
- A `MeshBasicMaterial` with `vertexColors: true` draws black on a geometry without a `color` attribute.

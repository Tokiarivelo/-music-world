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

Done in phase L13: 8.1, 8.2 (plans seen in the browser), 8.5 (`loopTunnels`), 8.6 (unbuilt bridges), 8.8 (the pale
views were the fog: `viewDistanceScale` in `scale.ts`).

| Id | Task | Notes |
|---|---|---|
| 8.3 | Crossing rule on free roads, then traffic lights | No vehicle runs on the spokes, so nothing crosses: open question 18. |
| 8.4 | Slightly curved streets on grid plans (hamlet, island) | Open question 19; design first. |
| 8.7 | Non-box houses | Blender models (skill `blender-3d-models`); open question 20. |
| 8.9 | Quest check (human) | Plans, loop, walk ground, loop tunnels, fog in Explore/City, perf. |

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
- The song ends after about 57 s and the world resets: take every shot within ~50 s of Play (a script that waits 40 s, then
  shoots at 4.5 s steps works). For Explore/City views wait for the end, click Explore, then City.
- Never click the song progress bar blindly; the world is built by the notes, so wait for the song (about 57 s) before
  judging walls, bridges or the metro.

## Pitfalls met

- `pkill -f` on a pattern that matches the shell kills the shell: stop background jobs by id.
- Property tests (`spawn-plan.test.ts`, `world-state.property.test.ts`) can time out when the machine is loaded
  (dev server and a browser running); rerun them alone before concluding they fail.
- A `MeshBasicMaterial` with `vertexColors: true` draws black on a geometry without a `color` attribute.

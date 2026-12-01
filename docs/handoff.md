# Handoff

> **Date:** 2026-12-01 · **Last updated by:** Claude Code (New York Skyline: avenues, land scale, drop tower)
> **Format:** 6 fixed sections, **150 lines max**, rewritten at each handoff (see `.kiro/steering/handoff.md`).
> Previous sessions: `docs/handoff-archive/<YYYY-MM>.md` (not read by default).

Resume line for a new session or agent:

```text
Read docs/handoff.md and continue with the next actions.
```

## 1. Repository state

- Branch `phase-J3-landmarks` (from `main`, J2 merged as PR #72). J3: landmark bridges (`BridgeStyle` in `engine/city.ts`, `shapes/landmark-geometry.ts`: Golden Gate suspension, Tower Bridge; the two longest city bridges), elevated metro lines A/B with 2 trains each and stations, a cable car on pylons (`engine/transit.ts`, `shapes/transit-geometry.ts`, `views/transit-view.ts`; metro only in a literal city, cable car in any town or city). Rolling stock are authored Blender models (`scripts/blender/build_transit.py`: `metro_head`, `metro_car`, `cable_cabin`, read from reference photos in `docs/reference/transit`, git-ignored); viaduct has sleepers, rails, third rail, platforms. Seen in the browser (walk view): the blue-silver train and the track on the viaduct, cable car pylon in the distance; bridges, stations up close and the cabin not yet seen. River and bridges (J3): the river is a ring round the town (`River` in `engine/city.ts`, analytic, `BEACH_WIDTH` 1.5 beaches with rocks, pebbles, foam, dune grass, parasols in `shapes/city-geometry.ts`); `City.limit` keeps lots, lights and traffic inside it; only the four central streets cross it (one bridge each, `BridgeTheme` by template: city = Golden Gate / Tower Bridge, village = stone and timber, haunted hollow = fortified Valentre style, enchanted realm = covered timber), every other street is cut at the beach (`Bridge.closed`). Bridges: `shapes/bridge-geometry.ts` (drawn `BRIDGE_VSCALE` 2.2 taller, `BRIDGE_WSCALE` 2.1 wider; towers re-proportioned to the real bridges with `enlarge()` in `bridge-geometry.ts`: bridge proportions are a `BridgeSpec` (`bridgeSpecOf(streetHalf, UrbanNorm.bridge)` in `engine/city.ts`, `City.bridgeSpec`): 1 = plain town model, growing with the street scale up to Manhattan (Tower Bridge towers x5 along, x3 across, x3 up; pylons x2.6 with a deep truss), overridable per template; the city reveal front goes on to `City.reach` so the river and bridges beyond the plate are not cut; colours from the photos (Portland stone, turquoise, International Orange); offline check: vertex-colour PLY of one bridge rendered with Blender Workbench; photos `docs/reference/bridges/tower-bridge.jpg`, `golden-gate-deck.jpg`; NY river x5.5, mountains pushed back x1.35), procedural surfaces in `shapes/bridge-material.ts` (stone blocks, boards, cobbles, asphalt, steel, shingles), built by the notes piece by piece (`engine/bridges.ts`, a growing draw range). Reference photos in `docs/reference/bridges` (git-ignored). The Quest triangle/draw-call budget is suspended in `tech.md` by the owner until restored. Not seen in the app up close (only in an offline render): bridges in place, beaches, foam. Older: J2 (`phase-J2-town-variety-zoo`). To check by eye (nothing seen on screen or on a Quest yet): plot fences, the zoo, bridge arch, landing position, auto explore/walk switch.
- Previous: `phase-J1-judges-checklist` merged into `main`. Push with gh credentials:
  `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin <branch>`.
- Fixes:
  - Town layout & collision resolution (`engine/city.ts`): restored `TOWN_BLOCK_PITCH = 2.1` providing 1,398 lots (769 building spots) with 0.50m setback from asphalt lanes; roadside spots placed at back of sidewalk with >=0.28m clearance from street lamps and >=0.35m from traffic lights.
  - Village template object variety & balance (`rustic-village.json`): balanced mapping rules so all 11 recipes spawn in natural village proportions (439 cottages, 54 taverns, 57 chapels, 24 windmills, 46 wells, 12 stone fountains, 18 market stalls, 147 flower planters, 116 benches, 119 picket fences, 50 hedges); 0 collisions across all 4 town classes (building, garden, monument, roadside).
  - Town prop scaling & sizing (`model-catalog.ts`, `structure-view.ts`): realistic human scale for benches (0.24), planters (0.16) and stalls (0.32) with fixed vertical scaling against note velocity stretch.
  - WebGL context handling: user-friendly error banner with reload button in `WorldCanvas.tsx`, and `webglcontextlost` handling in `world-host.ts`. `object-stage.ts` no longer calls `forceContextLoss()` on dispose (it broke the re-mount on the same canvas: `getContext` returned null in the object editor).
- J2 (Claude Code):
  - Navigation: zoom in explore to 0.08 m, auto walk below 0.14 m, zoom out in walk takes off; landing keeps the explore yaw and tilt; houses keep their lot size in walk (no x1.8 over the streets).
  - Town: plots cut at different widths per block, neighbours never the same model, house colours/sizes vary per instance (tint applied after the natural blend), houses no longer collide (`TOWN_MAX_FOOTPRINT.building` 0.58), one monument per town park.
  - Plot fences (`lot-fences.ts`, `lotFence` in `city.ts`): a rail/picket/stone/hedge boundary round the whole plot of a built house, gate on the street side; the loose fence recipes were removed from `rustic-village.json`. New models: `village_gate`, `rail_fence`, `stone_wall` (`build_town_props.py`).
  - Zoo (`engine/zoo.ts`, `zoo-view.ts`, `build_zoo.py`): one whole block of the village, built and animated by the notes (gate on note 1, animals on their own stem, hop on its notes). Models: zoo_gate, elephant, giraffe, zebra, lion.
  - Bridges are arches (`bridgeDeckY` in `city.ts`), traffic follows the arch.
  - Open: no walk collision with fences, zoo walls or animals; fences about 3.5k triangles per plot (48 max), not measured on Quest.
- Checks: all 48 vitest test files (396 tests passed), API pytest (`test_rustic_village_template.py`), tsc and eslint clean.

## 2. Last session (2026-12-01, Claude Code, `phase-J3-landmarks`, New York Skyline)

- Ten authored Blender buildings from the reference photos plus the Statue of Liberty (`scripts/blender/build_city.py`); template `new-york-skyline` (`featured/new-york-skyline.json`, test `templates/default/new-york-skyline.test.ts`).
- Own glass/window material for authored buildings (`authoredBuildingMaterial` in `city-materials.ts`); real-scale footprints and heights (`AUTHORED_BUILDING_SIZE`, `authoredFootprint/Height` in `structure-view.ts`).
- Urban norm per template (`URBAN_NORM` in `engine/city.ts`): Manhattan street width, sidewalk, lot cuts; `City.streetHalf/sidewalk/propScale/transitScale` read by traffic, transit, bridges, lamps, walk camera. Notes: `docs/reference/urban-norms.md`.
- Seventeen building variants in urban-norm cities (`URBAN_VARIANT_TABLE`, variants 9-16 = extra InstancedMeshes in `structure-view.ts`).
- Funfair block (`City.funfair`, `engine/funfair.ts`, `scripts/blender/build_funfair.py`, `ZooView` reused with `spin`/`orbit` items): wheel with 12 gondolas and carousel turn on the audio clock.
- Second pass (same branch): avenues and rectangular blocks (`UrbanNorm.avenue`, `City.avenueHalf`, `streetGrid(city)` gives `xs` avenues / `zs` cross streets; blocks 17 x 7.6, lots cut by count `URBAN_LOT`); mountains x2 radius x5 height and river x2.6 wide (`UrbanNorm.land`, `City.land`); drop tower seats ride the mast (`fair_drop_seats`, `rideFraction`, `ZooItem.ride`).
- Metro: lines A/B now run the whole town (chord of `City.limit`), plus a ring of four `C` sides (rectangle on the biggest avenue/cross-street pair inside the town, height 0.52, blue; each side shuttles its own trains, the corners are not a continuous loop). Cable car kept with 2-spaced pylons when avenues are few; car cap follows the cross streets.
- Not seen on screen (software GL cannot render here): everything above was checked by tests and offline Blender previews only. Check by eye: avenue width vs lanes (cars use the cross-street lane offset on avenues), metro with only 3 avenues, mountain size against the skyline, river width and bridges.
- Checks: vitest `src/engine src/xr src/templates` pass except two known load timeouts (`spawn-plan.test.ts`, `world-state.property.test.ts`, pass alone); `tsc --noEmit` clean. `validate-architecture.sh` not run.

## 3. Next actions

00. **Agent — START HERE: spec `13-authored-models`, Phase 1 (`phase-K01-model-parts`).** Make authored Blender models (GLB) editable in the object editor: named parts, overrides as data, `mw:<role>` materials from the palette. Tasks `.kiro/specs/13-authored-models/tasks.md` § Phase 1 (1.1 to 1.9); branch from the latest `main`. Phase 5 (all objects editable, richer primitives) is independent and can go next; phases 2-4 (morphs, import, conversion) follow phase 1; phase 8 (generator parameters) is independent. Already done in this spec (phase 0): the viewport shows a recipe's GLB read-only when it has no parts (`ObjectStage.setReference`, `StageCanvas.modelKind`); not yet seen in the browser, check the elephant of "Sunlit Village".
0a. **Agent** — New York Skyline (`/play/demo?template=00000000-0000-7000-8000-000000000009`): check by eye the 17 buildings, funfair, avenues, mountains, river and the drop tower ride; tune `URBAN_NORM` numbers from what is seen.
0. **Agent** — look at cars close up in a real
   browser (`/play/demo`, Walk) and the small black blobs near trees in the city view; Quest 3 check of the traffic cost.
Plan, priorities and dates: `docs/roadmap.md` (read only the current phase). Submission deadline **2026-12-04 14:00 PT**.

1. **Human** — roadmap Phase 0: Kiro credits request (before **2026-12-01 12:00 PT**), OVHcloud instance + bucket,
   `META_API_KEY`, AWS Bedrock access. A new demo song is optional: put the MP3 in `apps/web/public/demo/`, run
   `cd apps/api && uv run python scripts/analyze_file.py <mp3> <json>`, replace
   `features/player/demo/neon-nocturne.analysis.json` (+ title/url in `demo-song.ts`) **and `DEMO_AUDIO_HASH` in
   `apps/api/music_world/director/domain/demo.py`**; tests check both hashes.
2. **Human** — roadmap 8.1–8.3 deploy, exact steps in `infra/README.md` § Deploy (`DRY_RUN=1` first, then
   `DEPLOY_HOST=ubuntu@<ip> DEPLOY_DOMAIN=<domain> make deploy`), verify per skill `deploy-ovh` § Verify incl. Quest
   Browser Enter VR, install the cron file, run one backup. Then replace `TODO(deploy)` in `README.md` and
   `docs/submission.md` with the public URL. Add `MODERATOR_EMAILS=` (your address) to `infra/.env` first.
3. **Human** — checks on the public URL: `06-template-store` task 7 (real e-mail, cross-user), `05-ai-world-director`
   task 7 (real Muse / Bedrock; if Muse rejects `response_format` json_schema, drop it in `providers/muse.py`),
   `07-xr-mode` task 7 on a Quest 3 (`07-xr-mode/design.md` § Human checks) then tick `03-world-engine-core` task 7,
   `10-template-moderation` task 7 (review one real hidden template).
   Update README § Known limitations once done.
4. **Human** — roadmap 9.3 video, 9.4 Devpost form, 9.5 posts from the drafts in `docs/submission.md` (checklist at
   its top). Run `uvx pip-audit` / `pnpm audit --prod` once before submitting.
5. **Human** — answer `docs/open-questions.md` (14 rows; I8 assets, R2 bucket, Whisper size, lyrics notice, note filters).
6. Agent-only tasks (no human, no credentials): `docs/backlog-agent.md` — B4 done (Caddy cache headers); see the file for the next free one.
   Optional: `02-music-analysis` 6.1 (Muse Voice); `01-foundation` 6.2/6.3/7.

## 4. Task ownership

| Task | Owner | Status | Note |
|---|---|---|---|
| 01-foundation 1–5, 6.1 | Claude Code | done | merged |
| 01-foundation 6.2, 6.3 | — | blocked | needs OVHcloud instance + bucket; `deploy.sh` ready (Phase 8) |
| 01-foundation 7 | — | blocked | needs API keys (human) |
| 02-music-analysis 1–5, 6.2, 7–10 | Claude Code (audio-analyst) | done | merged with Phase 3 PR |
| 02-music-analysis 6.1 | — | blocked | Muse Voice: needs `META_API_KEY` + format check (P2) |
| 03-world-engine-core 1–6 | Claude Code (world-builder) | done | task 6 with Phase 4 PR |
| 03-world-engine-core 7 | — | blocked | needs a Quest 3 (human); IWER check done (07-xr-mode design.md) |
| 04-default-template 1–5 | Claude Code (world-builder) | done | merged with Phase 4 PR |
| 07-xr-mode 1–6 | Claude Code (world-builder) | done | merged with Phase 7 PR |
| 07-xr-mode 7 | — | blocked | Quest 3 check (human) |
| 05-ai-world-director 1–5 | Claude Code (ai-director) | done | merged with Phase 5 PR |
| 05-ai-world-director 7 | — | blocked | real calls need `META_API_KEY` / AWS credentials (human) |
| 06-template-store 1–6 | Claude Code | done | merged with Phase 6 PR |
| 06-template-store 7 | — | blocked | real e-mail (SMTP credentials) + public URL (human) |
| Roadmap 8.4, 8.5 | Claude Code (deploy/hardening) | done | `docs/security-review.md`, `infra/README.md` |
| Roadmap 8.1–8.3 | — | blocked | scripts + runbook ready; needs instance, domain, keys (human) |
| Roadmap 9.1, 9.2 | Claude Code (submission docs) | done | `README.md`, `KIRO_USAGE.md` |
| 08-navigation-mode 1–6 | Claude Code (world-builder) | done | branch `feature-navigation-mode`, one commit per task; PR to open |
| 05-ai-world-director 6 | Claude Code (ai-director) | done | phase 10 branch, one commit per sub-task |
| Improvements I1, I2, I3 | Claude Code (world-builder) | done | all merged (I1 PR #17) |
| Improvement I4 | Claude Code (world-builder) | done | tasks 1–5 and I4b merged (PRs #18, #19); Neon Nocturne stays the default |
| 09-template-editor 1–8 | Claude Code (world-builder) | done | branch `phase-A2-template-editor` (backlog A2), one commit per task |
| 10-template-moderation 1–6 | Claude Code | done | PR #22 `phase-A3-moderation`, one commit per task; req 4.1 closed in A4 |
| A4 design-system skill, My templates, Nemo Reef | Claude Code (world-builder) | done | branch `phase-A4-design-system`, stacked on #22 |
| 11-editable-notes 1–8, 10 | Claude Code | done | branch `phase-I9-editable-notes`, one commit per task; 8 partly (panel line list, IWER, screenshots open) |
| 11-editable-notes 9 | — | blocked | Quest 3 check (human): ray accuracy, drag comfort, tone latency |
| I10 catalog, I11 long songs, I12, I13, I14, I15, I16, I17 | Claude Code | done | merged PRs #31–#39; I14 = I8 task 4 only |
| I8 seven procedural object kinds + Living City | Claude Code | done | PR phase-I8-realistic-objects; motion wired in I8b (PR phase-I8b-object-motion) |
| I8 lighting (blob shadows, wind), IWER check | Claude Code | done | PR phase-I8c-object-lighting; 58 draw calls in IWER |
| I19-I21 polished, textured and modelled objects (12 CC0 GLB in `public/models`) (lit PBR, sky reflections, CC0 detail textures, `fx.material`) | Claude Code | done | PR phase-I19-polished-objects; report `docs/improvements/i19-polished-objects.md` |
| I39–I41 city, playlist, layouts, traffic | Claude Code | done | branch `phase-I39-living-city`, PR to open |
| 12-object-editor phases 1–9 (1.1–9.4) | Claude Code | done | branches `phase-I45-part-tree` … `phase-I53-city-colours` |
| I8 GLB/LOD, Quest 3 check | — | blocked | human: GLB needs the sourcing decision (`docs/open-questions.md` 1–2, 12) |
| I10 R2 bucket + seed | — | blocked | human: bucket, API token, `--only` seed |
| I9 task 9, I16, I5–I7 Quest checks | — | blocked | human: Quest 3 |
| 10-template-moderation 7 | — | blocked | human: review a real hidden template on the public URL |
| Roadmap 9.3–9.5 | — | blocked | human: video, Devpost, posts; drafts in `docs/submission.md` |

## 5. Active pitfalls

The daily ones. The rest (API, web/XR, tooling): `docs/pitfalls.md`, read the group of the area you touch.

- pnpm is v12 here: offline installs need `--offline --trust-lockfile`; never interrupt a running install.
- torch / torchaudio must come from the PyTorch CPU index (`[tool.uv.sources]`); a plain PyPI torch pulls ~3 GB of
  CUDA. Disk on this laptop is ~98 % full: watch `df -h` before adding models or images.
- Generated TS (`templates/generated`) and `packages/schemas` come from `make schemas` — never edit by hand.
  zod does not re-check pydantic `model_validator`s (analysis invariants, zone bounds).
- Layout prompt: change it → bump `LAYOUT_PROMPT_VERSION` (`director/application/layout_prompt.py`).
- Director: change any prompt → bump `PROMPT_VERSION`; mock output changes → bump `MOCK_MODEL`.
  `director/infrastructure/default_template.json` must equal the web `neon-nocturne.json` (test).
- Never `docker volume prune` on the server (pgdata, storage, Let's Encrypt certificates).
- Never commit real e-mail addresses or secrets in `.env.example` or docs (the repo is public).
- Deadline: Kiroween submission **2026-12-04 14:00 PT**; demo audio must be royalty-free.

## 6. Open specs

| Spec | Status | Next task | Section to read |
|---|---|---|---|
| 01-foundation | 1–5, 6.1 done | 6.2 / 7 (blocked on credentials) | design.md § Infra |
| 02-music-analysis | 1–5, 6.2, 7–10 done | 6.1 (P2, blocked on key) | design.md § As built (Phase 3) |
| 03-world-engine-core | 1–6 done | 7 (Quest) | design.md § Rendering "As built" |
| 04-default-template | 1–5 done | — (polish P2) | design.md § As built (Phase 4) |
| 05-ai-world-director | 1–6 done | 7 (human real calls) | design.md § Human checks, § As built |
| 06-template-store | 1–6 done | 7 (human: real e-mail, public URL) | design.md § Human checks, § As built |
| 07-xr-mode | 1–6 done | 7 (Quest, human) | design.md § Human checks |
| 08-navigation-mode | 1–6 done | — (human: try it on a phone) | design.md § As built |
| 09-template-editor | 1–11 done | — (recipe editing done, phase A5) | design.md § As built |
| 10-template-moderation | 6/7 done | 7 (human: review a real hidden template) | design.md § As built |
| 12-object-editor | all phases done (1.1–9.4) | — (optional: variants for scenery) | design.md § As built (phases 1–9) |
| 11-editable-notes | 1–8, 10 done | 9 (Quest, human); VR panel line list | design.md § As built |

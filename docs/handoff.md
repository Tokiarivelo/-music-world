# Handoff

> **Date:** 2026-12-03 · **Last updated by:** Kiro (UI redesign plan, launch template thumbnails)
> **Format:** 6 fixed sections, **150 lines max**, rewritten at each handoff (see `.kiro/steering/handoff.md`).
> Previous sessions: `docs/handoff-archive/<YYYY-MM>.md` (not read by default).

Resume line for a new session or agent:

```text
Read docs/handoff.md and continue with the next actions.
```

## 1. Repository state

- Branch `phase-L03-template-and-plan` (from `main`; PR merged at the end of the phase). Before: `phase-L02-plan-carousel`, `phase-L01-base-plans`, `phase-K04-model-convert`, `phase-K03-model-import`, `phase-K07-vertex-edit`, `phase-K05-all-editable`, `phase-K02-model-params`, `phase-K01-model-parts`. Older: `phase-J3-landmarks` (J2 merged as PR #72). J3: landmark bridges (`BridgeStyle` in `engine/city.ts`, `shapes/landmark-geometry.ts`: Golden Gate suspension, Tower Bridge; the two longest city bridges), elevated metro lines A/B with 2 trains each and stations, a cable car on pylons (`engine/transit.ts`, `shapes/transit-geometry.ts`, `views/transit-view.ts`; metro only in a literal city, cable car in any town or city). Rolling stock are authored Blender models (`scripts/blender/build_transit.py`: `metro_head`, `metro_car`, `cable_cabin`, read from reference photos in `docs/reference/transit`, git-ignored); viaduct has sleepers, rails, third rail, platforms. Seen in the browser (walk view): the blue-silver train and the track on the viaduct, cable car pylon in the distance; bridges, stations up close and the cabin not yet seen. River and bridges (J3): the river is a ring round the town (`River` in `engine/city.ts`, analytic, `BEACH_WIDTH` 1.5 beaches with rocks, pebbles, foam, dune grass, parasols in `shapes/city-geometry.ts`); `City.limit` keeps lots, lights and traffic inside it; only the four central streets cross it (one bridge each, `BridgeTheme` by template: city = Golden Gate / Tower Bridge, village = stone and timber, haunted hollow = fortified Valentre style, enchanted realm = covered timber), every other street is cut at the beach (`Bridge.closed`). Bridges: `shapes/bridge-geometry.ts` (drawn `BRIDGE_VSCALE` 2.2 taller, `BRIDGE_WSCALE` 2.1 wider; towers re-proportioned to the real bridges with `enlarge()` in `bridge-geometry.ts`: bridge proportions are a `BridgeSpec` (`bridgeSpecOf(streetHalf, UrbanNorm.bridge)` in `engine/city.ts`, `City.bridgeSpec`): 1 = plain town model, growing with the street scale up to Manhattan (Tower Bridge towers x5 along, x3 across, x3 up; pylons x2.6 with a deep truss), overridable per template; the city reveal front goes on to `City.reach` so the river and bridges beyond the plate are not cut; colours from the photos (Portland stone, turquoise, International Orange); offline check: vertex-colour PLY of one bridge rendered with Blender Workbench; photos `docs/reference/bridges/tower-bridge.jpg`, `golden-gate-deck.jpg`; NY river x5.5, mountains pushed back x1.35), procedural surfaces in `shapes/bridge-material.ts` (stone blocks, boards, cobbles, asphalt, steel, shingles), built by the notes piece by piece (`engine/bridges.ts`, a growing draw range). Reference photos in `docs/reference/bridges` (git-ignored). The Quest triangle/draw-call budget is suspended in `tech.md` by the owner until restored. Not seen in the app up close (only in an offline render): bridges in place, beaches, foam. Older: J2 (`phase-J2-town-variety-zoo`). To check by eye (nothing seen on screen or on a Quest yet): plot fences, the zoo, bridge arch, landing position, auto explore/walk switch.
- Previous phases (J1, J3 fixes, old checks): `docs/handoff-archive/2026-12.md`. Push: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin <branch>`.

## 2. Last session (2026-12-03, Kiro, branch `phase-U2-shell`, from `main` after PR #101)

- U2 done (light): `features/shell` (top bar, left rail from 768 px, phone tab bar). Routes are in two groups: `app/(shell)` (library, store, upload, choose, sign-in, moderation, playlist) and `app/(bare)` (play, editor, maps: full screen, language and theme float). `SiteNav` still serves the play pages until the player has its own dock.
- Icons: `components/ui/Icon.tsx` now wraps `lucide-react` (already a dependency, ISC), 25 names, same `IconName` API.
- U3 partly: `features/queue` (pure model + zustand store, key `mw.queue.v1`, property tests), "play next" in the library rows, previous / next / auto-advance in `PlayerBar` (`useQueueNavigation`), global keys (`usePlayerShortcuts`: Space, arrows, `M`, `F`, Shift+`N` / Shift+`P`; plain `N` stays the explore view), Media Session (`useMediaSession`). `zustand` added.
- Not done in U3: audio owner in a root provider (needs a song-swap API in `useSongPlayer`, `run` reset per song, one reparentable WebGL canvas: see the analysis in this session's notes below), `TransportDock`, timeline, volume (needs a master gain).
- Open question 22: the default world renders as a green city, so the demo cover cannot be fixed by regenerating the thumbnail.
- Deferred, with their prerequisite: drag and drop and "Analysing now" (U6 drawer), search (U7), `Slider`, `Tabs`, `Panel`, `Tooltip`, `Dialog`, `Menu`, `Toast`, `Kbd`, `Timecode` (with the screen that first needs them).

U3 audio-owner notes: `useSongPlayer` reads its deps once at mount (no song swap); `playing` does not flip at the end (use `clock.isPlaying()`); `onScoreMode` mutes the player, so a provider must reset it on navigation; `WorldCanvas` creates and disposes its WebGL context per mount.

Previous session (U10, U4)

Earlier in the day (UI redesign plan, nothing committed then)

- Owner asked for a player-first redesign: home = library/playlist with "play the demo" and "play a song"; Resolve and
  YouTube Music as references; new design system; theme choice with a Kiro theme and an animated ghost.
- Done: plan and checklist `docs/ui-redesign.md` (phases U0–U11, P0/P1/P2, cut line for the 2026-12-04 deadline),
  ADR `docs/decisions/004-player-first-ui.md`, design system v2 in `.kiro/skills/design-system/SKILL.md` (v1 kept at the end
  until each phase ships). Reference images in `docs/reference/ui/` (git-ignored, licences in `ATTRIBUTION.md`).
- Thumbnails: every launch template gets a rendered thumbnail. `apps/web/scripts/template-thumbs.mjs` (screenshots, needs
  `next dev` + API) then `template-thumbs-convert.sh` (WebP 512 px) write `apps/api/.../featured/thumbnails/<stem>.webp`;
  `FileFeaturedCatalog` sets `thumbnail_key` and `FeaturedThumbnailStore` serves them. `neon-nocturne` (no store entry):
  `apps/web/public/templates/neon-nocturne.webp` via `BUILTIN_THUMBNAILS`. Regenerate after any template look change.
- U1 started on `phase-U1-foundations` (reference for the other phases): tokens + 3 themes (`globals.css`), `features/theme`, `components/ui/` primitives with tests, `scripts/ui-check.mjs` (screenshots per theme and width). Seen at 375 and 1280 px. Left of U1: Slider, Tabs, Panel, Tooltip, Dialog, Menu, Toast, Kbd, Timecode. Open question 21 (cut line, Kiro ghost = own drawing, not Amazon's file).

## 3. Next actions

00000. **Agent/Owner** — `docs/ui-redesign.md`: confirm the cut line (§ 6), U3 rest (audio owner provider, TransportDock, timeline) → U5 (right dock tabs, which also removes `SiteNav`) → U6 (drawer, drag and drop, analysing row) → U7. Open question 22 first if the demo cover matters. Read only the phase you start and the design-system skill.
0000. **Agent/Human** — branch `phase-L16-city-night-towers` (not pushed): Living City now uses 6 new lit glass towers and sky-driven glass reflections (`docs/improvements/i44-living-city-night-towers.md`). Look at it on a real GPU (`/play/demo?template=00000000-0000-7000-8000-000000000004`, Explore + Walk, day / sunset / night, rain), tune `authoredBuildingMaterial`, then push and open the PR.
000. **Agent** — spec 14 phase 8 is done but 8.9 (Quest, human) (`docs/plans-next-steps.md`); L15 added cars on spokes with signals, lanes on hamlet/island, authored houses on plans; the spiral and organic plans were not looked at closely in the walk view. Then New York Skyline (0a) or `docs/backlog-agent.md`.
0a. **Agent** — New York Skyline (`/play/demo?template=00000000-0000-7000-8000-000000000009`): check by eye the 17 buildings, funfair, avenues, mountains, river and the drop tower ride; tune `URBAN_NORM` numbers from what is seen. Also: look at cars close up in a real browser (`/play/demo`, Walk) and the small black blobs near trees in the city view; Quest 3 check of the traffic cost.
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
| 13-authored-models phases 1–2 (1.1–2.7) | Claude Code | done | branches `phase-K01-model-parts`, `phase-K02-model-params`, one commit per task |
| 13-authored-models phase 5 (5.1–5.7) | Claude Code | done | merged PR #76 |
| 13-authored-models phase 8 (8.1–8.6, 8.8) | Claude Code | done | branch `phase-K08-generator-params`, one commit per task; 8.5c open |
| 13-authored-models 8.7 | — | blocked | Quest check with an edited bridge and river (human) |
| 13-authored-models phase 6 (6.1–6.6) | Claude Code | done | branch `phase-K06-bake-to-mesh`, one commit per task |
| 13-authored-models phase 7 (7.1–7.4) | Claude Code | done | branch `phase-K07-vertex-edit`, one commit per task |
| 13-authored-models phase 3 (3.1–3.7) | Claude Code | done | merged PR #81 |
| 13-authored-models phase 4 (4.1, 4.2, 4.4–4.6) | Claude Code | done | branch `phase-K04-model-convert`, one commit per task |
| 13-authored-models 4.3 | — | blocked | imported model in IWER and on a Quest, perf budget (human) |
| 14-base-plans 1.1–1.7 | Claude Code | done | branch `phase-L01-base-plans`, one commit per task; plans seen only in a top view |
| 14-base-plans 2.1–2.6 | Claude Code | done | branch `phase-L02-plan-carousel`; miniature carousel not seen in a browser |
| 14-base-plans 3.1–3.4 | Claude Code | done | branch `phase-L03-template-and-plan`; two choices, not seen in a browser |
| 14-base-plans 8.9 | — | blocked | Quest check of plans, loop, walk ground, fog (human) |
| UI redesign U0, U1 (part), U10 (P0), U4, U2 | Kiro | done | U4 drag and drop moved to U6; right dock and mini player wait for U3/U5 |
| UI redesign U3 | Kiro | in progress | queue, keys, Media Session done; audio provider, dock, timeline todo |
| Launch template thumbnails | Kiro | done | rendered WebP per template; see section 2 |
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
| 13-authored-models | phases 1–8 done | 4.3 and 8.7 (Quest, human) | design.md § As built (phases 1–8) |
| 14-base-plans | phases 1–7 done; phase 8: 8.1, 8.2, 8.5, 8.6, 8.8 done | 8.3, 8.4, 8.7 (open questions 18–20), 8.9 (Quest, human) | `docs/plans-next-steps.md` |
| ui-redesign (`docs/ui-redesign.md`, no spec yet) | U0, U2, U4, U10 (P0) done, U3 partly, U1 partly | U3 rest, then U5 | `docs/ui-redesign.md` § 5–6 |
| 11-editable-notes | 1–8, 10 done | 9 (Quest, human); VR panel line list | design.md § As built |

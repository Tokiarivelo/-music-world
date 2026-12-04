# Open questions (to evaluate at the end)

Questions the agent could not settle alone while it kept going through the improvement phases. Each has the default
the agent applied, so nothing is blocked. Newest at the bottom; strike a line once answered.

| # | Phase | Question | Default applied |
|---|---|---|---|
| 1 | I8 | Asset sourcing for realistic objects: CC0 packs (Kenney, Quaternius, Poly Pizza), author-made, or generated? | nothing sourced; only the motion functions are built |
| 2 | I8 | Is "very realistic" on Quest 3 = PBR mid-poly models with baked light and blob shadows (not photorealism)? | assumed yes |
| 12 | I8 | The seven object kinds are procedural low-poly shapes with baked colors, moving along seeded paths. Good enough, or wait for authored GLB models? | procedural kept, lighting and GLB left for later |
| 3 | I9 | Sampled instrument tone (needs a CC0 sample set) instead of the synthesized tone? | synthesized tone |
| 4 | I9 | Should "Play my edits" honor mute / solo per line? | yes (proposed in the spec) |
| 5 | I10 | Upload duration guard: keep the 30 minute refusal, or remove it (the 25 MB limit already applies)? | 30 minute guard kept |
| 6 | I10 | R2: create the bucket and the API token, then seed the three public songs with `--only`? | needs the human |
| 7 | I10 | The Eric Clapton recording is all rights reserved: keep it in the local catalog only (`is_public=false`)? | local only, refused on remote stores |
| 8 | I13 | Whisper model size: `base` (default), `tiny` (faster, worse) or `small` (slower, better)? Is the first model download (about 150 MB) acceptable on the deployed worker? | `base` |
| 9 | I13 | Online lyrics lookup sends artist, title and duration to lrclib.net: add a line to the upload notice? | documented in `docs/improvements/i13-auto-lyrics.md` only |
| 10 | I11 | Beyond 5 minutes the world plays generic notes (one per beat from the song's own pitch classes): is that the wanted look? | as described |
| 11 | I10 | Notes were filtered harder (overtones, one voice for vocals and bass, chroma check); on Machine 36 % of notes went with no gain in the in-key proxy. Listen and say which songs sound wrong. | filters kept |
| 13 | I19 | `neon-nocturne` is `flat` to keep the reference image; should the default template also be `polished`? | flat (one word to change) |
| 14 | I19 | Quest 3 frame rate of lit PBR materials is unmeasured (IWER only): acceptable? | polished by default, `flat` as the fallback |
| 15 | I21 | Models come from CC0 packs and look different from the procedural shapes; keep this style, or look for others? Anchor, coral, jellyfish, octopus, crab, clouds still have no model. | kept; remaining kinds procedural |
| 16 | I44 | Request for downloaded house/texture/architecture packs: only CC0 assets are allowed (MIT repo) and none are downloaded without a source list. Procedural variants were added instead (9 building types, 18 facade colours). | procedural now; CC0 packs only with a named source |
| 17 | I44 | The Blender-like object editor is a large feature: spec `12-object-editor` written, not started. Priority against the deploy and submission work (deadline 2026-12-04)? | after the human tasks of the roadmap |
| ~~18~~ | L13 | Spec 14 task 8.3 (crossing rule and lights on free roads): cars only circle the ring roads and the spokes carry no vehicle, so no two vehicle paths ever cross and a rule or a light would be decoration. Add cars on the spokes (out-and-back routes) so that a rule and honest lights have something to govern? | nothing added; no lights on free roads **Resolved in L15: done (spec 14 8.3, 8.4, 8.7).** |
| ~~19~~ | L13 | Task 8.4 (slightly curved streets on hamlet and island): every part of the grid code assumes axis-aligned streets (`streetGrid`, blocks, lots, `onStreet`, bridges, traffic, walk map). Worth a rewrite of that model, or keep the curved look to the free plans? | grid plans stay straight; free plans carry the curves **Resolved in L15: done (spec 14 8.3, 8.4, 8.7).** |
| ~~20~~ | L13 | Task 8.7 (houses that are not boxes): Blender models for the plan houses; each is a modelling session. Wanted before the 2026-12-04 deadline? | houses stay boxes with facade variety **Resolved in L15: done (spec 14 8.3, 8.4, 8.7).** |
| ~~21~~ | UI | Redesign cut line (`docs/ui-redesign.md` § 6): only tokens + themes + Kiro ghost + library home + light shell before the 2026-12-04 deadline, the rest after. The Kiro ghost is our own drawing, not Amazon's logo file. | **Owner 2026-12-04: approved.** |
| ~~22~~ | UI | The default world (`/play/demo`, no `?template`) renders as a green walled city in `template-thumbs.mjs` (2026-12-03), not as `neon-nocturne` (reference image `assets/reference-image-original.png`). So `public/templates/neon-nocturne.webp`, the demo cover in the library, cannot be fixed by regenerating it. Is the default look broken by the base-plan work, or is the demo choosing another template (AI choice, saved choice)? World-engine owner to check with the `world-template` skill. | **Resolved 2026-12-04:** the dome world and the photographic sky (on by default) applied to the plate template, and the town engine treated it as a literal city. Now `templateIsCity` is false for `neon-nocturne` (buildings back in its zones), `world-host` never takes the dome for it, `weather-view` keeps its gradient sky. City tests use `templates/default/test-city.ts`. |
| ~~23~~ | UI | First-load JS of `/` is 255 KB gzip (target 200, `docs/ui-redesign.md` U11). Left: React + Next (~70 KB), all three locales' catalogs (~54 KB; loading only the active one saves ~36 KB but touches every `useT`), zod schemas of the store row. Worth the i18n refactor, or relax the target to 260 KB? | **Owner 2026-12-04: leave it** (255 KB). |
| ~~24~~ | UI | View mode as a segmented control (U5): Explore and Walk are two toggles and the Walk button is also the pegman you drag onto the world. A segmented control would drop that gesture. Keep the toggles? | **Owner 2026-12-04: keep the toggles.** |
| 25 | M02 | Enable `BLENDER_ALLOW_SCRIPTS` in production? Blender Python scripts are user code; they run only in the bwrap jail, but a kernel escape would reach the host (ADR 005). | off (`false`) |

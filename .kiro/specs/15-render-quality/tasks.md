# Tasks — 15 render quality

One task = one commit (`15-render-quality: <n> <summary>`). One phase = one branch, one PR merged to `main`.
Owner: `world-builder`. Each phase ends with before/after shots from `apps/web/scripts/render-diagnosis.mjs`.

## Phase 0 — Diagnosis (`phase-R01-render-quality`)

- [x] 0.1 Diagnosis script, before-screenshots (demo and Living City, phone and desktop), findings in design.md § Diagnosis
  - _Requirements: 1_

## Phase 1 — Resolution, tiers, phone layout (`phase-R01-render-quality`)

- [x] 1.1 `xr/quality-tier.ts`: `RenderQuality` (`high` / `low`), storage key `music-world.renderQuality`, `?quality=`, software-renderer check, pure fps probe verdict; tests (fast-check: verdict, user choice never overridden)
  - _Requirements: 2_
- [x] 1.2 `cappedPixelRatio(dpr, tier)`: `high` ≤ 2, `low` ≤ 1.25, ≥ 1; world host applies the tier and the probe downgrade without reload; `isLowEndDevice` only for object counts; tests
  - _Requirements: 2, 9_
- [x] 1.3 Phone Explore layout: controls collapse behind one menu under 600 px, diorama framed for portrait (skill `design-system`); tests; after-shots
  - _Requirements: 3_
- [ ] 1.4 Docs (ADR `docs/decisions/006-render-quality-tiers.md`, `README.md` storage key, `tech.md`), handoff, PR merged

## Phase 2 — Tone, environment, lights, shadows (`phase-R02-lighting`)

- [ ] 2.1 Tone mapping A/B (ACES, AgX, Neutral) on both worlds against the reference image (skill `world-template`); renderer tone mapping and exposure; `toneMapped = false` fixes; after-shots
  - _Requirements: 4_
- [ ] 2.2 `xr/lighting/environment.ts`: one prefiltered environment for `scene.environment` and the polished materials, procedural fallback, dispose; tests
  - _Requirements: 5, 8_
- [ ] 2.3 Hemisphere light from the palette; `setLightLevel` on every light; property test
  - _Requirements: 6_
- [ ] 2.4 `xr/lighting/sun-shadow.ts`: `high` only, terrain and static decor, bounded update cadence; fog range from `worldSpan` (existing `fogRange`); tests
  - _Requirements: 6, 8, 9_
- [ ] 2.5 Optional `fx.exposure` (schema, `make schemas`, default template), docs, handoff, PR merged
  - _Requirements: 4_

## Phase 3 — Post-process (`phase-R03-post`)

- [ ] 3.1 Spike: can the IWSDK render call be replaced by a composer outside XR? Record the answer in design.md
  - _Requirements: 7_
- [ ] 3.2 `xr/post/composer.ts` (`postprocessing`, licence-checked AO, bloom, SMAA, vignette) and a pure render-path selector; tests (never in XR, dispose)
  - _Requirements: 7, 8_
- [ ] 3.3 IWER enter/exit VR check (skill `xr-verify`), fx-view and spec 04 deviation notes, docs, PR merged
  - _Requirements: 7, 9_

## Phase 4 — Materials and verification (later)

- [ ] 4.1 Remaining surfaces to PBR with KTX2 textures and anisotropy per tier (skill `blender-3d-models` for baked maps)
  - _Requirements: 5, 9_
- [ ] 4.2 Measure both tiers on a mid phone and a Quest 3, restore the Quest budget before any Quest release (human)
  - _Requirements: 9_

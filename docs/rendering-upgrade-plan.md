# Rendering upgrade plan: realistic, smooth, readable on mobile

**Date:** 2026-12-07 · **Status:** Accepted, tracked in spec `.kiro/specs/15-render-quality/` (phase 0 findings in its `design.md` § Diagnosis; they correct § 1 below) · **Owner:** world-builder (engine + XR) · **Reviewer:** reviewer

Goal: move the world from an "old game" look to a smooth, lit, close-to-real look, readable on a phone in the
explore view, without breaking the Quest build or the determinism rules.

Reference for the target feel: `~/Documents/Projects/mitsinjo-grid` (`apps/web/src/features/microgrid-3d`).
That project uses React Three Fiber, which is **forbidden here**. Only the ideas and the non-R3F libraries are reused.

## 1. Findings

| Area | mitsinjo-grid (good) | Music World today |
|---|---|---|
| Lights | HDRI environment (`sunset_512.hdr`), hemisphere light, directional sun with soft shadows, light follows the hour | One `AmbientLight` (0.6) and one `DirectionalLight` (1.2), no shadows, no environment (`xr/systems/world-systems.ts:58,219`) |
| Tone | ACES filmic, saturation/contrast grade, vignette | No tone mapping: highlights clip, shadows are flat |
| Post-process | N8AO, Bloom on HDR values above 1, MSAA | None (`xr/views/fx-view.ts` records "no bloom pass" for Quest) |
| Resolution | `dpr` 1 to 1.5 (`high`) or 1 to 1.25 (`low`); fps probe downgrades only slow devices | `cappedPixelRatio` forces DPR 1 when `isLowEndDevice()` (4 cores or fewer, or 4 GB or less) (`xr/world-host.ts:534`, `xr/perf-tier.ts`) |
| Quality tiers | `high` / `low`, auto-downgrade if median fps < 28 over 8 s, `?quality=` override | One tier, chosen from user-agent and hardware hints |

Suspected causes on mobile (to confirm in phase 0):
- **Pixelation:** DPR forced to 1 on a screen with DPR 2.5 to 3, so the canvas is upscaled.
- **Nothing visible:** no tone mapping, no environment light, dark fog and background.

## 2. Constraints (do not break)

- `engine/` stays framework-free; no Three.js there. All rendering work lives in `apps/web/src/xr/`.
- `worldStateAt(plan, t)` stays pure. Shadows and lights must not add state that depends on previous frames.
- No React Three Fiber, no GPL/AGPL dependency. `postprocessing` (pmndrs, Zlib) is allowed: it does not need R3F.
- An `EffectComposer` does not run inside a WebXR session without a custom XR path: post-process is **desktop and
  mobile non-XR only**. In XR use only renderer-level features (tone mapping, `scene.environment`, shadows).
- Quest budget (`tech.md`) is suspended but must be restored before a Quest release. The `low` tier and XR stay light.
- New texture, HDRI or font assets need a licence check (MIT repo). Prefer CC0 sources (Poly Haven).

## 3. Phases

Each phase is one spec task and one commit. Run only the touched tests.

### Phase 0: diagnosis (no code change)

- Capture the explore view on a phone viewport (390x844, DPR 3) and on desktop. Save to `docs/screenshots/`.
- Log `renderer.getPixelRatio()`, `isLowEndDevice()`, `navigator.hardwareConcurrency`, `deviceMemory`.
- Confirm or reject the two suspected causes above. Record the result in the handoff.

Done when: before-screenshots exist and the cause of "nothing visible" is written down.

### Phase 1: resolution and quality tiers

Files: `xr/world-host.ts`, `xr/perf-tier.ts`, new `xr/quality-tier.ts` (+ test), `xr/constants.ts`.

1. Add `RenderQuality = 'high' | 'low'` with storage key `music-world.renderQuality`, `?quality=` override, and a
   software-renderer check (same logic as mitsinjo `use-scene-quality.ts` and `utils/webgl.ts`).
2. Add an fps probe: median fps below `AUTO_DOWNGRADE_FPS = 28` over `MAX_PROBE_MS = 8000` ms downgrades once, never
   if the user chose a tier. Read time with `performance.now()` for the probe only; it is not scheduling visuals.
3. Replace the hardware test in `cappedPixelRatio`: `high` caps at 2, `low` caps at 1.25, minimum 1. Keep
   `isLowEndDevice` only for `townInstanceCap` (object counts), not for resolution.
4. Pass the tier to the world host so lights, shadows and post-process follow it.

Tests (Vitest + fast-check): `cappedPixelRatio` is within `[1, cap]` for any finite or non-finite input; the probe
verdict is `keep` when samples are fast and `downgrade` when slow; a user-chosen tier is never overridden.

Done when: on the phone viewport the canvas is sharp (DPR above 1) and the tier switches without a reload crash.

### Phase 2: tone mapping, environment light, shadows

Files: `xr/world-host.ts`, `xr/systems/world-systems.ts`, new `xr/lighting/environment.ts`,
new `xr/lighting/sun-shadow.ts`, `public/3d/sky_1k.hdr` (licence-checked), `xr/constants.ts`.

1. **Tone mapping:** after `World.create`, set `renderer.toneMapping = ACESFilmicToneMapping` and
   `renderer.toneMappingExposure` (start at 1.0, tune per template through a clamped `fx.exposure` value).
   `renderer.outputColorSpace` stays `SRGBColorSpace`. Check that unlit additive materials (glow, staff, glyphs) keep
   their look: set `toneMapped = false` on those materials if they wash out.
2. **Environment (IBL):** load an HDR with `RGBELoader`, prefilter once with `PMREMGenerator.fromEquirectangular`,
   assign to `scene.environment`, set `environmentIntensity` from the template palette, dispose the source texture.
   Provide a small procedural fallback (`RoomEnvironment`-style or a gradient scene) if the file fails to load, so a
   network error never breaks the demo.
3. **Lights:** replace the single ambient with `HemisphereLight` (sky colour from `palette.background`/horizon, ground
   from `palette.terrain`) plus the existing sun. Keep `setLightLevel` working on all three.
4. **Shadows (`high` only):** `renderer.shadowMap.type = PCFSoftShadowMap`, sun `castShadow`, orthographic frustum
   fitted to `worldSpan`, map size 2048 (`high`) / off (`low`). Do **not** update the map every frame: set
   `shadowMap.autoUpdate = false` and `needsUpdate = true` only when the sun or the static structures change. Notes
   and particles do not cast. `low` keeps the existing blob shadows (`structure-view.ts`).
5. Fog: derive near/far from `worldSpan` and use the horizon colour, so the far plane is readable on a small screen.

Tests: property test that `setLightLevel` stays within `MIN_LIGHT_LEVEL..MAX_LIGHT_LEVEL` for all three lights;
unit test that the environment loader falls back and disposes on failure.

Done when: before/after screenshots on phone and desktop show visible, lit terrain; no new draw call per note.

### Phase 3: post-process (non-XR only)

Files: new `xr/post/composer.ts` (+ test), `xr/world-host.ts`, `package.json` (`postprocessing`).

1. Add `postprocessing` (pmndrs). Build an `EffectComposer` with: `RenderPass`, N8AO or GTAO-class ambient occlusion
   (`halfRes`, `quality: performance`), `BloomEffect` (`mipmapBlur`, `luminanceThreshold` 1, intensity from
   `template.fx.bloom`), `SMAAEffect` (or MSAA via composer `multisampling` 2), tone mapping effect (ACES) instead of
   the renderer one while the composer is active, vignette.
2. Switch the render path: composer when `world.session` is null and tier is `high`; plain `renderer.render` in XR
   and in `low`. The switch must also restore the renderer tone mapping when leaving the composer.
3. Resize the composer with the same `fit()` that sets the pixel ratio.
4. Update the deviation note in `xr/views/fx-view.ts` and `design.md` of spec 04 (bloom is now real on desktop,
   still a material factor in XR and `low`).
5. Keep glow materials HDR (colour multiplier above 1) so bloom picks only light sources, not whole surfaces.

Tests: composer is never created when `world.session` is set; dispose frees every pass and render target; render
path selection is a pure function covered by a property test.

Done when: desktop `high` shows AO, soft bloom and smooth edges; entering VR in the IWER emulator still renders and
exiting restores the composer.

### Phase 4: materials and textures

Files: `xr/views/*`, shape builders, authored models (Blender skill), `xr/textures/` loader.

1. Move main surfaces (terrain, buildings, authored models) to `MeshStandardMaterial` / `MeshPhysicalMaterial` with
   roughness and normal maps. Share materials; keep one `InstancedMesh` per shape kind.
2. Textures in KTX2 (Basis) with mipmaps and `anisotropy` 4 on `high`, 1 on `low`. Texture memory under 256 MB.
3. Authored models: bake AO and normal maps from high-poly in Blender (`blender-3d-models` skill), export GLB.
4. Water: planar or cube reflection on `high`, plain environment reflection on `low`.

Done when: close-up Walk view screenshots show surface detail with no shimmering at distance.

### Phase 5: atmosphere and time of day (optional)

- Procedural sky shader driven by `t` (pure function of time), sun direction from the template or song position.
- Light colour and exposure follow the same curve, so shadows and sky agree.
- Light fog or height fog tint per section of the song (data from the plan, not from previous frames).

### Phase 6: verification and release

- Run the `xr-verify` skill: IWER enter/exit VR, seek equivalence, draw calls, fps, memory, dispose.
- Measure fps on a mid phone and on Quest 3 for both tiers. Restore the Quest budget (< 100 draw calls, >= 72 fps)
  before any Quest release; if it fails, lower `low` further.
- Run `bash scripts/agents/validate-architecture.sh` and the `review-change` skill.

## 4. Out of scope (for now)

- WebGPU renderer: WebXR with WebGPU is not stable on Quest.
- Real-time path tracing: only worth it for offline captures and the demo video.
- Gaussian splats / NeRF: do not fit a world generated from notes.
- Moving to a native engine (Unity, Unreal): drops WebXR and the Next.js stack.

## 5. Documentation to update with the code

| Change | Update |
|---|---|
| New dependency `postprocessing`, tone mapping, IBL | `tech.md` (stack and "Performance budget" note), `PROJECT.md` section on rendering |
| New env or storage key | `README.md` (setup), `env.md` only if an env variable is added |
| Post-process deviation | `.kiro/specs/04-default-template/design.md`, `xr/views/fx-view.ts` header |
| New fx/exposure template field | `PROJECT.md` sections 6 and 8, template schema, `make schemas`, default template |
| Quality tiers decision | ADR `docs/decisions/NNN-render-quality-tiers.md` |
| New HDRI or texture assets | licence line in `README.md` or a `THIRD_PARTY` note |
| Each finished phase | `docs/handoff.md`, spec `tasks.md` |

## 6. Open questions (default applied)

| Question | Default |
|---|---|
| Copy `sunset_512.hdr` from mitsinjo-grid? | No. Use a CC0 HDRI (Poly Haven) after checking its licence |
| Exposure per template or global? | Global start value, optional clamped `fx.exposure` per template |
| Ship post-process on mobile `high`? | Yes, if the fps probe keeps `high`; otherwise `low` without post-process |

Move unresolved items to `docs/open-questions.md`.

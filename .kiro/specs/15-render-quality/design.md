# Design — 15 render quality

Plan and target feel: `docs/rendering-upgrade-plan.md` (reference project `mitsinjo-grid`, ideas and non-R3F libraries
only). This file records what the code really does and the decisions taken from it.

## Diagnosis (phase 0, 2026-12-07)

Script: `apps/web/scripts/render-diagnosis.mjs` (needs `make dev-web`; reads the dev hook `window.__mwWorld`).
Run: `MW_ANGLE=vulkan node apps/web/scripts/render-diagnosis.mjs http://localhost:3001 [--tag=… --path=…]`, then convert
the PNGs to WebP. Output in `docs/screenshots/render/`: `before-<world>-<profile>.webp`, `diagnosis-<world>.json`.
Worlds: `demo` (Neon Nocturne, default template) and `living-city` (`?template=…0004`), seeked to 60 % (0:34).
Profiles: desktop 1440×900 DPR 1; phone 390×844 DPR 3 reporting 8 cores and 4 GB (`phone-mid`) or 8 GB (`phone-high`).
GPU: Intel Iris Pro P5200 through ANGLE Vulkan.

| Fact | demo | living-city |
|---|---|---|
| Renderer pixel ratio on the phone (DPR 3) | 1 | 1 |
| Tone mapping / environment / shadow map | none / none / off | none / none / off |
| Lights | ambient 0.6 white + directional 1.2 `#c9b8ff` | same |
| Fog (near–far) | `#211a3e`, 14–58 | `#b5d5e5`, 382–1583 (phone 456–1888) |
| Visible materials | 30 Basic, 6 Shader, 1 Standard, 5 others | 72 Basic, 11 Shader, 30 Standard, 2 others |
| `toneMapped = false` | 11 | 19 |
| Draw calls / triangles (desktop) | 31 / 77 k | 109 / 7.7 M |
| Mean luminance (0–255) / share of dark pixels | 22 / 87 % | 95 / 8 % (phone 2 %) |

### Causes

1. **Pixelation: confirmed.** The canvas renders at DPR 1 on a DPR 3 phone in every profile. In production a phone gets
   DPR 1 as soon as it reports 4 GB or less (`isLowEndDevice`): Chrome rounds `deviceMemory` down to a power of two, so
   most 4–6 GB Android phones report 4. In development there is a second cause: IWER rewrites `navigator.userAgent` to
   Quest 3, so every dev profile counts as a headset. The diagnosis cannot show `high` on a phone until the tier no
   longer depends on these hints (task 1.1).
2. **"Nothing visible" on a phone: mostly layout, not light.** In Living City the scene is bright (luminance 95), but the
   Explore toolbar (view, ride, line, car and camera buttons, about 20 controls) covers roughly 60 % of the 390 px screen,
   and the diorama is small in portrait. In the default template the scene is dark by design (night, luminance 22,
   87 % dark pixels) and the diorama fills about a quarter of the canvas. New requirement 3.
3. **Flat, "old game" look: confirmed.** No tone mapping, no environment, no shadows, one white ambient. Most of the
   world is unlit: lights, IBL and shadows only reach the 30 `MeshStandardMaterial` of Living City (1 in the default
   template). Tone mapping, exposure and post-process reach everything. Lighting work pays off for city worlds;
   the default template depends on tone mapping and bloom.
4. **Performance headroom is small.** Living City draws 7.7 M triangles in 109 calls at DPR 1. Moving to DPR 2 costs 4×
   the fragments; the fps probe (requirement 2) is required, not optional.

### Decisions from the diagnosis

- Phase 1 adds the phone layout fix (requirement 3) next to the pixel ratio work.
- Tone mapping is chosen by an A/B check (ACES, AgX, Neutral) against the reference image, not set to ACES up front.
- The IBL work reuses the polished materials' `sky` texture as the single environment (requirement 5).
- `isLowEndDevice` keeps only object counts (`townInstanceCap`); the dev IWER user agent must not decide the tier.

## As built (phase 1)

- `xr/quality-tier.ts`: `qualityStore` (`?quality=`, stored choice `music-world.renderQuality`, software renderer → `low`)
  and `FpsProbe` (frame gaps over 1 s restart it, so a hidden tab is never judged slow). The world host feeds the probe
  from `onFrame` outside XR and refits the canvas when the tier changes.
- `cappedPixelRatio(dpr, tier)`: `high` ≤ 2, `low` ≤ 1.25. Measured on the Intel iGPU: Living City on the phone profile is
  downgraded to `low` by the probe (1.25, 487×1055); `?quality=high` gives 2 (780×1688).
- Phone Explore toolbar: under `sm` only Explore, Walk, Ride (and Get off) stay; presets, routes, reset, View and the note
  editor open behind **More** (`aria-expanded`). After-shots: `docs/screenshots/render/after-1-*.webp`.
- No UI to choose the tier yet (only `?quality=`): added to the settings panel with phase 2.

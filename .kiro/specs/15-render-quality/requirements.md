# Requirements — 15 render quality (sharp, lit, readable on a phone)

The world looks like an old game on desktop and is hard to read on a phone. This spec moves it to a smooth, lit,
close-to-real look without breaking the Quest build, the default look (`assets/reference-image-original.png`) or the
determinism rules. Source plan: `docs/rendering-upgrade-plan.md`; phase 0 findings: `design.md` § Diagnosis.

1. **Diagnosis first.** Before any rendering change, screenshots of the Explore view on a phone (390×844, DPR 3) and on
   desktop exist in `docs/screenshots/render/`, with the renderer facts that explain them (pixel ratio, tone mapping,
   lights, fog, materials, draw calls, luminance), produced by a script anyone can rerun.
2. **Sharp canvas.** The pixel ratio follows a render quality tier, not a hardware guess: `high` caps at 2, `low` at 1.25,
   never below 1. A phone that reports 4 GB of memory is not low end for resolution. The tier is chosen by a stored user
   choice, a `?quality=` override, a software-renderer check, then a one-time fps probe (median below 28 fps over 8 s
   downgrades once; a user choice is never overridden).
3. **Readable on a phone.** In the Explore view on a 390 px wide screen, the player controls cover at most a quarter of
   the canvas; the rest stays behind a single menu control. The diorama fills the canvas width in portrait.
4. **Tone and exposure.** The renderer uses a filmic tone mapping chosen by an A/B check against the reference image
   (ACES, AgX, Neutral); neon and glow materials keep their look (`toneMapped = false` where needed). Exposure is
   global, with an optional clamped `fx.exposure` per template.
5. **One reflection source.** Image-based lighting comes from one prefiltered environment, shared by `scene.environment`
   and the polished materials (`shapes/polished-materials.ts`, today a per-material `envMap`); a load failure falls back
   to a procedural environment and never breaks the demo.
6. **Lights and shadows.** A hemisphere light replaces the flat ambient; `setLightLevel` keeps every light within
   `MIN_LIGHT_LEVEL..MAX_LIGHT_LEVEL`. Soft sun shadows only in `high`, from terrain and static decor, with a map update
   bounded in cadence (structures that grow with the notes do not force an update every frame). `low` keeps blob shadows.
7. **Post-process off XR.** Ambient occlusion, bloom on HDR values above 1, anti-aliasing and vignette only when no XR
   session runs and the tier is `high`; entering and leaving VR restores the right render path.
8. **Determinism and boundaries.** `worldStateAt(plan, t)` stays pure; no visual state depends on previous frames; no
   Three.js in `engine/`; no React Three Fiber; no GPL/AGPL dependency; every new asset is licence-checked (CC0 first).
9. **Budget.** No new draw call per note. The Quest budget (`tech.md`) is measured for both tiers before any Quest
   release; XR always uses the light path.

# 006. Render quality tiers instead of a hardware guess
**Date:** 2026-12-07 · **Status:** Accepted
## Context
The canvas rendered at a pixel ratio of 1 on every phone that reports 4 GB or less (`isLowEndDevice`). Chrome rounds
`navigator.deviceMemory` down to a power of two, so most 4–6 GB Android phones report 4 and got a blurry, upscaled
canvas on a DPR 3 screen. In development the IWER emulator also rewrites the user agent to Quest 3, so every dev profile
counted as a headset (spec 15 § Diagnosis).
## Decision
- `xr/quality-tier.ts`: `RenderQuality = 'high' | 'low'`, chosen by `?quality=` (not stored), then the stored user choice
  (`localStorage` `music-world.renderQuality`), then a CPU rasterizer check (`low`), then `high`.
- A one-time fps probe outside XR: median below 28 fps once at least 20 frames and 3 s are measured, or fewer than
  20 frames after 8 s, downgrades `high` to `low` once. Frame gaps over 1 s restart it (hidden tab). A user choice is never
  overridden. `performance.now()` only times frames; it never schedules visuals.
- Pixel ratio: `high` ≤ 2, `low` ≤ 1.25, never below 1. A tier change refits the canvas without a reload.
- `isLowEndDevice` stays for object counts (`townInstanceCap`) and the kept-alive world, not for resolution.
- Later phases of spec 15 read the same tier for shadows and post-process.
## Consequences
Phones get a sharp canvas when their GPU keeps up, and 1.25 otherwise. The probe costs nothing after its verdict.
There is no settings control yet: `?quality=high|low` is the override until phase 2 adds one.

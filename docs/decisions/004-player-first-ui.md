# 004. Player-first UI with docked panels and themes
**Date:** 2026-12-03 · **Status:** Accepted

## Context
The web app is a set of separate pages (demo button on the home page, upload, store, playlist, player) and floating
popovers over the 3D world. The product is a music player whose artwork is a generated 3D world. References studied
(`docs/reference/ui/`): YouTube Music, VLC, foobar2000, MilkDrop, Ableton Live, DaVinci Resolve, Kiro.

## Decision
- The home page is the **Library** (a playlist with "Play the demo" and "Play a song" as the main actions).
- A persistent **transport dock** and a shell (top bar, left rail, right dock) wrap every page; the player keeps playing
  while the user navigates. Five workspaces: Library, Player, Store, Create, Studio.
- Tools use **docked panels** (DaVinci Resolve), not popovers; the library stays calm (YouTube Music).
- Three dark themes selected by `data-theme`: `neon` (default), `kiro` (Kiro palette + animated ghost), `studio`
  (Resolve greys). The theme styles the 2D UI only; the 3D world follows its template.
- Design system v2 replaces v1 (`.kiro/skills/design-system/SKILL.md`). Plan and checklist: `docs/ui-redesign.md`.

## Consequences
- One WebGL context reparented between stage and mini preview; audio element moves to the root layout.
- Several components and tests are replaced (`SiteNav`, `PlaylistPage`, popovers). New primitives live in `components/ui/`.
- Skeletons and toasts are now allowed; tokens are per theme, so no hard-coded hex anywhere.
- Kiro's ghost is a trademark of Amazon: the theme ships our own drawing, not the official file.

# UI redesign: Music World as a music player with a 3D world

> **Status:** U1–U11 shipped (see each checkbox); P1 items left are marked · **Written:** 2026-12-03 · **Owner:** unassigned (see `docs/handoff.md`)
> Design rules for the result: `.kiro/skills/design-system/SKILL.md` (v2 target). Decision: `docs/decisions/004-player-first-ui.md`.
> Reference images (local, git-ignored): `docs/reference/ui/` (licences in `docs/reference/ui/ATTRIBUTION.md`).

## 1. Why

Today the site is a set of separate pages (home with a demo button, upload, store, playlist, player). The product is a
**music player whose album art is a living 3D world**. The UI must say that on the first screen:

- The home page is the **library**: a playlist, with "Play the demo" and "Play a song" as the two main actions.
- The player never disappears: it is a persistent dock, like in Spotify / YouTube Music, and music keeps playing while
  you browse.
- Tools (store, editor, analysis, world settings) are **docked panels** with the density and clarity of DaVinci Resolve,
  not floating popovers.

## 2. What the references teach

Seen in the images (`docs/reference/ui/`):

| Reference | Take | Leave |
|---|---|---|
| **YouTube Music** (web player) | Left nav (Home / Explore / Library), search on top, big artwork in the centre, right tabs **Up next / Lyrics / Related**, bottom transport bar with a thin progress line on its top edge and title, artist, time next to the buttons. Pure black, one white pill for the main action. | Ads, like/dislike, social. |
| **DaVinci Resolve** | One window made of **resizable panels** (media pool, effects, viewer, inspector, mixer), small dense text (12 px), icon + label toolbars, **page tabs at the bottom** (Media, Cut, Edit, Fusion, Color, Fairlight, Deliver), mono timecode, neutral grey panels `#28282e` on `#17181a`, a single warm accent (`#e64b3d`) on the active page, black viewer with the transport row right under it. | Menu bar, 7 pages. We keep 5. |
| **Ableton Live** | Session / Arrangement switch, clip colours, a detail panel at the bottom. | Dense mixer. |
| **VLC** | Plain transport, playlist on the side, always-visible time, fullscreen with auto-hiding controls. | Skeuomorphic skin. |
| **foobar2000** | Library as a **dense list** (title, duration, key, BPM columns), keyboard first. | Windows chrome. |
| **MilkDrop / Winamp** | The visualiser is the point of the player: art that reacts to the music. | Tiny window. |
| **Spotify / Apple Music** (no free screenshot, described only) | Spotify: library sidebar, "now playing" right panel, queue panel, hover-to-play rows, mini player. Apple Music: calm full-screen now playing with large lyrics and a blurred artwork background. Both: media keys, lock-screen controls. | Recommendations, podcasts. |

Principles taken from them: **one persistent transport**, **art first** (the world is the cover), **dense tools only where the
user edits** (never on the library), **a single accent per theme**, **keyboard shortcuts everywhere**, **timecode in a
monospace tabular font**, **panels instead of popovers**.

## 3. New information architecture

Five workspaces (Resolve-style page tabs; bottom tab bar on phones):

| Workspace | Route | Role | Replaces |
|---|---|---|---|
| **Library** (home) | `/` | Playlist first: pinned demo, your songs, add a song, continue listening | home, `/playlist` |
| **Player** | `/play/[id]`, `/play/demo` | Now playing: stage + right dock (Up next, Lyrics, World, Analysis) | player page |
| **Store** | `/templates` | Browse and apply worlds: category tree, grid, live preview, inspector | store page |
| **Create** | `/editor`, `/maps` | Template editor and map creator in the same shell | editor, maps |
| **Studio** (staff) | `/moderation` | Review queue, split view, shortcuts | moderation |

Add song (`/upload`, `/choose/[projectId]`) becomes a **drawer over the library** (route kept for deep links): drop zone,
analysis progress as a row of the library, then world choice as step 2. Sign-in becomes a dialog (route kept).

### Shell (desktop ≥ 1280 px)

```text
┌ top bar: logo · search · [Add song] · language · theme · account ─────────────────┐
│ left rail │            stage / page content            │ right dock (tabs)        │
│ Library   │  (3D world in Player, grid in Library…)    │ Up next · Lyrics · World │
│ Store     │                                            │ · Analysis               │
│ Create    │                                            │                          │
├───────────┴────────────────────────────────────────────┴──────────────────────────┤
│ transport dock: cover · title/key/BPM · ⏮ ▶ ⏭ · timeline (sections, energy) · time · volume · view · VR │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

768 px: left rail collapses to icons, right dock becomes a slide-over. 375 px: bottom tab bar + mini player (tap = full-screen
now playing sheet); no side panels.

## 4. Themes

Dark only (product rule), three themes chosen in a switcher, stored in `localStorage` + a cookie (no flash on load),
applied as `data-theme` on `<html>`:

| Theme | Id | Look |
|---|---|---|
| Neon Nocturne (default) | `neon` | Today's palette: `#07051a`, violet / magenta / cyan, matches the default world. |
| **Kiro** | `kiro` | Amazon Kiro look: warm-dark surfaces `#19161d` / `#211d25`, borders `#352f3d`, violet accent `#8e48ff`, focus `#9e61ff`, **animated ghost** mascot. Values read from kiro.dev's published CSS. |
| Studio Grey | `studio` | DaVinci Resolve look: neutral greys `#17181a` / `#28282e`, black viewer, warm red-orange accent `#e64b3d`, 12 px dense type. Best for the editor. |

The theme changes the 2D interface only. The 3D world always follows its template. Optional later: "tint the UI with the
world's palette" (ambient accent taken from `template.palette`).

Kiro ghost (theme `kiro`): our own SVG ghost drawn in the Kiro spirit, **not** a copy of the official logo file (trademark of
Amazon). It can be replaced by the official asset if the owner decides so (`docs/reference/ui/kiro/icon.svg`).
States: idle float, blink every 4–7 s, eyes follow the pointer, **pulses with the beat** (energy read from the audio clock
through `worldStateAt`, never `setInterval`), sleeps (eyes closed, "z") when paused, happy bounce at the end of a song,
shivers on errors, peeks from the corner while loading, rides the timeline as the **playhead** leaving a trail of notes.
`prefers-reduced-motion`: static ghost, state shown by pose only.

## 4b. Editor workspace (2026-12-04)

Template editor and map creator merged into `/editor`: header with panel toggle, song picker and 3D / 2D `Segmented`;
four pages (World, Objects, Map, Music), each with a page header; field groups are `Section` = Panel look + `PanelHeader`
(new primitive in `components/ui`); sticky bottom actions with an explicit visibility badge. Shell: rail toggle
(hamburger `IconButton` in the top bar, `mw.shell.rail`), `LanguageSwitch variant="bar"` always in the top bar (removed
from the account menu). Screenshots: `docs/template-editor/workspace-*.png`.

## 5. Checklist

Priority: **P0** = must ship for the Kiroween submission (deadline **2026-12-04 14:00 PT**), **P1** = right after, **P2** = later.
Tick each box in the commit that does it. One phase = one branch `phase-U<n>-<slug>`.

### Phase U0: research and decisions (done)

- [x] Collect UI references (Resolve, YouTube Music, VLC, foobar2000, MilkDrop, Ableton, Kiro) into `docs/reference/ui/`.
- [x] Write this plan, the v2 design system and ADR 004.
- [ ] Owner: validate the five workspaces, the three themes and the cut line below (open question 21).

### Phase U1: foundations (P0)

- [x] Tokens v2 in `app/globals.css`: surface scale, text scale, borders, accent, focus, state colours, radii, z-index, motion (duration + easing), per theme (`[data-theme]`). Done in `phase-U1-foundations`.
- [x] `features/theme` (`ThemeProvider`, `ThemeSwitcher`) + `lib/theme.ts` / `lib/theme-server.ts` (`getTheme` reads the `mw_theme` cookie in the root layout, so no flash and no script) + `ThemeSwitcher` with a swatch per theme. On phones the switcher is hidden until U2 (account menu).
- [x] (`useReducedMotion`, `ReduceEffectsSwitch`, `data-reduce-effects` CSS: no animation, no blur, static ghost; the 3D particles are not tied to it yet) `useReducedMotion` and a global "reduce effects" switch (no particles, no blur, static ghost).
- [x] Icon set `components/ui/Icon.tsx` (inline SVG, 24 px grid). 13 icons so far (play, pause, prev, next, volume, search, plus, close, check, library, store, create, more); add shuffle, repeat, queue, lyrics, world, analysis, upload, vr, fullscreen, settings with the screen that needs them.
- [x] Primitives in `components/ui/` (all tested): `Button`, `IconButton`, `Skeleton`, `Badge`, `Segmented`, `Icon`, `Ghost`, `Slider`, `Tabs`, `Panel`, `Drawer` (dialog), `Popover` (menu), `Kbd`, `StaffLoader`, `Timecode`, `Tooltip` (rail when collapsed), `Toast` (`ToastHost` in the root layout, "plays next"). `PanelHeader` is the `header` slot of `Panel`.
- [x] Tabular mono font for timecodes (`Timecode`: `font-mono tabular-nums`, system mono; no new web font).
- [x] `GLASS_PANEL` / `GLASS_PILL` kept; add `SURFACE_PANEL` (opaque dock) for dense tools.
- [x] i18n namespaces `shell`, `library`, `theme` in en, fr, mg; `no-literal-text` test passes.

### Phase U2: app shell (P0, light version) and responsive (P1)

- [x] (top bar, left rail, content; the right dock and transport slots come with U3/U5; full-screen routes `play`, `editor`, `maps` live in the `(bare)` group) `features/shell`: `AppShell` (top bar, left rail, content, right dock slot, transport slot) in `app/layout.tsx`; pages stay thin.
- [x] (tooltips with `Tooltip` while the rail shows icons only) Left rail with Library / Store / Create (+ Studio for moderators), active state, keyboard nav, tooltips when collapsed.
- [x] (search deferred to U7: the store has no search yet) Top bar: logo, search (filters the library, jumps to the store), "Add song", language, theme, account.
- [x] (mini player: `MiniPlayer` in the shell) Bottom tab bar on phones (375 px), rail collapsed at 768 px.
- [x] (`ResizeHandle` + `useDockSize`, `mw.dock.v1`, 280–480 px, drag or ←/→; player panel and store inspector; the player panel opens and closes from the dock) Resizable and collapsible right dock; sizes persisted per workspace (P1).
- [x] Replace `SiteNav` (☰ pill) by the shell navigation; delete it and its test. (Play pages: `BackToLibrary`; Edit a copy in the World tab; Maps in the rail.)

### Phase U3: persistent player (P0)

- [x] (`PlayerProvider` + `usePlayerSource`; seen in Chromium: play the demo, go to the library, the song goes on in the mini player) `features/player`: `PlayerProvider` mounted in the root layout; owns the `<audio>` element and the audio clock, survives route changes (music keeps playing).
- [x] (`features/queue`, persisted as `mw.queue.v1`; no queue UI yet, that is the Up next tab of U5) Queue model (Zustand): current, up next, history, shuffle, repeat (off / all / one), "play next", persisted in the browser playlist store.
- [x] (`PlayerBar` is the dock on the play pages: cover, title, key · BPM, shuffle, prev / play / next, repeat, timeline, time, volume; view mode and VR stay in the world controls) `TransportDock` (bottom): cover (world thumbnail), title + key + BPM, prev / play / next, timeline, time, volume, repeat, shuffle, view mode, VR, fullscreen.
- [x] (no A-B loop, P2) **Timeline** (Resolve ruler idea): thin progress line, section bands (verse, chorus…), energy lane, chord ticks on hover, seek preview tooltip, keyboard seek ±5 s, A-B loop (P2).
- [x] Media Session API (Web Audio song: shown by browsers while sound plays; check on a phone): title, artwork, play / pause / seek / next from the OS and headphones.
- [x] (one context at a time: only the play page mounts the world, and it is disposed on leave; reparenting is needed only for a 3D mini preview in the dock, not built, the mini player shows text) One WebGL canvas only: the world host is reparented between the Player stage and the mini preview in the dock (never two contexts). The audio clock stays the only time source; no `setInterval`.
- [x] (Space, ←/→ (Shift ±15 s), ↑/↓, `M`, `F`, Shift+`N` / Shift+`P` because `N` is the explore view (which now ignores Shift), `L`, Shift+`Q`, `?` sheet `ShortcutSheet`) Global shortcuts (Space, ←/→, ↑/↓ volume, `N`/`P`, `M` mute, `F` fullscreen, `L` lyrics, `Q` queue, `?` help); help sheet.

### Phase U4: Library, the new home (P0)

- [x] `/` = Library (C1: hero row, songs follow in the next tasks). Hero row: **Play the demo** (primary, pinned first item with its world thumbnail) and **Play a song** (opens file picker / drawer); never a bare "demo" page again.
- [x] (list/grid, play overlay, change world, remove, play next done) Your songs from `usePlaylist`: list (foobar-style columns: cover, title, key, BPM, duration, world, plays) and grid toggle; hover shows a play button over the cover; row menu (play next, change world, remove).
- [x] (all done; "Recently added" is the songs list itself, sorted by last play; "Analysing now" reads the upload of the drawer) Sections: Continue listening, Recently added, Analysing now (live progress row), then the store's featured worlds.
- [x] Empty state with the ghost: "Drop a song here to build its world", demo button.
- [x] Drag and drop anywhere on the library page opens the Add song drawer with the file (U6).
- [x] `/playlist` redirects to `/`; `PlaylistPage` removed after its tests move.
- [x] Loading skeletons (songs, featured), 375 / 768 / 1280 px × 3 themes checked with `ui-check.mjs`, no horizontal scroll. No error row: songs are local, and the featured row hides itself when the store is unreachable.

### Phase U5: Now playing (P0 for the dock tabs, P1 for the rest)

- [x] (`useCinemaIdle` + `data-cinema` CSS; checked in Chromium) Stage fills the centre; controls fade after 3 s without pointer or touch (cinema mode), return on move; `F` toggles real fullscreen.
- [x] (overlay on the right, opened from the transport dock; colours and layers render inside the World tab through `WorldToolsSlot`, floating only in the editor) Right dock tabs: **Up next** (queue), **Lyrics** (synced, current line highlighted), **World** (template, plan, colours, layers: replaces `ColorsPopover`, `LayersPopover`, `TemplatePickerDialog`), **Analysis** (key, tempo, sections, chords).
- [ ] View mode as a segmented control (Explore / Walk / City) and one clear **Enter VR** button when WebXR is available, with a comfort hint. **Not done on purpose:** Explore and Walk are already two toggles, and the Walk button is also the pegman you drag onto the world (`NavigationControls`); a segmented control would drop that gesture. The single Enter VR button exists.
- [x] (`StaffLoader` in `components/ui`, CSS only; the dock shows a skeleton of its layout) Loading screen: staff drawing itself, not "Loading…".
- [x] (`ShortcutHint`, `mw.shortcutHint.v1`) First-visit shortcut hint, dismissible, remembered.
- [x] (the dock is translucent and blurs the world below 768 px) Blurred world background behind the dock on small screens (Apple Music idea).

### Phase U6: Add song flow (P1)

- [x] (`AddSongDrawer` in the shell, `Drawer` primitive; duration is not shown, the browser does not give it before decoding) Drawer over the library: drop zone with file card (name, size, duration), format and 25 MB check before upload, optional lyrics `.lrc` in a collapsible block.
- [x] (`AnalysingRow`; no live note preview) Analysis progress as a library row with stage names in plain words, live note preview, "you can leave this page", retry and demo fallback on failure.
- [x] (`TemplateChoicePage compact` in `AddSongDrawer`; its 3D carousel mounts only while step 2 is shown) Step 2 world choice inside the drawer (carousel + plan picker); sticky "Create the world" button on phones.
- [x] (`/upload` shows the same `UploadPanel`; `/choose/<id>` stays a page) `/upload` and `/choose/[projectId]` keep working as deep links to the drawer.
- [x] Royalty and data notes kept (`UPLOAD_TEXT.dataNote`), shown in an ⓘ disclosure that stays reachable.

### Phase U7: Store (P1)

- [x] (`StoreBrowser`: categories are the ones the data tells apart, All / Launch / Community / Made by AI / Mine; the API has no tags or moods yet) Resolve "Effects library" layout: category tree (mood, colour, season, city…) · grid · preview viewer · inspector (author, uses, tags, **Apply to current song**).
- [x] (search on name and author, sort launch first / newest / A–Z; no "trending": no use counts in the API; the 3D carousel behind a disclosure is the live preview) Search, filters, sort (trending, new, featured); live preview on hover and focus; skeletons; illustrated empty state.
- [x] (report and Edit a copy in the inspector; My templates is a category with its publish actions) My templates and publish / report flows moved into the inspector.

### Phase U8: Create (editor and map creator) (P2)

- [x] (`/editor` and `/maps` in the `(shell)` group; `StudioThemeHint` offers Studio once; `Tabs variant="pages"`: World · Objects · Music at the bottom of the panel) Same shell, theme `studio` offered by default, workspace bar with Resolve-style page tabs for editor sections.
- [x] (editor panel: `SURFACE_PANEL` from `lib/glass.ts`, 12 px base type; the object workspace toolbars were already icon + label) Panels use `SURFACE_PANEL`, 12 px dense type, icon + label toolbars; no new editor features.
- [x] Keep the 3D object workspace behaviour unchanged (tests stay green).

### Phase U9: account and staff pages (P1/P2)

- [x] (Google is the only way in, so there are no fields; the failure stays an alert) Sign-in dialog with a one-line value ("Save your worlds, publish templates"), field-level errors, guest mode visible.
- [x] (`AccountControl` in the top bar, for guests too; `Popover` primitive) Account menu: theme, language, reduce effects, sign out.
- [x] (`A` restore, `R` remove, `J`/`K`, `U` undo; undo is a 5 s grace period before the request, the API has no undo and a removal is final) Moderation split view (queue left, preview right), shortcuts `A` approve, `R` reject, `J`/`K` move, undo last decision.

### Phase U10: Kiro theme and animated ghost (P0 theme + ghost, P1 states)

- [x] `[data-theme='kiro']` token set (values in the design system skill). Done in U1.
- [x] `components/ui/Ghost.tsx`: SVG ghost, props `mood` (`idle | listening | asleep | happy | scared | loading`) and `size`; CSS animations only.
- [x] Idle float and blink (P0, done); eyes follow pointer; beat pulse (P1, done: the energy at the audio time, read in the timeline render that already follows the clock, so no extra frame loop).
- [x] (`Timeline ghost`: listening with a ♪ trail and a beat swell from `energyAt(t)`, asleep when paused, happy at the end; `StaffLoader` has the loading ghost; alerts use `scared`; eyes follow the pointer with `lookAtPointer`) Ghost as the timeline **playhead** with a note trail in theme `kiro` (P1); loading peek; error shiver; end-of-song bounce (P1).
- [x] Replace `GhostGuide` icon by `Ghost` in every theme (colour from tokens), keep its props.
- [x] Reduced motion: static pose; effects off switch tested.

### Phase U11: polish and proof (P0 for screenshots, rest P1)

- [x] (`ui-check.mjs <dir> all`: 8 workspaces × 3 themes × 3 widths = 72 shots, exits 1 on a horizontal scroll; all pass) Screenshot script (`apps/web/scripts/ui-check.mjs`): each workspace × 3 themes × 375 / 768 / 1280 px.
- [x] (`a11y-check.mjs`: axe-core on 8 workspaces × 3 themes, no violation left; fixed: accent text contrast (`--mw-primary-text`), studio fill, store tile names, tour button, heading order, map dialog role) Accessibility: axe pass, focus order, visible focus in every theme, contrast ≥ 4.5:1 for text, ≥ 3:1 for controls.
- [x] (`keyboard-check.mjs`: 9 steps with Tab, Enter, Space, arrows and Esc only; all pass) Keyboard path for every workflow (add song, play, change world, apply store template).
- [x] i18n en, fr, mg complete; `pnpm -C apps/web exec vitest run src/i18n` passes.
- [ ] Performance: first load JS of `/` below 200 KB gzip (the 3D code stays lazy), no layout shift from the dock. **Measured** (`first-load-js.mjs`, production build): 522 → 255 KB gzip, three.js 180 → 0 KB, by `"sideEffects": ["*.css"]` in `apps/web/package.json` (barrels are tree-shaken), lazy step 2 of the drawer and lazy store carousel, and the model catalog read in idle time in `xr/preload.ts`. Left over the target: React + Next (~70 KB), every locale's catalogs (~54 KB: load only the active one), zod schemas. The 1.7 MB 3D runtime is fetched after `load` on purpose (idle preload).
- [x] README screenshots refreshed (`docs/screenshots/*.webp`), `KIRO_USAGE.md` entry, `docs/handoff.md` updated at each phase end.

## 6. Cut line for the submission (tomorrow, 2026-12-04 14:00 PT)

Everything above is about 3 weeks of work. For the deadline, only this slice is realistic and still changes the first impression:

1. **U1** tokens + theme switcher (neon, kiro, studio), primitives `Button`, `IconButton`, `Tabs`, `Skeleton`.
2. **U10** Kiro theme with the idle / blink ghost.
3. **U4** Library home with the two actions (demo, your songs) reusing `usePlaylist`.
4. **U2** light shell: left rail + top bar (no resizable dock yet).
5. **U3** minimum: transport dock on the player page only (persistent audio across routes comes after).
6. **U11** screenshots for the Devpost page.

Everything else is P1/P2 and follows the submission. Record the choice in `docs/open-questions.md` (row 21) with this default applied.

## 7. Risks

- **Persistent audio + one WebGL context** (U3) is the riskiest change: it touches `WorldCanvas`, `world-host.ts` and the audio clock. Do it behind a flag and keep the current page working until it passes `xr-verify`.
- **Existing tests** for `SiteNav`, `PlaylistPage`, `ColorsPopover`, `LayersPopover`, `TemplatePickerDialog` move or are rewritten, not deleted without replacement.
- **Disk is ~96 % full:** reference images stay local in `docs/reference/ui/` (git-ignored, about 3.5 MB).
- **Trademark:** the Kiro ghost is Amazon's mark. Our theme uses our own drawing and the public colour values; swapping to the official file is the owner's call.
- **Design system rule changes:** v2 allows skeletons and toasts and per-theme tokens (v1 forbade spinners and new colours). The skill is updated in the same change.
- **Audio owner facts (found 2026-12-03):** `useSongPlayer` reads its deps once at mount (no song swap); `playing` does not flip at the end (use `clock.isPlaying()`); `onScoreMode` mutes the player, so a provider must reset it on navigation; `WorldCanvas` creates and disposes its WebGL context per mount.
- **Play page layout (2026-12-04, owner report: buttons drawn over each other):** the full-screen play page has no
  floating language / theme control any more; the transport bar holds Library (left), keyboard shortcuts with the
  first-visit hint above it (lg and up), settings (theme, language, reduce effects) and the side panel (right). The view
  row goes lower on phones, the View button, walk map, tour card and "Take the tour" follow the taller bar there.
  Checked by an overlap scan of every visible control at 1920, 1280, 768 and 375 px, demo and a project page.


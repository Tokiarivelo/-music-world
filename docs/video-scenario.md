# Demo video — scenario (roadmap 9.3)

> Rewritten 2026-12-03 with the `video-scriptwriter` and `motion-design` skills.
> **Planning grid 3:00 exactly**, English voice-over and captions, 1920×1080, 30 fps, H.264.
> The Kiroween rule is a video **under three minutes**: the last 1.5 s of the grid (2:58.5–3:00) is a reserve that is
> **not exported**, so the file is ≤ 2:58.5. Do not export 3:00.0.
> Rules that bind it: royalty-free audio only, web **and** Quest footage, everything shown is real product footage except
> the 6 s generated intro, which is disclosed.

## Message and viewer

| Item | Answer |
|---|---|
| Viewer | A judge with little time and no install |
| One message | **Hear a song. Walk inside it.** Any song becomes a living 3D world, in the browser and in VR. |
| The gap | Visualisers react to volume; nothing turns the *notes* into a place |
| Proof | Real footage: upload → analysis → world, layers, weather, notes, modes, Quest, community, the `.kiro/` workflow |
| Ask | Try it at `melodiscape.cloud` |
| Criteria | **Value** (scenes 1–3, 9), **Kiro** (scene 10), **Creativity** (intro, scenes 3–8) |

## Structure (grid 3:00)

| Beat | Time | Scenes |
|---|---|---|
| Hook + problem | 0:00–0:22 | 0, 1 |
| Core proof (any song → world) | 0:22–0:50 | 2 |
| Depth (what you can do inside) | 0:50–2:09 | 3–8 |
| Community | 2:09–2:23 | 9 |
| Built with Kiro | 2:23–2:41 | 10 |
| Close and credits | 2:41–3:00 | 11 |

## 0. How to record (so it does not crash)

| Question | Answer |
|---|---|
| Record on `melodiscape.cloud`? | Only for scenes 2 (upload) and 9 (community store), to prove it is deployed. |
| Record the rest where? | A **local production build** (`pnpm --filter web build && pnpm --filter web start`, API on localhost). No dev server (no recompile, no HMR), no network jitter, no shared CPU on the server. |
| How? | Real Chrome on the real GPU (not headless SwiftShader), 1920×1080, screen capture with ffmpeg `x11grab` or OBS, one **clip per scene** (5–25 s) so a failed take costs one clip. Disable screen blanking and notifications; close other tabs. |
| Warm up | Open each template once before the take (textures, GLB, shaders compiled); pre-load the songs; play the first 10 s before recording. |
| Perf | Pick the lighter plan if a scene drops frames; keep the weather particles for one scene only. Quest shots are recorded with the headset's own recorder (Meta Quest 3, 1 take per scene). Record at 60 fps when the machine holds it and export at 30. |
| Assemble | ffmpeg / the `mitsinjo-grid` build script: clips + voice + music ducked to −18 dB under the voice. |

### Reuse from `~/Documents/Projects/mitsinjo-grid/video` (nothing to download again)

| Need | Reuse | Where |
|---|---|---|
| Voice-over | Kokoro TTS, voice `am_puck`; model and voices already on disk, venv ready | `tts/kokoro-v1.0.onnx`, `tts/voices-v1.0.bin`, `.venv-tts`, `scripts/tts-v9.py` (phrase-by-phrase delivery), `scripts/tts-srt.py` (captions from the cue durations) |
| Own voice | Voice cloning script if the author prefers a human voice | `scripts/voice-clone.py` |
| Sound effects | whoosh / click / chime / rise (ffmpeg-generated) | `audio/sfx/*.wav`, `scripts/sfx.sh` |
| Music | Free To Use Music tracks, credit required | `audio/music/` (`CREDITS.md`): *Passion*, *Aurora*, *Feel Alive*, *Machine* |
| Capture on real screen | `scripts/capture.sh` (disables idle lock while recording) and `capture.cjs`, `lib.cjs` | adapt the scenario list, keep the mechanism |
| Splash / outro | HTML canvas scenes rendered to frames | `canvas/00-splash.html`, `10-outro.html`, `timeline.js`, `scripts/render-canvas.cjs` |
| Assembly | `scripts/build-v9.py` (timeline JSON → ffmpeg) | copy to `video/` of this repo, change the cue list |

Copy only the scripts and the small SFX files; the 325 MB Kokoro model stays where it is and is referenced by path (disk is ~99 % full here).

## 1. Songs

- **Famous pop songs (Selena Gomez, Sia…) cannot be used**: they are all rights reserved, a *cover* still needs the
  composition licence, and the video would be claimed by Content ID. The contest also requires royalty-free audio.
- Use, with credit: *Neon Nocturne* (self-made, the default world), and the Free To Use tracks already in the
  library (`apps/api/seed/songs.json`: Luke Bergs *Aurora*, Zambolino *Machine*, Nebulite *Feel Alive*), plus *Passion*.
  The Eric Clapton entry is `is_public: false` — never on screen.
- **Added to the library (vocals, public domain, Library of Congress National Jukebox):** *Take Me Out to the Ball
  Game* (Harvey Hindermyer, 1908), *Everybody Loves My Baby* (Aileen Stanley, 1924), *When Alexander Takes His
  Ragtime Band to France* (Marion Harris, 1918). Old 78 rpm sound: the notes are less clean than on a modern track.
- **Which world for which song (decided):**
  - Scenes 1 and 2 (hook, upload): *Neon Nocturne* in **Living City**.
  - Scenes 3, 4, 5 and 7 (layers, climate, play the notes, modes): **one continuous take on *Everybody Loves My Baby***
    (Aileen Stanley, 1924, a sung track) in **Living City**, so the voice layer can be muted. The song is opened once from
    **Browse demos** at the start of scene 3 (1 s cut) and stays loaded until scene 7.
  - Scene 6 (overview, 3 s each, no panel): *Take Me Out to the Ball Game* → **New York Skyline**, *When Alexander Takes
    His Ragtime Band to France* → **Star Bastion** (both from `CATALOG_WORLDS` in
    `apps/web/src/features/library/consts/library.consts.ts`), then *Neon Nocturne* on the **default neon plate**.
- **Check before recording scene 3:** open *Everybody Loves My Baby* in Living City, mute the **voice** layer and confirm that
  the vocal notes and the singing disappear and the rest stays clean (78 rpm recording: the stem may leak). If it leaks,
  use the fallback in § 2 (*Aurora* in Living City: drums off, bass off, melody only).

## 2. Storyboard and voice-over

Voice-over is **160 words** for 2:58 (about 55 words per minute): the music carries the rest. Hard cap 275 words. Each
line starts 0.3–0.5 s **after** the action it describes. A line never plays over the vocal of the song; where the song
is the point, the picture is held in pure music for 2–3 s.

| # | Time | Picture (exact action) | Voice-over | On-screen text | Sound |
|---|---|---|---|---|---|
| 0 | 0:00–0:06 | **Generated, 6 s.** Extreme close-up of an eye, headphones edge in frame, eyelid closing then opening; the iris reflects floating notes. Slow push-in (zoompan 1.0→1.08). No full face. | — | — | Soft pad swells; a single sine rise |
| 1 | 0:06–0:22 | 1 s dissolve from the iris into the **Living City** at night: the staff lights, notes fall and the city builds itself note by note. Pull back until the world sits inside the browser at `melodiscape.cloud`. Product visible from 0:06. | "What if every song were a place? Visualisers react to volume. Music World reads the notes." (16 words, starts 0:08) | Title card "MUSIC WORLD" on bar 1 at 0:14 (12 f in, hold 2 s, 8 f out) | *Neon Nocturne* from its first bar; whoosh 3 f before the dissolve |
| 2 | 0:22–0:50 | **Upload.** On the deployed `/upload`, drop `Neon Nocturne.mp3`. Stage progress (decode, stems, notes, chords, lyrics, director) cut at 4× speed with a "4×" badge; the world opens and starts playing. Zoom 1.5× on the stage list for 3 s. | "Drop in any song. Algorithms find every note, chord and beat. An AI only reads the mood, it never invents a note. The same song always builds the same world." (31 words, starts 0:24) | Stage names as they complete; "No note is generated by AI" at 0:36 | Click, soft chime per stage |
| 3 | 0:50–1:08 | **Layers** (Living City, *Everybody Loves My Baby*, opened from Browse demos in a 1 s cut). Open the layers panel, mute **voice**; hold 3 s of pure music, the vocal notes vanish from the world and the sound; turn it back on; solo drums, then melody. | "Every instrument is a layer. Take the voice out, keep the drums, bring it back." (15, starts 0:51, ends before the mute) | Layer names highlighted as toggled | Music only during the mute |
| 4 | 1:08–1:20 | **Climate.** clear → rain → snow → sunset, one tap each at about 2.5 s; sky, fog and particles react, music keeps going. | "The weather follows the mood. Rain, snow, sunset: same notes, new sky." (12) | — | Rain and wind layer at −24 dB |
| 5 | 1:20–1:32 | **Play the notes** (same take). Pause, switch to **Play with the notes** (the English UI label, `playNotes.toggle`), tap four notes in the world (rising pitch, each rings); resume. | "Pause, and the notes are yours. Touch one and it sings." (11) | — | The tapped notes are the sound |
| 6 | 1:32–1:41 | **Other worlds, overview only**, three shots of 3 s with 8-frame dissolves: *Take Me Out to the Ball Game* in New York Skyline, *When Alexander Takes His Ragtime Band to France* in Star Bastion, *Neon Nocturne* on the default neon plate. Slow orbit, no panel. | "Every song opens in its own world." (7) | Song title and world name, lower third, 2 s each | Cut on the beat of each excerpt |
| 7 | 1:41–1:55 | **Modes** (same take). Explore (orbit) → **See my vehicle** → ride a car (cab view) → Walk at street level → back to Explore. One move every 3 s, camera on arcs. | "Fly over it, ride a car through it, or walk its streets." (12) | Mode name at each change | Engine hum under the car, footsteps in Walk |
| 8 | 1:55–2:09 | **Quest 3.** Headset recorder: Enter VR, the tabletop diorama, a hand pinch on the panel changes the template, the world rebuilds. Insert 2 s of a real person wearing the headset if available. | "And step inside it on a Quest." (7) | "Meta Quest 3 · WebXR" | The song continues; a soft whoosh on the pinch |
| 9 | 2:09–2:23 | **Community** (deployed site). Browse the store (thumbnails, authors), apply one template to the current song, open the editor, change the palette, **publish**; it appears in the store with the moderation badge. | "Anyone can build a template, publish it, and let others play their songs in your world." (16) | "Community store" | Click, chime on publish |
| 10 | 2:23–2:41 | **Built with Kiro** (real footage, screen capture). (a) 3 s: the `.kiro/` tree: `specs`, `steering`, `skills`, `agents`, `hooks`. (b) 5 s: a `tasks.md` with ticked tasks, zoom on one task. (c) 4 s: `git log` with conventional commits scoped to the spec. (d) 4 s: a skill file and the `start` / `handoff` hooks. (e) 2 s: the `docs/handoff.md` header. Cuts on beat. | "We built it with Kiro. Every task began as a spec, and steering rules, skills and agents kept each session on track." (22) | "Specs · Steering · Skills · Agents · Hooks" (5 pills, 3 f stagger) | Light keyboard clicks, music steady |
| 11 | 2:41–3:00 | **Close.** Wide shot of the world, logo mark on the staff, the tagline and the URL; credits roll (§ 4); fade to black at 2:57.5–2:58.5; 1.5 s reserve (not exported). | "Music World. Hear a song. Walk inside it. Try it at melodiscape dot cloud." (14, ends 2:47) | Tagline, URL, repo, author, short credits | Song resolves on its last bar; fade-out in step with the picture |

### Timing check

| Item | Value |
|---|---|
| Voice-over | 16 + 31 + 15 + 12 + 11 + 7 + 12 + 7 + 16 + 22 + 14 = **163 words** (≤ 275) |
| Longest scene | 28 s (scene 2, with a zoom and a 4× cut at 0:30, 0:38 and 0:44 so the picture changes every 8–10 s) |
| Product on screen | 0:06 (limit 0:10) |
| What / who / why said | 0:08–0:30 |
| Last spoken word | 2:47 (≥ 4 s before the end of the exported file) |
| Exported length | ≤ 2:58.5; check with `ffprobe` |

### 2b. Scene 10 preparation ("Built with Kiro", 18 s)

All views come from `scripts/video/kiro-scene.sh <view>`, run in a clean terminal (dark theme, font ≥ 28 pt, window
1920×1080, prompt shortened to `$`, no notifications). Record each view as its own clip; cut on the beat. Real data only.

| Shot | Length | Command | What to show and zoom |
|---|---|---|---|
| (a) The workspace | 3 s | `kiro-scene.sh tree` | `.kiro/` with agents, hooks, skills, specs, steering; slow zoom 1.0→1.15 |
| (b) A spec | 5 s | `kiro-scene.sh tasks` | `03-world-engine-core/tasks.md`: ticked tasks; zoom 1.6× on "2.2 `worldStateAt` with phases" |
| (c) Commits | 4 s | `kiro-scene.sh log` | Conventional commits scoped to specs (`feat(12-object-editor): …`) |
| (d) Skills, agents, hooks | 4 s | `kiro-scene.sh skills`, then `hooks` (2 s each) | 16 skills, 4 agents, 9 hooks, `start-session` and `write-handoff` highlighted |
| (e) Handoff | 2 s | `kiro-scene.sh handoff` | Header and the resume line "Read docs/handoff.md and continue" |

- Lower-third numbers (from `kiro-scene.sh stats`, 2026-12-04): **14 specs · 236 ticked tasks · 16 skills · 4 agents · 9 hooks ·
  732 commits**. Re-run it on the recording day and update the text.
- Run `kiro-scene.sh <view>` once before recording to check the output has no path with a username and no secret.
- Optional 3 s insert: the Kiro IDE or CLI with a spec open next to the matching commit.
- The four pills ("Specs · Steering · Skills · Agents · Hooks") enter with a 3-frame stagger and exit 8 frames before the cut.

### Fallbacks (decide before recording, not during)

| Risk | Fallback |
|---|---|
| Live upload fails on the deployed site | Record the same flow on the local build; keep one 4× clip of a past success |
| Publish moderation delays the badge | Record the store page after publishing and cut the wait; keep the badge shot as a still |
| Vocal stem leaks in scene 3 | Layers shown on *Aurora* in Living City: drums off, bass off, melody only; the line becomes "Take the drums out, keep the melody, bring it back." |
| Quest footage shaky | Use the IWER emulator capture for 8 s and keep 4 s of the real headset |
| Generated eye looks wrong | Replace scene 0 by 3 s of the staff lighting up on black; the story starts at scene 1 |

## 3. Generating the intro (scene 0, 6 s)

Generated with the author's video model of choice. Only an eye is shown, so no full face and no real person's likeness.

- **Prompt (video):** "Extreme close-up of a human eye, natural window light, 85 mm macro, shallow depth of field.
  The eyelid closes, then opens slowly. Over-ear headphones at the edge of the frame. Tiny glowing musical notes drift
  and reflect in the iris. Slow push-in. Fine skin texture, no text, no logo."
- Generate 3 variants and keep the one without eyelash or iris artefacts. Check at full size, not on the thumbnail.
- Disclose in the YouTube description: "Opening shot generated with AI; everything else is real footage."
- Music: first 6 s are a pad plus one rising sine; the first drum or bar of the song lands on the dissolve (0:06).

## 4. Ending and credits (no abrupt cut)

The video never stops in the middle of a sound or a shot:

- The last spoken word ends at 2:47, **at least 4 s before the end** of the exported file.
- The music is not cut: it is faded out over 3 s starting under the credits (or ends on its own last bar).
- Last 1.0 s of the file (2:57.5–2:58.5): the picture **fades to black** (`fade=t=out`) and the audio fades with it
  (`afade=t=out`). The 1.5 s after it is the reserve and is **not exported** (the Kiroween limit is "under three
  minutes").
- Every scene ends on a held frame of 0.3–0.5 s; every cut or dissolve is at least 8 frames long; no scene starts or ends
  mid-word. Watch the export once with sound, once muted and once at 0.5× speed.
- `ffprobe`: video and audio streams within 0.05 s of each other, total ≤ 2:58.5. Loudness −14 LUFS integrated, peak
  ≤ −1 dBTP (`motion-design` § 7).

### On-screen credits (2:49–2:57.5, 8.5 s, readable at 1080p, type ≥ 36 px)

```text
MUSIC WORLD
Hear a song. Walk inside it.

melodiscape.cloud
github.com/Tokiarivelo/-music-world
Author  Tokiarivelo

Music: "Neon Nocturne" (self-made) · Library of Congress National Jukebox (public domain)
· Free To Use Music (freetouse.com): Luke Bergs, Nebulite, Zambolino
Voice: Kokoro TTS · Built with Kiro · Intro generated with AI
```

The full list below goes in the YouTube description and the README (§ License), identical in both. It is too long to
be read in 8 s, so the screen keeps the short form above.

```text
Music
  "Neon Nocturne" — self-made (apps/api/scripts/synth_song.py)
  "Take Me Out to the Ball Game" — Harvey Hindermyer, 1908 — public domain (Library of Congress National Jukebox)
  "Everybody Loves My Baby" — Aileen Stanley, Nathaniel Shilkret, 1924 — public domain (Library of Congress National Jukebox)
  "When Alexander Takes His Ragtime Band to France" — Marion Harris, 1918 — public domain (Library of Congress National Jukebox)
  Free To Use Music (freetouse.com), credit required, only the tracks actually heard: "Aurora" — Luke Bergs,
  "Feel Alive" — Nebulite, "Machine" — Zambolino
Voice-over   Kokoro TTS (Apache-2.0)
Built with Kiro · Immersive Web SDK · Three.js · Demucs · Basic Pitch · librosa
Opening shot generated with AI; everything else is real footage.
```

## 5. Captions and delivery

- Captions burned in for the voice-over (most viewers start muted) plus an `.srt` upload; ≤ 42 characters per line, 2 lines
  max, inside the 5 % safe area and above the bottom 8 %. Generated from `cues.json`.
- Title (≤ 60 characters): "Music World: hear a song, walk inside it". Thumbnail: the staff over the Living City, three words max.
- Description: first two lines carry the pitch and the URL; then chapters (timestamps of scenes 1–11), the credits list
  above, the AI disclosure, the repo.
- Test the link logged out and on a phone; keep a local copy and a second host for the submission form.

## 6. Pre-flight checklist

- [ ] Production build runs; API reachable; demo song loads; every scene rehearsed once (scene 2 on the deployed site).
- [ ] Layer, weather and note-play panels work on *Everybody Loves My Baby* in Living City (or the *Aurora* fallback is chosen).
- [ ] UI language set to **English** (language switch in the top bar) before every take; labels read "Play with the notes" and "See my vehicle".
- [ ] Ground-plan fixes merged (circular plans: ground height, "see my vehicle" camera, car clipping), see `docs/open-questions.md`.
- [ ] Kiro footage recorded from `scripts/video/kiro-scene.sh` (§ 2b), one clip per view.
- [ ] Voice-over rendered from `cues.json` (163 words), captions exported, total ≤ 2:58.5.
- [ ] Credits (songs, models, fonts, author, repo) in the README, the outro and the YouTube description.
- [ ] Ending checked: fade-out, no cut mid-sound, audio and video lengths match, reserve not exported.
- [ ] Audit with the `video-scriptwriter` 12-point grid; motion review with the `motion-design` § 8 checklist.
- [ ] Upload to YouTube as public, test the link logged out.

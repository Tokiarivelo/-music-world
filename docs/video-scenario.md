# Demo video — scenario (roadmap 9.3)

> Draft for the human. Target **2:55**, English voice-over and captions, 1920×1080 → 1080p/30 fps H.264.
> Rules that bind it: royalty-free audio only (credits in the README and the outro), web **and** Quest footage,
> everything shown is real product footage except the 12 s intro, which is generated and must be disclosed.

## 0. How to record (so it does not crash)

| Question | Answer |
|---|---|
| Record on `melodiscape.cloud`? | Only for two short shots (the community store and the upload page), to prove it is deployed. |
| Record the rest where? | A **local production build** (`pnpm --filter web build && pnpm --filter web start`, API on localhost). No dev server (no recompile, no HMR), no network jitter, no shared CPU on the server. |
| How? | Real Chrome on the real GPU (not headless SwiftShader), 1920×1080, screen capture with ffmpeg `x11grab` or OBS, one **clip per scene** (5–25 s) so a failed take costs one clip. Disable screen blanking and notifications; close other tabs. |
| Warm up | Open each template once before the take (textures, GLB, shaders compiled); pre-load the songs; play the first 10 s before recording. |
| Perf | Pick the lighter plan if a scene drops frames; keep the weather particles for one scene only. Quest shots are recorded with the headset's own recorder (Meta Quest 3, 1 take per scene). |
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
- Use, with credit: *Neon Nocturne* (self-made, the default world), and the three Free To Use tracks already in the
  library (`apps/api/seed/songs.json`: Luke Bergs *Aurora*, Zambolino *Machine*, Nebulite *Feel Alive*), plus *Passion*.
  The Eric Clapton entry is `is_public: false` — never on screen.
- **Added to the library (vocals, public domain, Library of Congress National Jukebox):** *Take Me Out to the Ball
  Game* (Harvey Hindermyer, 1908), *Everybody Loves My Baby* (Aileen Stanley, 1924), *When Alexander Takes His
  Ragtime Band to France* (Marion Harris, 1918). Old 78 rpm sound: the notes are less clean than on a modern track.
- **Which world for which song:** the **main demo** (scenes 1–5 and 7) is *Neon Nocturne* in **Living City**. The three
  public-domain songs open in the worlds assigned in the app (`CATALOG_WORLDS` in
  `apps/web/src/features/library/consts/library.consts.ts`): *Take Me Out to the Ball Game* → **New York Skyline**,
  *Everybody Loves My Baby* → **Living City**, *When Alexander Takes His Ragtime Band to France* → **Star Bastion**.
  Layers, weather, note play and mode changes are shown **only** on the main demo; the other three songs are seen as a
  whole (overview), with no parameter change.
- **Open point (human):** the layer demo (voice off / on) needs a song **with a vocal**. Check on freetouse.com (filter
  "vocals") or a CC0 / CC-BY sung track, upload it once, and confirm that the vocal stem is separated. If none sounds
  good, the layer demo is shown with *Aurora*: drums off, bass off, melody only.

## 2. Storyboard

| # | Time | Scene | Footage | Voice-over |
|---|---|---|---|---|
| 0 | 0:00–0:12 | **Intro, generated.** Close-up of a young woman with curly hair, tying it up with one hand, headphones on, eyes closing as the music starts. Slow push-in on her face. Her eyes open: the pupils reflect floating notes. | AI-generated video (see § 3), disclosed in the description | (none, the music swells) |
| 1 | 0:12–0:20 | **The dream.** Dissolve from her eyes into a night world: a glowing staff over the **Living City** at night. The camera pulls back from the dream until it sits inside a browser frame: the player of `melodiscape.cloud` opens, the song starts. | Edit: generated shot → real capture, the dissolve is a 1 s cross-fade with a soft bloom | "What if every song were a place?" |
| 2 | 0:20–0:35 | **The player.** Home page: click **Browse demos**, the demo list opens, *Neon Nocturne* is chosen; the **Living City** (main demo world) builds itself note by note on the staff while the song plays. | Real capture (production build) of `/play/demo?template=00000000-0000-7000-8000-000000000004` | "Music World turns any song into a living 3D world. Algorithms find every note; the world is built from them." |
| 3 | 0:35–0:55 | **Layers.** Pause. Open the layers panel: mute the **voice**, play (the vocal notes vanish from the world and from the sound), turn it back on; solo the drums, then the melody; the matching objects appear and disappear. | Real capture, Living City | "Every stem is a layer. Take the voice out, keep the drums, bring it back." |
| 4 | 0:55–1:10 | **Climate.** Change the weather: clear → rain → snow → night / sunset; the sky, the fog and the particles react while the music keeps going. | Real capture, Living City | "The climate is part of the song's mood. One tap, and the same notes live under rain or snow." |
| 5 | 1:10–1:25 | **Play the notes.** Pause the song, switch to *Jouer avec les notes* (play the notes): tap the notes in the world, each one sounds with its own pitch; resume the song. | Real capture, Living City | "Pause, and the notes are yours: touch them and they sing." |
| 6 | 1:25–1:50 | **Other demos, other worlds — overview only.** Back to **Browse demos**: *Take Me Out to the Ball Game* opens in **New York Skyline**, *Everybody Loves My Baby* in **Living City**, *When Alexander Takes His Ragtime Band to France* in **Star Bastion**. Each is shown as one wide overview shot (Explore, slow orbit, 6–7 s), the song playing. **No panel, no parameter change** in these shots. | Real capture, one clip per song | "Every song opens in its own world. Pick a demo, and it is already there." |
| 7 | 1:50–2:10 | **Switch the mode.** Explore (orbit) → *Voir mon véhicule* → ride a car on the road (cab view) → Walk (street level) → back to Explore. | Real capture, Living City | "Fly over it, ride a car through it, or walk its streets." |
| 8 | 2:10–2:30 | **Community.** `melodiscape.cloud` template store: browse the community templates (thumbnails, authors), apply one to the current song; then the editor: change the palette, **publish**; it appears in the store (moderation badge visible). | Real capture on the **deployed site** (the only live-site shot besides the upload) | "Templates are shared by the community. Build one in the editor, publish it, and anyone can play their songs in your world." |
| 9 | 2:30–2:42 | **Upload + Quest.** Drop a royalty-free MP3 on `/upload`: stage progress, the world opens (cut at 4×); then Quest 3: Enter VR, the tabletop diorama, a pinch on the panel to change template. | Real capture + Quest recorder | "Upload your own song, and step into it on a Quest." |
| 10 | 2:42–2:58 | **Outro and credits** (§ 4): the animated project icon, the title, the author, the URL and the repo, then the credits roll. The song fades out under it; the picture fades to black, never a hard cut. | Canvas scene + icon GIF frames | "Music World. Hear a song. Walk inside it." |

## 3. Generating the intro (scene 0)

Generated with the author's video model of choice; it must look like a real person, so keep it short and well lit.

- **Prompt (video):** "Cinematic close-up, natural light, 35 mm, shallow depth of field. A young woman in her
  twenties with voluminous curly hair gathers it into a high bun with a hair tie, over-ear headphones around her neck
  then pulled onto her ears. She closes her eyes as music starts, a faint smile. Slow push-in. Warm window light,
  fine skin texture, no text."
- **Frame for the dream (image-to-video):** the same face, eyes open, neon reflections in the irises, then a drifting
  staff of glowing notes. Generate 3 variants, keep the one without hand or hair artefacts.
- Disclose in the YouTube description: "Opening sequence generated with AI; everything else is real footage." Do not
  use a real person's likeness.

## 4. Ending and credits (no abrupt cut)

The video must never stop in the middle of a sound or a shot:

- The last spoken line ends **at least 4 s before the end**. The music is not cut: it is **faded out over 3 s** (or
  ends on its own last bar), starting under the credits.
- Last 1.0 s: the picture **fades to black** (`fade=t=out`), the audio fades with it (`afade=t=out`); then **0.5 s of
  black and silence** so players and YouTube do not clip the end.
- Every scene ends on a **held frame of 0.3–0.5 s** and every cut or dissolve is at least 8 frames long; no scene
  starts or ends mid-word. Check the exported file in full once, with sound, before uploading.
- Total length is checked with `ffprobe` (video and audio streams within 0.05 s of each other, ≤ 2:58).

### Credits screen (shown 8–10 s, readable at 1080p)

```text
MUSIC WORLD
Turn any song into a living 3D world — in the browser and in VR

Author    Tokiarivelo
Repo      github.com/Tokiarivelo/-music-world
Try it    melodiscape.cloud

Music
  "Neon Nocturne" — self-made (apps/api/scripts/synth_song.py)
  "Take Me Out to the Ball Game" — Harvey Hindermyer, 1908 — public domain (Library of Congress National Jukebox)
  "Everybody Loves My Baby" — Aileen Stanley, Nathaniel Shilkret, 1924 — public domain (Library of Congress National Jukebox)
  "When Alexander Takes His Ragtime Band to France" — Marion Harris, 1918 — public domain (Library of Congress National Jukebox)
  Free To Use Music (freetouse.com), credit required, only the tracks actually heard: "Aurora" — Luke Bergs,
  "Feel Alive" — Nebulite, "Machine" — Zambolino
Voice-over   Kokoro TTS (Apache-2.0)
Built with Kiro · Immersive Web SDK · Three.js · Demucs · Basic Pitch · librosa
Intro sequence generated with AI
```

Keep the list identical in the README (§ License) and in the YouTube description.

## 5. Pre-flight checklist

- [ ] Production build runs; API reachable; demo song loads; every scene rehearsed once.
- [ ] Layer, weather and note-play panels all work on the chosen vocal song.
- [ ] Ground-plan fixes merged (circular plans: ground height, "see my vehicle" camera, car clipping) — see `docs/open-questions.md`.
- [ ] Voice-over rendered from `cues.json`, captions exported, total ≤ 2:58.
- [ ] Credits (songs, models, fonts, author, repo) in the README, the outro and the YouTube description.
- [ ] Ending checked: fade-out, no cut mid-sound, audio and video lengths match.
- [ ] Upload to YouTube as public, test the link logged out.

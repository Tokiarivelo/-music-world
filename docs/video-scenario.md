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
- **Open point (human):** the layer demo (voice off / on) needs a song **with a vocal**. Check on freetouse.com (filter
  "vocals") or a CC0 / CC-BY sung track, upload it once, and confirm that the vocal stem is separated. If none sounds
  good, the layer demo is shown with *Aurora*: drums off, bass off, melody only.

## 2. Storyboard

| # | Time | Scene | Footage | Voice-over |
|---|---|---|---|---|
| 0 | 0:00–0:12 | **Intro, generated.** Close-up of a young woman with curly hair, tying it up with one hand, headphones on, eyes closing as the music starts. Slow push-in on her face. Her eyes open: the pupils reflect floating notes. | AI-generated video (see § 3), disclosed in the description | (none, the music swells) |
| 1 | 0:12–0:20 | **The dream.** Dissolve from her eyes into a night world: a glowing staff over a neon city. The camera pulls back from the dream until it sits inside a browser frame: the player of `melodiscape.cloud` opens, the song starts. | Edit: generated shot → real capture, the dissolve is a 1 s cross-fade with a soft bloom | "What if every song were a place?" |
| 2 | 0:20–0:35 | **The player.** Library, a song is chosen, the world builds itself note by note on the staff while the song plays. | Real capture (production build) of `/play/demo` | "Music World turns any song into a living 3D world. Algorithms find every note; the world is built from them." |
| 3 | 0:35–0:55 | **Layers.** Pause. Open the layers panel: mute the **voice**, play (the vocal notes vanish from the world and from the sound), turn it back on; solo the drums, then the melody; the matching objects appear and disappear. | Real capture | "Every stem is a layer. Take the voice out, keep the drums, bring it back." |
| 4 | 0:55–1:10 | **Climate.** Change the weather: clear → rain → snow → night / sunset; the sky, the fog and the particles react while the music keeps going. | Real capture | "The climate is part of the song's mood. One tap, and the same notes live under rain or snow." |
| 5 | 1:10–1:25 | **Play the notes.** Pause the song, switch to *Jouer avec les notes* (play the notes): tap the notes in the world, each one sounds with its own pitch; resume the song. | Real capture | "Pause, and the notes are yours: touch them and they sing." |
| 6 | 1:25–1:50 | **Switch the world.** From the library or the template picker: neon nocturne → living city → enchanted realm / nemo reef; then the same city on another ground plan (wheel, island, citadel). Fast cuts, 3 s each, always the same song. | Real capture | "Same song, another world. Pick a template, pick a ground plan." |
| 7 | 1:50–2:10 | **Switch the mode.** Explore (orbit) → *Voir mon véhicule* → ride a car on the road (cab view) → Walk (street level) → back to Explore. | Real capture | "Fly over it, ride a car through it, or walk its streets." |
| 8 | 2:10–2:30 | **Community.** `melodiscape.cloud` template store: browse the community templates (thumbnails, authors), apply one to the current song; then the editor: change the palette, **publish**; it appears in the store (moderation badge visible). | Real capture on the **deployed site** (the only live-site shot besides the upload) | "Templates are shared by the community. Build one in the editor, publish it, and anyone can play their songs in your world." |
| 9 | 2:30–2:45 | **Upload + Quest.** Drop a royalty-free MP3 on `/upload`: stage progress, the world opens (cut at 4×); then Quest 3: Enter VR, the tabletop diorama, a pinch on the panel to change template. | Real capture + Quest recorder | "Upload your own song, and step into it on a Quest." |
| 10 | 2:45–2:55 | **Outro.** Logo, URL `melodiscape.cloud`, repo, music and model credits, "Built with Kiro". | Canvas scene | "Music World. Hear a song. Walk inside it." |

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

## 4. Pre-flight checklist

- [ ] Production build runs; API reachable; demo song loads; every scene rehearsed once.
- [ ] Layer, weather and note-play panels all work on the chosen vocal song.
- [ ] Ground-plan fixes merged (circular plans: ground height, "see my vehicle" camera, car clipping) — see `docs/open-questions.md`.
- [ ] Voice-over rendered from `cues.json`, captions exported, total ≤ 2:58.
- [ ] Credits (Free To Use Music tracks, models, fonts) in the README, the outro and the YouTube description.
- [ ] Upload to YouTube as public, test the link logged out.

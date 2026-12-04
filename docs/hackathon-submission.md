# Music World — submission text

## Elevator pitch (max 200 characters)

> Turn any song into a 3D world you can walk through in VR. Algorithms detect the notes, AI interprets the mood, and the world dances to the music.

Alternatives:

> Music World turns any song into a living 3D world you can walk through in VR: notes become landscapes, and AI interprets the mood.

> Walk inside your music: any song becomes a 3D world, built from its real notes and shaped by AI, in your browser and in VR.

Thumbnail: `assets/thumbnail.png` (1280×720, generator: `assets/thumbnail-gen.py`).

Animated GIF: [`apps/web/public/brand/icon-animated.gif`](../apps/web/public/brand/icon-animated.gif)
(public link once merged to `main`:
<https://github.com/Tokiarivelo/-music-world/raw/main/apps/web/public/brand/icon-animated.gif>).

![Music World animated icon](../apps/web/public/brand/icon-animated.gif)

---

## Project Story

### Inspiration

Music is the most immersive art we have, yet we mostly experience it as a flat waveform or a spinning visualizer
that reacts to volume and forgets everything else. We wanted to see a song the way a composer reads it: every note
placed, every chord a colour, every section a different place.

The seed was a single image: a glowing musical staff curving across a dark, cracked plate, with notes dropping onto
the terrain and a neon city growing from them. We asked ourselves what it would take to make that image *real*: for
any song, walkable, in a browser or on a Meta Quest headset, and shaped by whoever wants to publish their own
look as a template.

### What it does

1. You upload a song (MP3, WAV or FLAC).
2. The backend analyses it: notes, chords, tempo, key, energy, sections and lyrics.
3. An LLM reads a *text summary* of that analysis and proposes a world template. You can also pick a community
   template or the default `neon-nocturne` look.
4. While the song plays, notes slide along a glowing staff, drop onto the terrain and build the world piece by piece.
5. You explore with the mouse, or step inside with a Meta Quest through WebXR.

### How we built it

**Algorithms find the notes; the LLM only interprets.** Detecting pitch, chords, tempo and key is a signal-processing
problem, so it is never delegated to a language model. The Python API separates stems with Demucs, transcribes notes
with Spotify Basic Pitch, and extracts rhythm and harmony with librosa. A MIDI pitch $p$ maps to a frequency

$$ f(p) = 440 \cdot 2^{\frac{p-69}{12}} $$

and that same pitch drives the height, colour and position of what the note builds. The LLM (Meta Muse Spark, or
Claude on Amazon Bedrock, switchable per request) only sees a short textual summary and answers with JSON.
That JSON is **data**: it is validated against a schema, never executed, and replaced by the default template
if it is invalid.

**The world is a pure function of time.** The renderer never keeps hidden state between frames:

$$ \text{world}(t) = \texttt{worldStateAt}(\text{plan},\, t), \qquad t = \text{audio clock} $$

Every animation is derived from $t - t_{\text{spawn}}$, and all randomness comes from one seeded PRNG. The result is
that the same audio, template and seed always produce the same world, and seeking anywhere in the song shows exactly
the world at that moment. No LLM is ever called during playback.

**Stack.** Next.js and TypeScript for the web app; the Immersive Web SDK (IWSDK) on Three.js for 3D and WebXR; FastAPI,
Redis/arq workers and PostgreSQL for analysis jobs; everything deployed with Docker Compose and Caddy (HTTPS) on a
single OVHcloud instance. Templates are closed, validated recipes (a fixed list of shape operations or validated
GLB models), so a community template can restyle the world but can never run code. Authored 3D models (animals,
plants, buildings) are modelled with headless Blender and budgeted for VR.

### Challenges we ran into

- **Time is the only truth.** Browsers drift; audio does not. We had to forbid `setTimeout` for anything visual and
  derive every event from the audio clock, which also made seeking and replays exact.
- **Determinism with a creative system.** Letting an LLM design worlds while keeping the output reproducible and safe
  meant treating its answer as untrusted data, caching it per (audio hash, prompt version), and always having a
  deterministic mock to fall back on, so a missing key or a failing model never breaks the demo.
- **A world that looks like a world.** Early results were scattered objects on a flat slab at inconsistent scales.
  We built one shared base (land, sea, air, sky) that every template stands on, with a single scale and timing.
- **Staying inside a headset's budget.** A Quest has a tight triangle and draw-call budget, so shapes are instanced,
  models are budgeted, and each XR change is checked on desktop XR emulation and on a real device.
- **Licences.** The repository is MIT, so every dependency was checked (no GPL/AGPL); Blender is used only as an
  external tool and never linked or shipped.

### What we learned

- Separating *detection* (deterministic algorithms) from *interpretation* (an LLM) makes an AI-driven product
  trustworthy: the model can be creative without being able to break anything.
- A pure function of time is a superpower: seeking, replays, tests (including property-based ones) and
  multi-device consistency all come for free.
- Constraints such as a performance budget, a closed template format and a fallback for every external service
  shape a better product, not a smaller one.

### What's next

Walking at full scale in VR, more community templates, live microphone input and video export.

---

## Built with (max 25 tags)

`typescript`, `python`, `nextjs`, `react`, `threejs`, `webxr`, `iwsdk`, `meta-quest`, `fastapi`, `pydantic`,
`postgresql`, `redis`, `docker`, `caddy`, `ovhcloud`, `blender`, `demucs`, `basic-pitch`, `librosa`, `meta-muse`,
`amazon-bedrock`, `zod`, `zustand`, `vitest`, `pytest`

Copy-paste (comma separated): typescript, python, nextjs, react, threejs, webxr, iwsdk, meta-quest, fastapi, pydantic, postgresql, redis, docker, caddy, ovhcloud, blender, demucs, basic-pitch, librosa, meta-muse, amazon-bedrock, zod, zustand, vitest, pytest

---

## Project Media — image gallery (JPG/PNG/GIF, 5 MB max, 3:2 recommended, up to 15)

All images are 1800×1200 (3:2) PNG files, under 700 KB each, in `assets/gallery/`
(generator: `assets/gallery/gallery-gen.py`). Suggested upload order:

1. `assets/gallery/01-hero.png` — title scene: notes turning into a 3D city
2. `assets/gallery/02-pipeline.png` — from song to world, in five steps
3. `assets/gallery/03-notes-to-city.png` — notes → crystals → towers → city
4. `assets/gallery/04-time-function.png` — the world as a pure function of time (seek anywhere)
5. `assets/gallery/05-templates.png` — one song, any look (templates)
6. `assets/gallery/06-browser-vr.png` — browser or Meta Quest
7. `assets/gallery/07-tech.png` — detect, interpret, render, deploy
8. `apps/web/public/brand/icon-animated.gif` — animated icon

Note: these are illustrations. Add 2–3 real screenshots of the running app (default world, Walk view, editor) before submitting.

## Video — YouTube title and description

**Link:** https://youtu.be/trMNqiBFbUs

**Title:** Music World: hear a song, walk inside it

```text
Music World turns any song into a living 3D world you can explore in the browser and in VR.
Try it: https://melodiscape.cloud

Algorithms find every note, chord and beat; an AI only reads the mood and never invents a note. The same song always builds the same world. Mute a layer (vocals, drums, bass), change the weather, play the notes yourself, fly over the city, ride a car, the metro or the cable car, or walk its streets. Anyone can build a template, publish it to the community store and let others play their songs in it.

Chapters
0:00 Music World
0:04 Every song is a place
0:20 Add a song: notes, chords and beats
0:34 Layers: take the voice out
0:49 Climate: rain, storm, sunset, night
1:01 Play with the notes
1:11 Every song opens in its own world
1:25 Explore, ride a car, the metro, the cable car, walk
1:42 Community store
1:55 Built with Kiro: specs, steering, skills, agents, hooks
2:13 Credits

Music
  "Everybody Loves My Baby" — Aileen Stanley, Nathaniel Shilkret, 1924 — public domain (Library of Congress National Jukebox)
  "Take Me Out to the Ball Game" — Harvey Hindermyer, 1908 — public domain (Library of Congress National Jukebox)
  "When Alexander Takes His Ragtime Band to France" — Marion Harris, 1918 — public domain (Library of Congress National Jukebox)
  "Neon Nocturne" — self-made
Voice-over: Kokoro TTS (Apache-2.0), a synthetic voice.
Built with Kiro · Three.js · Immersive Web SDK · Demucs · Basic Pitch · librosa
Everything shown is real footage of the app.

Code: https://github.com/Tokiarivelo/-music-world
Author: Tokiarivelo
```

## Testing instructions (private: judges and Devpost managers only)

Replace `<PUBLIC_URL>` with the deployed address before submitting (README still says `TODO(deploy)`).

```text
No credentials are needed. The demo, the AI world director, the template store and VR all work without an account.

Web (desktop Chrome, Edge or Firefox; headphones recommended):
1. Open <PUBLIC_URL>/play/demo and press Play. Notes slide along the staff, land and build the city in time with the song.
   Space = play/pause, Left/Right arrows = seek 5 s (the world jumps straight to that moment). Press ? for all shortcuts.
2. Press "Generate world with AI". The director suggests a new world, and a label shows which provider and model made it.
   If no provider can be reached, a built-in director answers, so this step always works.
3. Open <PUBLIC_URL>/templates, pick "Kiroween Pumpkin Night" or "Nemo Reef", then press "Use this template".
4. Optional: in /editor, edit a copy of any template and see it change live over the demo song.
5. Optional: /upload an MP3, WAV or FLAC (up to 25 MB, up to 3 min). Analysis runs on CPU and takes a few minutes per song.
   Progress is shown for each stage, then your song's world opens.

Meta Quest:
Open <PUBLIC_URL>/play/demo in Quest Browser and press "Enter VR". The world appears as a tabletop model in front of you.
A/X = play/pause, thumbstick = seek, grip = recenter. Pinch with your left hand to play or pause.
The floating panel has play, seek, the template picker and Exit VR.

Accounts (optional, only for publishing a template to the store):
Use "Continue with Google" at /sign-in with any Google account. No test account is needed.

Without the public URL: clone the repo, run `pnpm install` then `pnpm -C apps/web dev`, and open
http://localhost:3000/play/demo. That runs the demo song without a backend.
Full setup: README.md, "Run locally".
```

## How the project meets the main technology requirement (Kiro)

Source of facts: `KIRO_USAGE.md` (summary and dated session log) and the `.kiro/` folder.

```text
Music World was built spec-first on Kiro. The .kiro/ folder runs the project: every requirement, rule, workflow and
agent role is written there, and every coding session loaded it.

Specs (.kiro/specs/, 14 specs)
Each feature has requirements.md (EARS), design.md and tasks.md. Tasks cite requirement ids. The features range from
foundation, music analysis, world engine, default template, AI world director, template store and XR mode through
editor, moderation, editable notes, object editor, authored 3D models and base plans.
236 tasks are ticked and 15 are open. The open ones are mostly human checks: a real Quest headset, live credentials and
the server. Each task got exactly one commit ("<spec>: <task> <summary>"), so the git history maps 1:1 to tasks.md.
When the code departed from the design, an "As built" section recorded it in the same commit.

Steering (.kiro/steering/, 15 files)
rules.md is the single source of truth. Always-included files cover product vision, stack and non-negotiable rules,
structure, coding standards, handoff and documentation. File-match files load only for the area being edited
(backend architecture, API routes, frontend, IWSDK/WebXR, LLM director, tests, infrastructure, environment).
We also made steering executable: scripts/agents/validate-architecture.sh checks the rules on every `make check`
(Clean Architecture boundaries, a pure world engine, no secrets in the web app).

Custom agents (.kiro/agents/, 4)
- world-builder owns the 3D engine and the XR mode.
- audio-analyst owns the Python analysis pipeline.
- ai-director owns the LLM providers, prompts and output validation.
- reviewer is read-only and did the whole-app security review.
Who owns each task is recorded in docs/handoff.md, so two agents never work on the same task.

Skills (.kiro/skills/, 16)
Reusable step-by-step workflows:
- start / handoff open and close every session.
- new-api-module and new-web-feature add a backend context or a web feature.
- analysis-stage, llm-provider, shape-kind, world-base, world-template and blender-3d-models build the music, AI and 3D parts.
- xr-verify checks XR in the emulator and on a Quest.
- design-system, motion-design and video-scriptwriter cover UI, animation and the demo video.
- review-change and deploy-ovh review a change and deploy it.
Every agent invokes them automatically when a task matches.

Hooks (.kiro/hooks/, 9)
- On save: run the architecture validator; run the engine property tests when the engine changes; regenerate the
  JSON schemas when a pydantic schema changes; review director code for data-only LLM output and spend caps; check
  that pages stay thin.
- After each task (postTaskExecution): update the docs and the handoff.
- Manual: start a session, write the handoff, update the Kiro usage log.
Honest note: most sessions ran in a terminal agent that loads the same .kiro/ files, and file-save hooks do not fire
there. The same checks ran on every task through `make check` instead.

Property-based testing
- fast-check guards the web engine, player clock and XR helpers.
- Hypothesis guards analysis, upload, director and template store.
Key properties:
- worldStateAt(plan, t) is deterministic and pure; seeking equals playing frame by frame.
- Any LLM JSON is either rejected or renderable.
- The analysis invariants always hold.
Hand-made mutants proved the properties actually catch bugs. They found 3 real data-loss bugs (for example, a
floating-point rounding error that silently dropped the last note of a song) and 6 weak or vacuous properties.

MCP
world-builder is set to load the workspace MCP config and to check IWSDK API names against Meta's docs. In practice,
IWSDK and IWER APIs were checked against the installed typings and sources. No MCP call is recorded.

Powers
Not used.

Shared rules across agents
CLAUDE.md and AGENTS.md only point to .kiro/steering/rules.md, and .claude/skills is a link to .kiro/skills. Kiro and
any other agent therefore follow one set of specs, steering and skills. Any session resumes from one line:
"Read docs/handoff.md and continue."

Full write-up with numbers and the session log: KIRO_USAGE.md in the repository.
```

## Pre-existing code or work disclosure

```text
Music World is a new project. The repository started on 2026-11-23, during the hackathon. Its first commit holds only
the project design and the Kiro setup, and all application code was written after that. We used no boilerplate,
starter kit, template repository or earlier project of ours: every app was set up from scratch (Next.js app, FastAPI
service, Docker Compose / Caddy infra, Makefile, schema pipeline).

Third-party work we used, unmodified unless stated:

Libraries and models (standard, permissive licences; full table in README.md "License"):
- Immersive Web SDK (@iwsdk/core) and IWER (Meta, MIT): WebXR runtime and Quest emulator
- three.js, three-bvh-csg, three-mesh-bvh, Next.js, React, zod, fast-check (MIT)
- Demucs (Meta, MIT): stem separation
- Basic Pitch (Spotify, Apache-2.0): note transcription, using its bundled pretrained ONNX model
- librosa, PyTorch, onnxruntime, soundfile, Hypothesis (permissive)
- AI world director: Meta Muse and Claude on Amazon Bedrock, called through their APIs

Fonts:
- Bravura (Steinberg, SIL OFL 1.1): clef and note glyph outlines on the musical staff
- Inter (SIL OFL 1.1): MSDF text in the VR panel

Images and textures (CC0 / public domain; sources listed in each folder's LICENSE.md):
- Sky photos and the night environment map: Poly Haven HDRIs (Greg Zaal, Jarod Guest), tone-mapped by our script
- Bark, foliage, metal, paint and rock detail textures: ambientCG materials, resized and turned into detail, normal and
  roughness maps by our scripts

Music (public domain recordings, Library of Congress National Jukebox):
- "Everybody Loves My Baby" (Aileen Stanley, 1924)
- "Take Me Out to the Ball Game" (Harvey Hindermyer, 1908)
- "When Alexander Takes His Ragtime Band to France" (Marion Harris, 1918)
The demo song "Neon Nocturne" is our own, synthesised by apps/api/scripts/synth_song.py.

Video voice-over: Kokoro TTS (Apache-2.0).

Made by us during the hackathon:
- All application code: the analysis pipeline, the world engine, XR mode, the director, the store, the editors and
  the infra
- All 3D models, generated in headless Blender by our own scripts from primitives (no downloaded models)
- The default "neon nocturne" look, built from one mood reference image
- The world templates
- The gallery images
- The demo video
```

## Bonus prizes entered

| Bonus prize | Enter? | What the form needs |
|---|---|---|
| Social Blitz | **Yes**, once posted | URL of a public post that **starts with** `#KiroweenHackathon26`. Link: `TODO(social)` |
| Bonus Blog | **Yes**, once published | URL of a public blog post **about Kiro**, published during the submission period. Link: `TODO(blog)` |
| Best Kiro Crew | No | Needs a separate "Kiro Crew" app repo; Music World is not one |
| Startup | Only if true | You are a founder; LinkedIn profile and startup website. Nothing in the repo says Music World is a startup |
| Best Student Project | Only if true | Every team member is enrolled: LinkedIn, student e-mail, year, degree, school |

Personal details (LinkedIn, student e-mail) go straight into the private form, never into this repository.

Drafts: `docs/submission.md` § 3 (social post) and § 4 (blog post outline).

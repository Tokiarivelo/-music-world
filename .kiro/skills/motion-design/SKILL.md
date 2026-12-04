---
name: motion-design
description: Motion design for Music World in three places — the demo video (cuts, dissolves, titles, captions, credits, audio mix, export), the web UI (transitions, micro-interactions, reduced motion) and the 3D world (note spawn, camera moves, fx timing). Gives timing, easing, choreography and frame-accurate ffmpeg/canvas recipes. Use when editing or rendering the demo video, designing any animation or transition, tuning an easing or duration, or reviewing "does it feel right". Invoke automatically when this applies, without being asked, whatever the agent.
---

# Motion design

One idea: **motion explains, it never decorates.** Every movement answers "what changed, where should I look next?".
Pair with `video-scriptwriter` (what the video says) and `design-system` (UI tokens). World motion stays a pure
function of time (`worldStateAt(plan, t)`, audio clock): never add `setTimeout` or frame-dependent state.

## 1. Principles (the 12 Disney principles, reduced to what we use)

| Principle | Rule here |
|---|---|
| Slow in / slow out | Never `linear` for movement. Enter `cubic-bezier(0, 0, 0.2, 1)`, exit `cubic-bezier(0.4, 0, 1, 1)`, move `cubic-bezier(0.4, 0, 0.2, 1)`. Linear only for loops (rotation, scrolling credits) and opacity cross-fades. |
| Anticipation | A 4–8 px (or 2–3 frame) counter-move before a big action (panel opening, camera push). |
| Follow-through / overlap | Children stop after the parent; stagger siblings 30–60 ms (UI) or 3–5 frames (video). |
| Staging | One focal point per shot. Dim or blur the rest; the eye goes where the movement is. |
| Arcs | Camera and cursor paths curve; no straight robotic lines. |
| Timing | Sets the mood: fast = urgent, slow = calm. Sync to the music grid when the song is on screen. |
| Secondary action | Bloom, particles, glow pulses support the main move; never compete with it. |
| Appeal / restraint | If two things move that do not need to, stop one. |

## 2. Timing table

| Thing | Duration | Easing |
|---|---|---|
| Hover / press feedback | 80–150 ms | ease-out |
| Panel, menu, toast in | 200–300 ms | enter curve |
| Panel, toast out | 150–200 ms (faster than in) | exit curve |
| Page / mode change (Explore → Walk) | 400–600 ms, camera on an arc | standard |
| Video cut | 0 frames, on an action or a beat | — |
| Video dissolve | 8–24 frames at 30 fps (0.27–0.8 s); 8 is the floor | linear opacity |
| Title in | 12–18 frames, out 8–12 | enter / exit |
| Held frame at a scene end | 9–15 frames (0.3–0.5 s) | — |
| Fade to black at the end | 30 frames, audio fade in step | linear |

Reading time for any on-screen text: 0.3 s per word + 1 s, and never under 1.5 s. Caption lines ≤ 42 characters, 2 lines max.

## 3. Choreography of a shot (the "motion beat")

1. **Settle** (0.3 s): the frame is still; the viewer reads where they are.
2. **Cue** (voice or sound): the thing to watch is named or heard.
3. **Move** (the action, one at a time): cursor travels on an arc, click, result.
4. **Hold** (0.5–1 s): let the result be seen before the next cut. Most amateur demos cut here too early.

Cursor: show it, enlarge it 1.3×, glide 0.4–0.7 s with ease-in-out, a click ripple (150 ms). No teleporting, no
shaking. Zoom into small UI (scale 1.4–1.8×, 0.5 s) instead of asking the viewer to squint at 1080p.

## 4. Music sync (our unfair advantage)

- Cut on a beat or a downbeat of the song on screen (`AnalysisResult` tempo → `60 / bpm` s per beat). Offsets of more than 2 frames feel wrong.
- Reveal the title or a world change on bar 1 of a section (`sections` in the analysis).
- Whooshes land **before** the cut by 2–4 frames; impacts land **on** it.
- Voice-over never competes with the vocal of the song: duck the music to −18 dB under speech and bring it back over 0.4 s (attack 0.1 s).

## 5. Web UI rules

- Animate `transform` and `opacity` only. No layout properties (`width`, `top`), no `filter` animation on big areas.
- Durations and easings come from design tokens (`design-system`); never inline magic numbers.
- Honour `prefers-reduced-motion: reduce`: replace movement with a 100 ms fade, stop particles and parallax, keep state changes visible.
- Never block input for an animation; every transition is interruptible.
- Loading: skeleton or the stage progress of the analysis, never a bare spinner over 1 s.

## 6. 3D world rules

- Note spawn / fall: `fallDuration` and `lookahead` from the template (`world-base`: 5.0 / 1.2). Ease the landing (overshoot ≤ 8 %).
- Camera moves are authored as keyframes of `t`, so seeking shows exactly the same shot. Max angular speed 30°/s in VR (comfort); no camera motion unrelated to the head in VR.
- Particles and bloom: budget first (`tech.md`); one weather system per shot when recording.
- Never animate with `Math.random`: use `engine/prng.ts`.

## 7. Video recipes (ffmpeg, 1920×1080, 30 fps)

```bash
# Cross-fade of 0.8 s between two clips (offset = length of clip A − 0.8)
ffmpeg -i a.mp4 -i b.mp4 -filter_complex "xfade=transition=fade:duration=0.8:offset=4.2" out.mp4
# Fade to black (video + audio) for the last second of a 60 s file
ffmpeg -i in.mp4 -vf "fade=t=out:st=59:d=1" -af "afade=t=out:st=59:d=1" out.mp4
# Duck music under the voice (voice = sidechain)
ffmpeg -i music.wav -i voice.wav -filter_complex "[0][1]sidechaincompress=threshold=0.03:ratio=8:attack=100:release=400[m];[m][1]amix=inputs=2:normalize=0" mix.wav
# Loudness for YouTube: integrated −14 LUFS, true peak ≤ −1 dBTP (two passes: measure, then apply)
ffmpeg -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null -
# Slow push-in (Ken Burns) on a still, 5 s
ffmpeg -loop 1 -i still.png -vf "zoompan=z='min(zoom+0.0008,1.12)':d=150:s=1920x1080:fps=30" -t 5 push.mp4
```

Final encode: H.264 High, `-crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart`, AAC 192 kbps, 48 kHz.
Render canvas scenes (splash, outro, credits) to frames with the `mitsinjo-grid` `render-canvas.cjs` and keep every
animation as a pure function of the frame number (same rule as the world).

## 8. Review checklist (watch the export once with sound, once muted, once at 0.5× speed)

- [ ] Every movement has a reason; nothing moves while the viewer must read.
- [ ] No linear easing on movement; exits are faster than entries.
- [ ] Every cut or dissolve is on a beat, an action or a sentence boundary; none is shorter than 8 frames.
- [ ] Each scene has a settle at the start and a hold at the end.
- [ ] Text is on screen long enough (§ 2) and inside the safe area (5 % margin; keep captions out of the YouTube control bar, bottom 8 %).
- [ ] No flash faster than 3 per second (photosensitivity); bloom bursts are softened.
- [ ] Voice at −16 to −14 LUFS short-term, music ducked, final −14 LUFS integrated, peak ≤ −1 dBTP.
- [ ] Muted playback still tells the story (captions + visible cause and effect).
- [ ] The end fades: no cut in the middle of a sound.

Sources: Disney's 12 principles applied to UI ([Uxcel](https://uxcel.com/blog/12-principles-of-animation-a-guide-to-motion-design-133)),
web easing curves ([animation-principles](https://github.com/dylantarre/animation-principles/blob/main/docs/01-by-domain/web-motion-design.md)),
YouTube loudness near −14 LUFS ([Hollyland](https://store.hollyland.com/blogs/creator-hub/normalize-audio-on-youtube)).

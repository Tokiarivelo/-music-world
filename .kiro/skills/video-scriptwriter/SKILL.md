---
name: video-scriptwriter
description: Write, restructure and audit the Music World demo video (hackathon pitch, product demo, trailer) as a scriptwriter would — one message, hook in 10 s, problem, proof, judging-criteria coverage, voice-over budget in words, two-column script, shot list, captions, credits, disclosure, YouTube description. Use when writing or reviewing docs/video-scenario.md, a voice-over, a storyboard, a Devpost video, a README GIF or any narrated demo. Invoke automatically when this applies, without being asked, whatever the agent.
---

# Video scriptwriter

The video is often the first thing a judge sees and sometimes the only thing
([Devpost](https://info.devpost.com/blog/6-tips-for-making-a-hackathon-demo-video)). It must answer in 30 s: what is it,
who is it for, does it work. Pair with `motion-design` (how it moves) and `hackathon-submission.md` (rules).

## 1. Before writing: fix five things in one line each

| Item | Music World answer (update if the product changes) |
|---|---|
| Viewer | A judge with 60 s of patience and no install; secondary: a music lover |
| One message | "Hear a song. Walk inside it." Any song becomes a living 3D world, in the browser and in VR. |
| The pain / the gap | Music is heard, never seen as a place; visualisers react to volume, not to notes |
| The proof | Real footage, real notes found by algorithms, a community, a Quest |
| The ask | Try it at the URL |

Read the contest rules first (length, language, what must be on screen). Kiroween: video **under 3 minutes**, shows the
project working; judging covers value, **implementation of Kiro**, creativity. Re-check on the Devpost rules page.

## 2. Structure (3 minutes max, we aim 2:40–2:45)

| Beat | Time | Job | Words |
|---|---|---|---|
| Hook | 0:00–0:10 | A striking image or a question; **product visible by second 5–10** | ≤ 10 |
| What + who | 0:10–0:30 | Name it, say the problem and for whom | ~35 |
| Core proof | 0:30–1:45 | The one "wow" the viewer came for, shown whole, in real footage | ~90 |
| Depth | 1:45–2:20 | 2–3 more capabilities, one sentence each, **each shown, none listed** | ~60 |
| Built with Kiro | 2:20–2:35 | Specs, steering, skills, agents, hooks: show the real `.kiro/` and a spec task turning into a commit | ~35 |
| Close | 2:35–2:45 | Result line + one ask (URL) + credits | ~15 |

Cut features before cutting proof: 2–3 features shown well beat ten named.

## 3. Words budget

Voice-over 130–150 words per minute is the ceiling; for a music-led piece aim at **100 words per minute** so the song
breathes. 2:45 → about 275 words maximum, 170–220 typical. Count with `wc -w` on the voice column only.

## 4. Writing the voice-over

- Write for the ear: short sentences, concrete nouns, active verbs, contractions. Read it aloud and time it.
- One idea per sentence; the line says what the eye cannot (the why), never what the eye sees ("now I click Play").
- The line arrives **0.3–0.5 s after** the action starts, never before the thing exists on screen.
- Use the viewer's words: "song", "world", "notes". No internal jargon in the voice (stems, ShapeRecipe, worldStateAt); put it in captions or the description.
- Specific numbers beat adjectives: "every note found by algorithms, none invented by AI" is stronger than "powerful".
- Write it yourself; use AI only to tighten. Generic AI prose makes submissions sound alike.
- Silence is a tool: leave 2–3 s of pure music after the biggest moment.
- English only (hackathon rule); the UI shown must be in English too (check language labels before recording).

## 5. Script format (two columns, before anyone records)

| # | Time | Picture (exact action, route, take length) | Voice (words) | On-screen text | Sound |
|---|---|---|---|---|---|

Add the **shot list** (one row per clip file: name, duration, setup, retake rule) and a **cue file** (`cues.json`) from which
voice, captions and timings are rendered: the script is data, the video is built from it.

## 6. Audit method (use it on any scenario)

Score each, 0–2, then fix the lowest first:

1. **Hook**: striking image or question in ≤ 10 s; product by ≤ 10 s.
2. **Clarity**: what / who / why within 30 s, said aloud.
3. **Proof**: the central claim is shown working, in real footage, whole, not in fragments.
4. **Focus**: one message; every scene serves it; no scene is a list.
5. **Criteria coverage**: each judging criterion has a visible moment (value, Kiro, creativity).
6. **Pacing**: a new visual idea every 8–15 s; no scene > 25 s without a change; a hold after each result.
7. **Words**: within budget; no line describes the picture.
8. **Muted test**: understandable with sound off (captions, visible cause and effect).
9. **Risk**: every live shot has a fallback; nothing depends on luck, network or a feature not yet verified.
10. **Ending**: ask, URL, credits readable; fade, no hard cut; real length under the limit with margin ≥ 10 s.
11. **Legal**: music licences, credits, AI disclosure, no real person's likeness, no third-party marks.
12. **Delivery**: loudness −14 LUFS, captions file, thumbnail, title, description, link tested logged out.

## 7. Delivery package

- **Title** (≤ 60 chars, product + promise), **thumbnail** (the staff and the city, one face-sized focal point, 3 words max).
- **Description**: first two lines carry the pitch and the URL; then chapters (timestamps), the credits list identical to the README, the AI disclosure, the repo.
- **Captions**: burned-in for the pitch (most viewers start muted) and an `.srt` upload; ≤ 42 characters per line.
- Test the link logged out and on a phone; keep a local copy and a second host (Drive) for the submission form.

## 8. Common mistakes

Starting with the team or the tech stack · explaining before showing · demoing on placeholder data · fast-forwarding the
analysis without saying so · a live-site take with no fallback · narration over a song's vocal · credits too small to read ·
exceeding the limit by a second (the submission can be rejected).

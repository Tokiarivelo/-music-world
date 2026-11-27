# Judges checklist (Kiroween 2026)

Deadline: **2026-12-04 14:00 PT**. Category: **Frankenstein**. Status of the audit done on 2026-11-27.

## What each judge looks for

| Judge | Looks for | Status |
|---|---|---|
| Vivek Velso (CTO, AWS Hero) | A real problem solved; "I would not have built this before Kiro" | Strong base (12 specs, 9 hooks, 13 skills, 4 agents, property tests). The "Kiro made it possible" argument must be stated explicitly. |
| Floor Mesters (UX, Kiro) | Mischief in the UI (guiding ghost, funny error) while the next step stays obvious | **Done.** Added `GhostGuide` (upload page, empty playlist/store, alert errors) and playful, actionable error/loading copy in `en/*.json` (`fr`/`mg` keys synced). |
| Sameer Ali (coding.kitty) | Outlives the hackathon: open source, learner resources, community use | **Done.** MIT, README, template store, and [`docs/create-template.md`](create-template.md) guide. |

## Kiro visibility

- [x] `/.kiro` at the repo root, not git-ignored (`.gitignore` line 1 says so).
- [x] README section "Built with Kiro" names specs, steering, skills, agents, hooks.
- [ ] Devpost description names the Kiro features used (specs, steering, hooks, skills, custom agents, property tests).
- [ ] "Kiro" added to "Built With" on the Devpost form.
- [ ] Demo video shows Kiro on screen: a spec, **a hook**, the steering docs (shot 7 of `docs/submission.md`).

## API keys

- [x] `.env` and `.env.*` ignored; only the three `.env.example` files are tracked.
- [x] Working-tree scan found no real key (only variable names and dummy test values).
- [x] Git history scanned by secret patterns and `.env` files: clean. This is a pattern scan, not gitleaks/trufflehog
  (not installed locally); run one of them before going public if possible.
- [ ] Confirm the repo is public and `.kiro/` is visible on GitHub.

## Tasks

### P0: must be done before submitting

1. [x] **UI mischief (Floor Mesters).** Add a small ghost guide (upload page, empty states) and playful but clear
   error and loading copy. Every message must say what to do next.
   - Example error: "Boo! This song hid from us. Try another file (MP3, WAV or FLAC, up to 25 MB)."
   - Example loading: "The ghost is counting your notes…"
   - Rules: English only, strings in `apps/web/src/i18n/messages/en/*.json`, accessible (`aria`, reduced motion),
     use the `design-system` and `new-web-feature` skills.
2. [ ] Deployed public HTTPS URL working with the demo song (`infra/README.md` § Deploy).
3. [ ] Video under 3 minutes, English, royalty-free audio, web and Quest footage, public on YouTube (9.3).
4. [ ] Devpost form: category, repo URL, public URL, video, description, Kiro write-up (9.4).
5. [x] Git history secret scan (see above).

### P1: should be done

6. [x] State the "impossible before Kiro" argument in the description and the video (spec-first, one commit per task,
   multi-agent handoff without losing context, property tests that caught data-loss bugs).
7. [ ] Show a Kiro hook on screen in the video.
8. [x] Short guide "Create and publish your own template" for the open-source and community angle
   (`docs/` + README link).

### P2: bonus

9. [ ] Blog post mentioning Kiroween 2026 and a social post starting with `#KiroweenHackathon26` (9.5); put both
   links in the Devpost form.

## Devpost answer: category

**Frankenstein.** Music World stitches together things that were never meant to live together: Python audio DSP
(Demucs, Basic Pitch, librosa), an LLM "AI World Director" (Meta Muse or Claude on Amazon Bedrock), a deterministic
3D world engine and WebXR on Meta Quest. Upload any song and it becomes a living 3D world, built from its real
notes, chords and mood, that you can explore in the browser or in VR, with a Halloween "Kiroween Pumpkin Night"
template as our launch world.

# Migration plan: from the AWS / Kiro hackathon to PICO Space Program "Build with AI"

**Date:** 2026-12-07 · **Status:** Proposed, gates in § 1 open · **Deadline:** 2027-02-01, 12:00 Pacific (to confirm)

Devpost: https://pico-space-program.devpost.com (the rules page refuses automated reads; § 2 comes from press coverage
and one entrant's README, **the official rules must be read by a human** before step 2 starts).

## 1. Gates (before any code)

| # | Gate | Why | Owner |
|---|---|---|---|
| G1 | **Eligibility**: entrants must be 18+ and legal residents of the US, Canada (not Quebec), an EU/EEA state, the UK, Switzerland or Türkiye (as reported). Check that at least one team member qualifies | A non-eligible entrant cannot win; everything below is wasted | Human |
| G2 | Read the official rules (eligibility, IP, pre-existing work, other hackathons, AI use, WebView/web apps) and paste the relevant parts into `docs/open-questions.md` | Secondary sources only so far | Human |
| G3 | PICO developer account, PICO Developer Discord, December AI credits | Required to submit | Human |
| G4 | Disk space: the laptop is ~97 % full (`docs/optimization.md`). Android Studio, SDK 35, the PICO emulator image need roughly 15–25 GB | The emulator cannot be installed otherwise | Human |
| G5 | `npm i -g @picoxr/pico-cli` (latest stable), `pico-cli doctor`, `pico-cli emulator start` | Toolchain proof | Agent |
| G6 | Spike (§ 4): WebGL2 performance and WebXR support of the PICO OS 6 WebView / browser in the emulator | Decides the architecture | Agent |

## 2. What the competition asks (as reported)

| Topic | Rule |
|---|---|
| Period | 2026-11-18 → 2027-02-01 noon Pacific; judging 02-01 → 02-15; winners ~02-25; finale in San Jose (up to 20 finalists) |
| Tracks | **A: native Android, Kotlin, PICO Spatial SDK** (1st $10k, 2nd $5k, 3rd–10th $1k) · **B: Unity / C#** (1st $5k, 2nd $2k, 3rd–10th $1k) |
| Bonus | Best Use of Frontier Models, Best Use of Agentic Workflow, Best Mobile App Port, Best XR App Port ($1.5k / $1k each); Most Viral on Social (4 × $500, public post tagging PICO + hashtag) |
| Ports | Existing apps may be ported from mobile or another XR platform, **if the port is built after 2026-11-18** |
| Deliverables | GitHub repo (private: add `picospaceprogram-judge` read-only), installable **APK** (GitHub Release, unchanged until results), testing instructions, YouTube video **< 3 min captured on PICO OS or the PICO emulator**, Devpost form (AI tools and models used, track, bonus categories) |
| Judging (25 % each) | Innovation and creativity (use of PICO spatial features: multi-window layouts, passthrough, hand and eye input, scene understanding) · spatial experience design · technical implementation · polish and presentation |
| Forbidden | Unreleased PICO tools or features |
| Not mentioned | WebXR, web apps, PWA: no track names them, so a plain web URL is **not** a valid entry |

## 3. Recommendation

**Enter track A (Kotlin + PICO Spatial SDK) as an XR and mobile port of Music World**, and also target the four bonus
categories. The fit is strong:

- *Best XR App Port / Mobile App Port*: Music World already runs on the web, phones and Quest (WebXR).
- *Frontier Models / Agentic Workflow*: the AI World Director (LLM output as validated data) and the documented multi-agent
  workflow (`.kiro/` steering, skills, custom agents, handoff) are real and were already demonstrated.
- *Spatial design*: a **diorama on the table in passthrough** with a **multi-window layout** around it (library, transport,
  lyrics, world editor) is exactly what the judges list.

Unity (track B) would mean rewriting the engine in C#: lower prizes, more work, nothing reused. Rejected.

## 4. Target architecture (decided by spike G6)

`engine/` stays pure TypeScript and is reused as is. New app: `apps/pico/` (Kotlin, Android Studio, PICO Spatial SDK).

| Part | Option 1 (preferred if the spike passes) | Option 2 (fallback) |
|---|---|---|
| Panels (library, player, lyrics, editor) | Native spatial windows hosting WebViews of the existing Next.js routes (phone layout already done) | Same |
| 3D world | WebView panel / volume running the current Three.js renderer outside XR (`low` tier), driven by the audio clock in the WebView | Native renderer from the PICO Spatial SDK fed by a **baked world** (GLB per song + a compact timeline of reveals exported by the engine at build time); playback reads the audio clock natively |
| Spatial input | Hand / eye input mapped to the existing navigation commands (`NavigationCommands`) through a JS bridge | Native input on the native scene |
| Passthrough | Transparent background behind the diorama | Native passthrough |
| Backend | Public API on OVH (`deploy-ovh`), demo songs bundled in the APK so judges can test offline | Same |

Spike G6 checks: WebGL2 in the WebView, fps of the default and Living City worlds at `low`, audio clock (`AudioContext`)
in the WebView, JS bridge latency, transparent WebView over passthrough, WebXR in the PICO browser (only for the web
version, not the entry).

## 5. What to migrate and change

### Repository and docs

| Item | Change |
|---|---|
| `docs/hackathon-submission.md`, `docs/submission.md`, `docs/judges-checklist.md` | Move to `docs/submissions/aws-kiro/` (history, untouched) |
| New `docs/pico-submission.md` | Every Devpost field of the new form (pitch, story, built with, AI tools and models, track, bonus, testing instructions, video text) |
| `README.md` | New hero: PICO entry, APK install (`pico-cli app install`), emulator steps; web and Quest as "also runs on" |
| `PROJECT.md` (French) | Vision and platforms: PICO OS 6 first, web and Quest kept |
| `.kiro/steering/product.md` | MVP scope: APK on PICO OS 6, diorama in passthrough, spatial windows |
| `.kiro/steering/tech.md` | Stack (Kotlin, PICO Spatial SDK, pico-cli, emulator), PICO perf budget (§ 6), proprietary SDK never committed (fetched by script, like the entrant's SpatialAdapter patch) |
| `.kiro/steering/structure.md` | `apps/pico/` layout, naming, build outputs git-ignored |
| New steering `pico-android.md` (fileMatch `apps/pico/**`) | Kotlin rules, SDK usage, bridge contract, tests |
| Skills | New `pico-verify` (emulator install, launch, screenshots, fps); `xr-verify` stays for web/Quest; `video-scriptwriter` and `motion-design` reused for the new video |
| `docs/roadmap.md` | New phases P1–P6 below; AWS phases marked done |
| `docs/video-scenario.md` | New < 3 min scenario captured in the emulator; the AWS video stays as history |
| `KIRO_USAGE.md` | Keep (agentic workflow evidence for the bonus), add the Claude Code side |
| ADR `docs/decisions/006-pico-port.md` | Track A, architecture option, what is reused |
| `docs/open-questions.md` | G1–G2 answers, rules not covered by press |

### Code

| Area | Change |
|---|---|
| `apps/pico/` (new) | Android project, spatial windows, WebView hosts, JS bridge, bundled demo assets, APK signing (release key outside git) |
| Web app | A `pico` embed mode (no app shell, transparent background, bridge events), feature-detected, no PICO code in `engine/` |
| `xr/world-host.ts` | Dev IWER fakes a Quest user agent: keep it dev-only; add a PICO profile only if the browser path is used |
| LLM providers | No change needed for eligibility; document the frontier models used (Bedrock / Muse / Claude) for the bonus. Bedrock keys stay server-side |
| CI | Build the APK in GitHub Actions and attach it to a Release (unchanged until results) |
| Licences | PICO SDK and SpatialAdapter are proprietary: fetched by script, never committed; `THIRD_PARTY` note |

### Disclosure

Music World predates 2026-11-18. The entry is the **port** (everything in `apps/pico/`, the embed mode, the spatial
design), built after that date; the git history proves it. Say so in the Devpost story, like the AWS disclosure did.

## 6. Optimization to do (re-ordered for the headset)

PICO 4 Ultra class hardware (XR2 Gen 2, as Quest 3) runs the WebView at headset resolution: today's numbers do not fit.

| # | Work | Target | Source |
|---|---|---|---|
| O1 | Restore and enforce a PICO budget (suspended Quest budget in `tech.md`) | ≥ 72 fps, < 100 draw calls, < 500 k triangles drawn in the default view | Living City draws 7.7 M triangles in 109 calls at DPR 1 (spec 15 § Diagnosis) |
| O2 | Instance caps and LOD for town models, horizon impostors, merged static decor | 10× fewer triangles in Living City | `townInstanceCap`, `horizon-view.ts` |
| O3 | Spec 15 phase 1 (done: tiers, fps probe, phone toolbar) is reused: the embed runs `low` unless the probe keeps `high` | DPR ≤ 1.25 in panels | `quality-tier.ts` |
| O4 | Spec 15 phase 2 kept but trimmed: tone mapping + one environment (cheap); **no shadow map** on the headset | Visible, lit world at no frame cost | spec 15 |
| O5 | Spec 15 phase 3 (post-process) only for the web desktop; skipped in the APK | — | spec 15 |
| O6 | Bundle: the IWSDK + three chunk is 1.5 MB gzip; bundle the web build in the APK (no network on first frame) | First world < 5 s in the emulator | `docs/optimization.md` |
| O7 | Memory: textures under 256 MB, dispose on panel close; one WebGL context | No WebView crash | spec 15 req. 9 |
| O8 | Disk: clear `.next`, old Docker images before installing the Android toolchain | G4 | `docs/optimization.md` |

## 7. Phases until 2027-02-01 (~8 weeks)

| Phase | Weeks | Content | Done when |
|---|---|---|---|
| P0 | 1 (Dec 7–13) | Gates G1–G6, finish spec 15 task 1.4, ADR | Spike verdict written, track confirmed |
| P1 | 2 | `apps/pico/` skeleton, spatial windows with WebViews, embed mode, bridge | APK installs and plays the demo song in the emulator |
| P2 | 3–4 | Optimization O1–O4, O6–O7 on the headset path | Budget met in the emulator for default and Living City |
| P3 | 5 | Spatial design: diorama in passthrough, hand / eye navigation, window layout | Walkthrough recorded |
| P4 | 6 | Director in the APK (frontier models), editor window, polish | Feature freeze (Jan 18) |
| P5 | 7 | CI APK release, docs, `pico-submission.md`, testing instructions, offline demo | Judges can install and test without help |
| P6 | 8 | Video (< 3 min, emulator), social post, submit by **Jan 30** (two days margin) | Submitted |

## 8. Risks

| Risk | Mitigation |
|---|---|
| G1 fails (country) | Stop; keep the web roadmap |
| WebView too slow or no WebGL2 | Option 2 (baked world, native renderer); start it as soon as the spike fails |
| Rules exclude WebView-based apps | Option 2 again; ask on the PICO Discord early |
| Unreleased PICO features used by mistake | Only SDK versions published on the PICO developer site; pin them |
| Two competitions at once (rules on other hackathons) | Check G2; the AWS entry is already submitted |
| Spec 15 phases 2–4 compete for time | Only O4 is kept before the deadline; the rest waits |

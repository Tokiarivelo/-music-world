# V01 ride view: next work (checklist, one session per phase)

Context: `docs/improvements/v01-ride-view.md` (what exists), commit `e43c2d9` (authored tour vehicles, per-template rail,
one route per pod), commit `b105129` (eye and vehicles read the same clock instant, double-sided pods).
Files: `engine/ride.ts`, `engine/tour.ts`, `engine/transit.ts`, `xr/views/tour-view.ts`, `xr/views/transit-view.ts`,
`xr/navigation/navigation-controller.ts`, `xr/world-host.ts`, `scripts/blender/build_tour.py`, `scripts/blender/build_transit.py`.
Reference photos (git-ignored, look only): `docs/reference/vehicles/<name>/NN.jpg` + `sources.json`, `docs/reference/transit/`.

## How to work (every phase)

1. Start from a clean, up-to-date `main`: `git checkout main && git pull`, then `git checkout -b phase-<id>-<slug>`
   (branch name given in each phase).
2. One task = one commit, message `ride-view: <task id> <summary>`. Tick the box in this file **in the same commit**.
   Unsigned if GPG fails: `git -c commit.gpgsign=false commit`.
3. Tests of the touched area only (`pnpm exec vitest --run <paths>`), `pnpm exec tsc --noEmit`, lint, and
   `bash scripts/agents/validate-architecture.sh` at the end of the phase.
4. Last task of the phase = **Merge and tag**: push (`git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin <branch>`),
   open a PR to `main`, merge it (merge commit), `git checkout main && git pull`, tag the next version
   (`git tag -a vX.Y.Z -m "<phase title>" && git push origin vX.Y.Z`). Last tag at the time of writing: `v1.0.5`;
   check with `git tag --sort=-creatordate | head -1` and take the next patch number.
5. Update `docs/handoff.md` (Next actions, task ownership) and `docs/improvements/v01-ride-view.md` when behaviour changes.
6. Rules that bite here: the audio clock is the only time source; the world is a pure function of time
   (`podArc`, `trainAt` must stay pure, so a seek shows the same picture); no per-frame allocation in `update`.

Write what you saw in the browser, and what you did not see (Quest, outside views), in `v01-ride-view.md`.

---

## Phase R0 — Land the smoothness fix (branch `ride-view-smooth`, already committed)

Goal: the vehicle no longer shivers against the camera.

- [ ] R0.1 Check by eye in the app (demo song, `T` to ride): tour pod in a sea world and a sky world, metro line A in the
      Living City, cable car, street car. Note any remaining flicker (which vehicle, which view, where on the route).
- [x] R0.2 (done, then reverted in R3: double-sided hulls block the view from inside; seats use the same `trainAt` / `cabinAt` arcs as the view) If the metro / cable / car still flicker: make `transit-view.ts` materials double sided where the eye sits
      inside the cab, and check that each ride seat in `engine/ride.ts` uses the same arc as `transit-view.ts`
      (`trainAt` / `cabinAt` at the same `t`). One commit per fix.
- [x] R0.3 Merge and tag: PR `ride-view-smooth` → `main`, tag `v1.0.6` (or next).

## Phase R1 — Smooth, pleasant ride (branch `phase-R1-ride-comfort`)

Goal: the ride is steady and comfortable in the browser and on a Quest.

- [x] R1.1 Soft start and stop: ease speed over the first seconds after play, resume or seek (a pure function of the
      time since the last seek is not allowed; use only `t`, e.g. a smoothstep on `t` at song start).
- [x] R1.2 Steady horizon (done: the camera never rolls; the eye height is low-passed, a seek snaps): no roll, keep the pitch limit, damp pitch changes on slopes (`navigation-controller.ts`, ride block).
- [x] R1.3 "Reduce turns" option: slower heading ease (`RIDE_TURN_RATE`) and snap-turn free look; reads the system
      reduced-motion setting and a toggle in the ride buttons.
- [x] R1.4 Tests (controller + `tour.test.ts`) and doc.
- [x] R1.5 Merge and tag (PR, tag v1.0.7).

## Phase R2 — Feedback in Explore (branch `phase-R2-ride-feedback`)

Goal: the viewer sees which vehicle is followed and can fly to it.

- [x] R2.1 Halo / marker on the followed vehicle in Explore (additive sprite or ring above the pod, size relative to the
      vehicle, hidden when riding).
- [x] R2.2 Button "See my vehicle": the Explore camera flies to the vehicle (reuse the Walk take-off flight) and follows it.
- [x] R2.3 i18n keys in `en`, `fr`, `mg` (`world.json`).
- [x] R2.4 Free follow camera (third person behind the vehicle, not aboard): new camera sub-mode, key and button.
- [x] R2.5 Tests and doc.
- [x] R2.6 Merge and tag (tag v1.0.8).

## Phase R3 — Real vehicles from photos (branch `phase-R3-real-vehicles`)

Goal: vehicles look like the real thing. Load the `blender-3d-models` skill first; judge from Walk-view screenshots.

- [x] R3.1 (done: photos read; the submarine set shows the Beatles Story model, kept as the reference of the song's yellow submarine) Review `docs/reference/vehicles/*` and drop bad photos (the submarine set shows the Beatles Story entrance in
      Liverpool, the saucer set is mixed; fetch better ones if needed with the script in the previous session notes:
      Wikimedia Commons API, `iiurlwidth=1280`, keep licence in `sources.json`).
- [x] R3.2 Redo the submarine and the bathysphere in `scripts/blender/build_tour.py` from the photos (proportions, hatch,
      ports, ballast, propeller); re-export the GLBs; update `TOUR_VEHICLES` numbers (`side`, `cx`, `minZ`, `attach`, eye).
- [x] R3.3 Redo the airship (envelope, fins, gondola with rail) and the saucer.
- [x] R3.5 Natural colours, `LICENSE.md` entries (only CC0 or own work goes in the repo; photos stay local).
- [x] R3.4 Merge and tag (tag v1.0.9). Metro, tram, bus, car and the in-app shots moved to phase R3b.

## Phase R3b — In-app check of the vehicles (branch `phase-R3b-vehicle-check`, done)

- [x] R3b.1 Looked at the Nemo Reef ride in the app (`apps/web/scripts/ride-shots.mjs`, real GPU): cab view, follow camera,
      Explore view with the halo (`docs/screenshots/v01-nemo-*.png`). Found and fixed: the follow camera did not know the
      vehicle size (the seat carried no `size`), so it hung one metre from a pod and filled the screen; the constants
      are now 4 lengths back and 1.6 up. The three bathysphere pods read as a line with the halo on the first.
- [x] R3b.2 Metro: seen from the cab (red canopy, dark front block) and from below (train on the viaduct). Compared with the
      photo `docs/reference/vehicles/metro_train/04.jpg` (rounded cab, big windscreen with wipers, headlamps, teal skirt):
      the model is boxy. Redoing `metro_head` and the tram, bus and car is moved to R4 (cab frame and windscreen), because it
      is the same model work.
- [x] R3b.3 Merge and tag (tag v1.0.11; v1.0.10 was taken).

## Phase R4 — On board: windows and interiors (branch `phase-R4-interiors`, done)

- [x] R4.1 Metro cab (`build_transit.py` `metro_head`): what blocked the view from the front seat was the rubber gangway
      box at the cab end of the shell (no gangway there now) and the back walls of the cab face, windscreens and door
      (`hull(..., open_back=True)`). Added a dashboard, two windscreen pillars, a header and a centre post; the eye is lower
      (`RIDE_EYE` 0.062, the window band). Seen in the app: pillars, header, track and viaduct ahead (`docs/screenshots/v01-metro-cab.png`).
- [x] R4.2 Airship gondola: sill, handrail with posts and window pillars at the bow; submarine: posts of the glazed band of
      the tower; saucer: canopy ribs turned so none stands straight ahead (seen: `docs/screenshots/v01-saucer-cab.png`).
- [x] R4.3 Eye positions checked in the metro and the saucer. Not seen: submarine, airship, bathysphere cab views; the
      rounded metro nose of the photo (`docs/reference/vehicles/metro_train/04.jpg`), the tram, bus and car models (moved to R5.0).
- [x] R4.4 Merge and tag.

## Phase R5 — Several trains and cars to choose (branch `phase-R5-more-vehicles`)

- [ ] R5.0 Redo the outside of `metro_head` after `docs/reference/vehicles/metro_train/04.jpg` (rounded nose, big windscreen,
      headlamps, teal skirt) and compare the tram, bus and car with `docs/reference/vehicles/{tram_bus,cars}`.
- [ ] R5.1 Metro: ride any of the 2 trains of a line (`rideRoutes` returns one route per train).
- [ ] R5.2 Several cars of the street traffic and several cabins of the cable car as routes.
- [ ] R5.3 UI: route buttons grouped by kind (line / train, car, cabin, pod), i18n.
- [ ] R5.4 Tests (`ride.test.ts`) and doc.
- [ ] R5.5 Merge and tag.

## Phase R6 — Route with stops: "Get off here" (branch `phase-R6-stations`)

- [ ] R6.1 Engine: stops on each route (`RideRoute.stops`: arc, name key), pure function of the route.
- [ ] R6.2 The train slows into a stop and leaves it (pure in `t`), the tour line gets a few stops too.
- [ ] R6.3 Button "Get off here" at a stop: switch to Walk at the platform (`NavigationController`).
- [ ] R6.4 Tests and doc.
- [ ] R6.5 Merge and tag.

## Phase R7 — Ambient sound (branch `phase-R7-ride-sound`)

- [ ] R7.1 Rolling noise, station whistle, water and wind loops, very low under the music, gain by speed and domain
      (sea: water, sky: wind). Driven by the audio clock, no `setTimeout`.
- [ ] R7.2 Royalty-free or generated sounds only (record the source in `LICENSE.md`).
- [ ] R7.3 Mute toggle and i18n; off in reduced-motion/quiet mode if such a setting exists.
- [ ] R7.4 Merge and tag.

## Phase RQ — Ride in VR on a Meta Quest (branch `phase-RQ-ride-vr`, needs a headset)

Found in R1: in an immersive session `NavigationController.step` returns before `stepRide` (the headset owns the camera),
so the ride does not move the rig at all. Needs a Quest to test.

- [ ] RQ.1 In VR, move the XR rig (player space) with the vehicle seat and keep the headset's own orientation (no forced
      yaw); the headset rotation turns the view, the vehicle carries it. Soft start and calm turns apply to the rig.
- [ ] RQ.2 Comfort in VR: vignette while the vehicle turns, option to snap-turn, no height smoothing below the head.
- [ ] RQ.3 Verify on a Quest with the `xr-verify` skill (fps, no flicker, seek, pause). Record the result.
- [ ] RQ.4 Merge and tag.

## Resume line for a new session

`Read docs/improvements/v01-ride-view-next.md and take the first unticked task of the first unfinished phase.`

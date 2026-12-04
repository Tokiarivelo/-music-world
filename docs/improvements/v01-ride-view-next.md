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

## Phase R5 — Cab views of every vehicle, flicker in motion (branch `phase-R5-more-vehicles`, done)

- [x] R5.0a Cab views seen in the app for the four tour vehicles (`scripts/ride-shots.mjs`, `MW_TEMPLATE_ID` renames the template
      so the hash picks another vehicle: `nemo-reef:nemo-reef-3` submarine, `aurora-night:aurora-night-8` airship). Fixed:
      bathysphere waist band was a full disc (a brown floor under the eye), now a ring; airship eye was behind the closed back
      of the bow window (dark screen), now the bow is open toward the passenger and the eye sits further back; the sky ring
      ran through the crystals of Aurora Night, it now flies higher (`HEIGHT_SHARE.sky` 0.27). Shots: `docs/screenshots/v01-*-cab.png`.
- [x] R5.0b Flicker in motion: 12 frames 120 ms apart in the metro cab while the song plays (`MW_FRAMES=12`): the cab
      (pillars, header, dashboard) stays still on screen, only the outside moves (`docs/screenshots/v01-metro-cab-motion.png`).
- [x] R5.0c Follow camera never goes below the vehicle (it swung under the train when dragging down).
- [x] R5.0d Reference photos, several per vehicle (`docs/reference/vehicles/interior_*`, `exterior_*`, 136 images, licence in each
      `sources.json`): metro saloon and cab, cable car cabin, car, submarine, bathysphere, airship, cockpits, rounded metro noses,
      cable car pylons, elevated viaducts.
- [x] R5.0e Merge and tag (tag v1.0.13).

The old R5 tasks (choose any train, car or cabin) moved to phase R8.

## Phase R6 — Transit like in a real city (branch `phase-R6-real-transit`)

Reported by the owner: trains collide, the cable cabin goes through its pylon, the ride passes through buildings and houses,
the follow camera ends up under the train. Read `engine/transit.ts`, `engine/city.ts` (lots), `shapes/transit-geometry.ts`.

- [x] R6.1 (done: two tracks, `TRACK_OFFSET`, crossover leaving a terminus, side platforms; property test in `transit.test.ts`) Two tracks per metro line: `trainAt` shuttles two trains on one track with a half-period offset, so they meet
      head on. Give each direction its own track (lateral offset by `dir`, both tracks on the viaduct), or run both trains the
      same way round. Property test: two trains of a line never closer than a train length on the same track.
- [x] R6.2 (done: towers on the corner sidewalks, the rope `PYLON_SIDE` beside them with a cross arm, strut and saddle; property test;
      the ride eye was at the cabin floor, now at the glazed band, `CABIN_EYE_DROP` 0.13; seen: `docs/screenshots/v01-cable-*.png`) Cable car pylons beside the rope: the rope runs over the top of each pylon, so the cabin passes through the pylon
      head. Offset the shaft sideways with a crossarm and a saddle (`docs/reference/vehicles/exterior_cable_car/`), and keep the
      cabin path clear of the shaft (test: distance cabin to every shaft > cabin half width).
- [x] R6.3 (done: `transitFreeLots` in `engine/transit.ts`, `townPool('building')` drops lots under a viaduct or the cable span; test in `ride.test.ts`; the capture of the cabin between towers was before this fix, not re-shot) No building on the metro and cable corridors: lots that overlap a viaduct or the cable span are kept low or
      moved (`engine/city.ts`), as real cities do (`docs/reference/vehicles/exterior_viaduct/`). Test: no lot footprint
      inside the corridor below the line height.
- [x] R6.4 (done: `chaseClearance` in `engine/ride.ts`, the camera is pulled in at once and released slowly; seen in `/tmp/ride/city-chase.png`, towers beside the camera, none across) Follow camera clear of buildings: pull it in toward the vehicle when something stands between (ray against the
      lot boxes, pure in the city).
- [x] R6.5 (done by test: `ride.test.ts` 'car ride clearance', eye never in a lot footprint nor near another car; the Voiture button was not picked in the last capture, so the car cab is not seen in the app yet) Car route: the driver's eye never inside another car (traffic spacing) or a house. Check in the app.
- [x] R6.6a Merge and tag part 1 (R6.1, R6.2; tag v1.0.14). R6.3 to R6.5 stay open on the next branch `phase-R6b-real-transit`.
- [x] R6.6 Merge and tag (v1.0.15).

## Phase R7 — Interiors from the photos, every vehicle (branch `phase-R7-interiors-photos`)

The owner sees no seats or objects on board. Model from `docs/reference/vehicles/interior_*` (look first, write the brief in
the docstring). The hull is invisible from inside (front faces only): build the inner walls as thin closed boxes with
window gaps, so walls show from inside and the view goes out through the windows.

- [x] R7.1 (done: `metro_interior` / `metro_cab_interior` in `build_transit.py`; seen forward from the cab in `/tmp/ride/m1-cab.png`, seen looking sideways: cream panels, window gaps, steel bench; `/tmp/ride/m2-look90.png`; shots with `ride-shots.mjs "route=Ligne A,cab,look=90:-8"`) Metro (`metro_head`, `metro_car`): floor, inner side walls with the window gaps, ceiling with light strips,
      longitudinal benches between the doors, vertical poles at the doors and ceiling grab rails, the driver's seat and a low
      glazed cab partition (`interior_metro`, `interior_metro_cab`).
- [x] R7.2 (done in `build_transit.py`; eye inside, bench and handrail seen in `/tmp/ride/c2-look90.png`) Cable car cabin: benches at both ends, a central pole, a handrail along the glass, floor (`interior_cable_cabin`).
      Check the ride eye is inside the cabin.
- [x] R7.3 (done: the ridden car is an open roadster `ride_roadster.glb` (`scripts/blender/build_ride_car.py`, photos `docs/reference/vehicles/convertible`), with tub, dashboard, dials, wheel, bucket seats, gear lever, windscreen frame, roll hoops; drawn by `xr/views/ride-cockpit.ts` in place of the street car (`ride-car.ts` hides it); eye 1.1 m (`CAR_EYE` 0.044); seen: `/tmp/ride/rc4-*.png`; first a procedural box cockpit, replaced at the owner's request; seen in `/tmp/ride/car4-cab.png` and the look-round `car2-look180.png`; also fewer cars in the street, no convoys: `traffic.ts` caps 28 and 22, test in `traffic.test.ts`) Cars (`build_cars.py`): dashboard, steering wheel, front seats, rear bench, mirror (`interior_car`). Check the
      driver's eye (`CAR_EYE` in `engine/ride.ts`).
- [x] R7.4 (done: frames, benches, lockers, lights, bow ring and console in `build_tour.py`; the eye moved from the tower into the hull, `eyeX` 0.05 `eyeZ` 0.21; seen from the cab only as the console ahead, look-round not judged) Submarine: blue frames between the portholes, benches facing them, overhead lockers, ceiling lights, a bow window;
      decide whether the eye moves from the tower to the cabin (`interior_submarine`).
- [x] R7.5 (done in `build_tour.py`, not seen in the app: the Nemo template rides the submarine) Bathysphere: steel inner shell with the three ports, a seat, instruments (`interior_bathysphere`, only one photo).
- [x] R7.6 (done in `build_tour.py`, not seen in the app) Airship gondola: seats by the windows, a pilot desk at the bow (`interior_airship`, `interior_cockpit`).
- [x] R7.7 (done in `build_tour.py`, not seen in the app) Saucer cockpit: two seats, a console ring under the glass (`interior_cockpit`).
- [x] R7.8 (done: seen in the app, cab and look 90/180/270 for the bathysphere (`nemo-reef-6`), the airship (`aurora-night-8`) and the saucer (`aurora-night-1`), `/tmp/ride/{bathy,zep,sau}-*.png`; the bathysphere shows its rim with the port frames, a seat slab and a console of three dials; the airship and the saucer show seats with dark backs, side pillars, console blocks and a pilot desk; the interiors are plain, boxy shapes: refine only if the owner asks) Shots of every cab in the app (`ride-shots.mjs` cab + look round), then merge and tag.

## Phase R8 — Choose any train, car or cabin (branch `phase-R8-choose-vehicle`)

- [x] R8.1 (done in `rideRoutes`: ids `metro-A`, `metro-A-1`; loop `loop`, `loop-1`, `loop-2`) Metro: ride any of the 2 trains of a line (`rideRoutes` returns one route per train).
- [x] R8.2 (done: `cable`, `cable-1`, `car`…`car-3`; `rideId === route.id` in `world-host.ts` for the roadster) Several cars of the street traffic and both cabins of the cable car as routes.
- [x] R8.3 (done: `routeGroups` in `NavigationControls.tsx`, seen in the app: Ligne A 1/2, Téléphérique 1/2, Voiture 1–4 on Living City, `/tmp/ride/r8-cab.png`) UI: route buttons grouped by kind, i18n. Tests and doc. Merge and tag.

## Phase R9 — Route with stops: "Get off here" (branch `phase-R9-stations`)

- [x] R9.1 (done: `RideRoute.stopAt(t)` returns the ground below the vehicle while it waits; `stopWhenStill` in `engine/ride.ts`, none for street cars) Engine: stops on each route (`RideRoute.stops`: arc, name key), pure function of the route.
- [x] R9.2 (trains and cabins already ease in and out of a station with a dwell; the tour now stops `TOUR_STOPS` 3 times a lap for `TOUR_DWELL_SEC` 6 s, `tourRun` in `engine/tour.ts`) The train slows into a stop and leaves it (pure in `t`), the tour line gets a few stops too.
- [x] R9.3 (done: `NavigationState.atStop`, `getOff()` in `world-host.ts`, button `nav.getOff`; seen in the app on Nemo Reef: button shown at the first stop, click switches to walk) Button "Get off here" at a stop: switch to Walk at the platform (`NavigationController`).
- [x] R9.4 Tests and doc. (also fixed: `NavigationController.emit` gives each listener the latest state after a nested emit)
- [x] R9.5 Merge and tag.

## Phase R10 — Ambient sound (branch `phase-R10-ride-sound`)

- [x] R10.1 (done: `xr/ride-sound.ts`, pure `rideSoundAt` + Web Audio `RideSound`, driven from the frame time in `world-host.ts`, `RideRoute.sound` rail / road / water / air, a two-note chime when a vehicle halts; the audio itself was not heard: headless browser, button seen) Rolling noise, station whistle, water and wind loops, very low under the music, gain by speed and domain
      (sea: water, sky: wind). Driven by the audio clock, no `setTimeout`.
- [x] R10.2 (every sound is generated in code from filtered noise and sine notes: no sample, so no licence to record) Royalty-free or generated sounds only (record the source in `LICENSE.md`).
- [x] R10.3 (button `nav.rideSound` in the ride row, off by default under `prefers-reduced-motion`) Mute toggle and i18n; off in reduced-motion/quiet mode if such a setting exists.
- [x] R10.4 Merge and tag.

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

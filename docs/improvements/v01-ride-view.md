# V01 — Ride view (train, cable car, car, tour line)

A fourth camera mode, `ride`, next to cinematic, explore and walk: the viewer sits in the front cab of the first train of
a route and looks around freely while the song builds the world.

- `engine/ride.ts` (pure): `rideRoutes(city, metro)` gives the routes of a town: metro lines `metro-A` and `metro-B` of a
  grid plan, `loop` (the closed ring) of a free plan (citadel, wheel, organic…), `cable` (the first cabin of the cable car, hanging under the rope, in any town that has one), `car` (the first car of the street traffic, a driver's eye view, in a town with street traffic; it waits at its first place until the city reaches its route). Each route has `at(t)`: eye position in
  plate units and unit heading. A template without a metro, or a town too small, has no route.
- `NavigationController` (`ride` mode): `configureRide(seatOf)`, `consumeRideCamera()`. The head turns relative to the
  train (drag, arrows, Q / E); the heading is eased, so a corner of the ring or the reversal at the end of a line turns
  the view smoothly, and the seat slides across to the other cab. Wheel out gets off (explore), `R` looks ahead again.
- `world-host.ts`: the seat is read from the song clock and converted to world metres (the big world, as in walk);
  `WorldHandle.rideRoutes()` and `setRideRoute(id)`.
- UI: a Ride button (key `T`) in the world dock, shown only when the world has a route; route buttons while riding.

Seen in the browser: Living City, line A, the song playing (station canopy, viaduct, notes in the sky, free look).
Cable car seen in the Living City (cabin floor and frame, buildings, notes). Not seen: the loop of a free plan, line B, a Quest. Car seen in the Living City (bonnet, lights, signals, avenue). - Worlds without a town (`engine/tour.ts`, `views/tour-view.ts`): a `tour` line of three pods, each one a route
  (`tour-0` … `tour-2`, the buttons "Pod 1…3"). One closed ring round the world; the template decides the rest from a hash
  of its id: the vehicle (sea: yellow submarine or glass bathysphere; sky, air, space: airship or flying saucer, four
  authored Blender models, `scripts/blender/build_tour.py`, GLBs `tour_*.glb`), the rail (round tube, flat band of light
  or string of beads, tinted by the template palette) and a ring radius and height of its own. The eye of the passenger
  is in the cockpit of the model (`TOUR_VEHICLES` in `engine/tour.ts`: conning tower, sphere, gondola window, dome).
  A lap takes at least 70 s. None for a town (it has its metro) and none for the default plate, which keeps the reference
  image untouched. The models are from well-known shapes, not from reference photographs. Seen in the app from the
  passenger seat: bathysphere over a band rail in Nemo Reef, saucer over a beads-free tube in Aurora Night. Not seen:
  the submarine, the airship, the beads rail, the vehicles from outside (too small in Explore), a Quest.
Next: Quest check of every route.

Smoothness fix: the passenger's eye used to read the audio clock on its own, a few milliseconds away from the clock the
vehicles are drawn at, so the pod shivered against the camera. The `ClockSystem` now hands the instant it builds the world
state from to the host (`WorldClock.onTime`) and the ride seat reads that same instant. Reference photos of vehicles (submarine, bathysphere, airship,
saucer, metro cab, tram, bus, cars; Wikimedia Commons, licence in each `sources.json`) are in `docs/reference/vehicles/`
(git-ignored, look only).

Comfort (R1): the tour pods pick up speed over the first 6 s of the song (`tourRun`), the eye height is low-passed in the
controller (a seek snaps), and a "Reduce turns" button slows the heading follow and the look keys. Not seen on a Quest: in
an immersive session the ride does not move the rig yet (phase RQ in `v01-ride-view-next.md`).

Feedback (R2): `views/ride-marker.ts` draws a pulsing ring and an arrow round the vehicle of the current route in every view
but the cab (a child of the scene root, plate units, seen through buildings; pulse from the song time). Buttons "See my
vehicle" (`WorldHandle.seeVehicle`, `NavigationController.flyTo`: the Explore camera flies to it) and "Follow cam"
(`setRideChase`, `NavigationController.setChase`: ride mode seen from behind and above the vehicle, the drag orbits round
it, zooming out gets off). The route buttons now show outside the ride too (they pick the vehicle the halo follows).
`RideRoute.size` (plate units) scales the halo, the follow distance and the fly-to distance. Not seen in the browser yet.

Correction (R3): the double-sided hulls of R0 are reverted. The eye sits inside the hull, so a double-sided hull shows its own
inside and blocks the view; front faces only let the eye see through it. Only the shared clock instant stays.

Vehicles from photos (R3): `scripts/blender/build_tour.py` now follows the photos of `docs/reference/vehicles/`: the bathysphere is
a round Rheem-style ball (white dome, yellow lower half, brass-ringed ports, pipe loop, three legs), the airship a slender
Zeppelin NT (white envelope with a dark stripe, X tail, slim gondola with a long window band), the saucer has panel seams and
a ribbed cockpit, the submarine three periscopes, a red waterline and bow dive planes. The numbers of `TOUR_VEHICLES` were
re-measured (the script prints the bounds). Seen in Blender previews only; not yet seen in the app (phase R3b).

Seen in the app (R3b, Nemo Reef, real GPU, `scripts/ride-shots.mjs`): the bathysphere train from the follow camera with the
halo on the first pod, the Explore view with the halo and the "See my vehicle" / "Follow cam" buttons (`docs/screenshots/v01-nemo-*.png`),
the cab view over the band of light. Fixed: the follow camera size (the seat carries the vehicle `size`). Living City: the cab
and the follow camera on line A seen; the metro model is boxy compared with the photo (R4). Not seen: submarine, airship, saucer, beads rail, Quest.

Interiors (R4): the metro cab is see-through from the front seat (no gangway at the cab end, open-backed cab face and
windscreens) and has a dashboard, windscreen pillars, header and centre post; the eye sits at the window band. The airship
gondola has a sill, handrail and window pillars, the submarine tower has posts, the saucer ribs leave the view ahead free.
Seen in the app: metro line A cab, saucer cab and follow camera (Aurora Night). `scripts/ride-shots.mjs` takes these shots
(`MW_PICK=1` lists the meshes around the eye, to find what blocks a view).

Cab views of every vehicle (R5): submarine (tower posts, beads rail), bathysphere (waist ring, ports), airship (window pillars,
handrail; the bow window is open toward the passenger), saucer, metro, each seen in the app; flicker checked in motion on the
metro cab (12 frames, the cab stays still). The sky ring flies at 0.27 of the world size so it clears the crystals and spires.
The follow camera never goes below the vehicle. Known defects, planned in `v01-ride-view-next.md` phase R6: trains of a line
meet on one track, the cable cabin passes through the pylon heads, lines and the follow camera can pass through buildings.

Real transit (R6, part 1): each metro line has two tracks, one per direction (`TRACK_OFFSET`, a crossover leaving each
terminus, side platforms at the car floor height), so its two trains no longer meet head on. The cable car towers stand
beside the rope (`CableCar.feet`, `PYLON_SIDE`) with a cross arm and a saddle, so a cabin passes the tower; the cable ride eye
is at the glazed band. Still open: buildings on the corridors, follow camera through buildings, the car route.

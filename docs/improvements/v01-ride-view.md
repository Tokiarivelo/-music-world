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
Cable car seen in the Living City (cabin floor and frame, buildings, notes). Not seen: the loop of a free plan, line B, a Quest. Car seen in the Living City (bonnet, lights, signals, avenue). - Worlds without a town (`engine/tour.ts`, `views/tour-view.ts`): a `tour` route. One closed ring round the world,
  drawn as a glowing rail with a train of three pods (teal rail and yellow submarine pods in a sea world, violet rail
  and silver gondola pods over a sky, air or space world). Sized from the world side, a lap takes at least 70 s. None
  for a town (it has its metro) and none for the default plate, which keeps the reference image untouched.
  Seen in Nemo Reef and Aurora Night.
Next: a hand-modelled vehicle for these worlds; Quest check of every route.

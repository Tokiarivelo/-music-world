# I50. Vehicles, transit and funfair models

Goal: the airplane, bicycle, metro, cable car and funfair models had realistic-ish outlines but flat boxes, one colour per part and
no second level of detail. Each was reworked from reference photos (Wikimedia Commons, kept in `docs/reference/vehicles|transit|funfair/`,
git-ignored, with a `sources.json` each). Scripts: `scripts/blender/build_models.py` (airplane, bicycle), `build_transit.py`,
`build_funfair.py`. Colours are raw values (`build_ocean.lin`). Pure green, blue and magenta markers are not used.
Models keep their names, files, forward axes and pivots.

## References (licences)

| Model | Photos |
|---|---|
| airplane | Aegean Airbus A320 at Milan (CC BY-SA 4.0), Virgin Australia A320 (CC BY-SA 4.0), SkyUp Boeing 737-800 (CC BY-SA 4.0), Alaska 737-800 (CC BY 4.0) |
| bicycle | Dutch roadster in orange (CC BY-SA 4.0), Vélib Paris (CC0) |
| metro | NYC R160 interior (CC BY-SA 4.0), F train at Fourth Ave (CC BY-SA 4.0), Paris line 2 MF (CC BY-SA 4.0) |
| cable cabin | Nizhny Novgorod aerial tramway (CC BY-SA 3.0), Medellin Metrocable (CC BY 2.0) |
| ferris | Wiener Riesenrad towers and cabin (CC BY-SA 4.0 / CC0) |
| carousel | Carousel at 6th of October City (CC BY-SA 4.0) |
| coaster | Coney Island Cyclone (CC BY-SA 4.0) |
| drop tower | Parachute Jump (CC BY-SA 4.0), CNE Mega Drop (CC BY-SA 2.0) |
| big top, gate | circus tent (CC BY-SA 4.0), Luna Park Coney Island entrance (CC BY-SA 3.0), Cliff's gate (CC BY 2.0) |

Exact titles and URLs: `docs/reference/<family>/<model>/sources.json`.

## What changed

| Model | Before | After | Triangles / size |
|---|---|---|---|
| airplane | stubby jet, plank wings, one grey | A320 proportions (length 2.6, span 2.5), swept wings with flap and aileron panels, sharklets, turbofans on pylons, belly fairing, swept fin and tailplane, windscreen, 52 windows, doors, navy livery | 1360 / 60 KB (was 32 KB) |
| bicycle | tubes and two thin rings | Dutch step-through frame, fork, mudguards, carrier and tail lamp, chain guard and chainring, cranks, pedals, saddle, swept bars, grips, bell, headlamp, laced spokes | 1716 / 75 KB (was 32 KB) |
| metro_head / metro_car | blue and orange Metropolis | brushed stainless R160 body with fluting, door pairs and window pairs, roof air conditioning, bogies; black cab face with windscreen, emergency door, headlights, route bullet | 792 / 35 KB, 560 / 26 KB (were 97, 75 KB) |
| cable_cabin | charcoal box | white lower shell, tinted glazed band with mullions and door seam, domed roof, hanger arm and sheave carriage | 446 / 21 KB (was 88 KB) |
| fair_gate | striped boxes | round striped towers, balcony rings, onion domes with spires and flags, lettering plate with two bulb rows, crest, gabled ticket booths with awnings | 2748 / 100 KB |
| fair_ferris_frame | tube A-frame | lattice trusses (chords and zig-zag braces), bearing blocks, tie bars, platform with rails and kiosk | 636 / 31 KB |
| fair_ferris_wheel | thin rings | Riesenrad-style tangent spokes, two rims, inner ring, diagonal ties, red gondola pins, 48 bulbs, hub drum | 2440 / 109 KB |
| fair_ferris_gondola | white box | red timber cabin with four white-framed windows a side, barrel roof, number plate, hanger arms; height 0.85 of its length as the engine hangs it | 158 / 9 KB |
| fair_carousel | cone of boxes, blob horses | striped 16-wedge canopy, gilded rounding board with medallions and bulbs, mirror column, 13 painted horses with saddles, mane, tail, legs | 3646 / 157 KB |
| fair_coaster | cylinder rails | solid timber track bed lofted along the path, steel rails, white lattice bents with X bracing, lift ladder, train, station | 2248 / 116 KB |
| fair_drop_tower | thin mast | lattice mast with painted chords, X braces, gantry, lit head, gate | 2328 / 104 KB |
| fair_drop_seats | disc with boxes | hollow ring frame, ten seats with backs, foot plates and restraint bars | 768 / 35 KB |
| fair_big_top | wedge boxes | solid striped walls, two-tier roof, scalloped valance, guy ropes and stakes, flags, lamps, gabled porch | 1192 / 53 KB |

Family size: 966,660 bytes before, 952,420 after (limit +80 KB). Every GLB is under 4500 triangles and 256 KB.

## Seen in the app

Template New York Skyline (`...0009`), Walk view at 0:44, night: the funfair gate, carousel, ferris wheel with red gondolas, big top and
coaster read correctly and nothing floats. One fix-and-look round only.

## Not seen / open

- Airplane and bicycle: not located in the Walk view (the airplane flies out of the frame, the bicycle mesh is absent in Living City at that time). Judged in Blender previews only.
- Metro cars and cable cabin: the train shot was blocked by viaduct pillars; judged in Blender previews only.
- Day, sunset and rain were not looked at. Quest 3 not tested.
- The engine puts the lowest ferris gondola under the plate (rim bottom is at ground height, the gondola hangs 0.85 of its size below the rim point). A change of `engine/funfair.ts` would lift the wheel; not touched.
- `model-parts.test.ts` (elephant, cottage) fails in the tree because of other families' work in progress, not this change.

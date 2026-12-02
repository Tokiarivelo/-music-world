# I44 — Living City: modern lit towers and realistic glass reflections

Reference: photos of La Défense (Paris) at dusk and of lower Manhattan at night (owner's request, 2026-12-02): curved and
round glass towers, faceted turquoise glass, a floodlit gold crown, brick flats with warm windows, roads with light trails.

## What changed

- **Six new authored buildings** (`scripts/blender/build_city.py`, MIT, modelled from primitives, no traced photo):
  `city_curved_tower` (bowed glass slab with a sloping roof, La Défense), `city_round_tower` (cylindrical glass tower,
  glazed dome, red beacon), `city_oval_block` (three oval glass tiers), `city_lit_apartment` (brick piers, grey-teal glazing,
  water tank), `city_crown_tower` (limestone setbacks, floodlit gold pyramid), `city_prism_tower` (chamfered glass, cyan crown).
  600 to 2100 triangles, 20 to 80 KB each. Helpers: `poly_prism`, `ellipse`, `chamfered`, `arc_prism`.
- **Living City draws all nine building variants from authored models** (`LIVING_CITY_MODELS` in `model-catalog.ts`):
  no procedural box is left. Brownstone, shop and townhouse row are reused for the low variants.
- **Glass that mirrors the real sky** (`authoredBuildingMaterial`, `city-materials.ts`): `GLASS_LIGHT` now carries the
  sun direction and colour, the horizon and zenith colours, the sun left behind the clouds, wetness and how dark it is.
  The weather view (`lightGlass` in `weather-view.ts`) sets them every frame from the time of day (day / sunset / night),
  the cloud cover, the rain and lightning. Effects: zenith-to-horizon reflection with a bright horizon band, a sun glint
  that sharpens on wet glass, the warm street glow mirrored in the lower floors at night, wet stone sheen in the rain.
- **Night windows**: about half the glass is lit at night (whole floors burn together), cool white in blue office glass,
  warm in grey-teal flats; floodlit crowns, lobbies and beacons (bright saturated surfaces) glow after dusk. The window
  grid follows the arc on curved and round facades.
- The aurora tint of the glass now applies only while an aurora sky is drawn (`GLASS_LIGHT.aurora`).

## Known gaps

- Seen only in headless Chromium (software rendering, walk view at t = 7 s): towers appear, nothing else verified on screen.
  Explore / City views time out in software rendering. Not seen on a Quest 3.
- Roads and light trails are unchanged (the car traffic already draws head and tail lights).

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

## Second pass: sharp, no grain (seen in the walk view)

The owner's capture showed paper-like glass full of grain up close. Causes and fixes (`city-materials.ts`):

- The window hash took the instance position (large numbers) through `fract(sin(...))`, interpolated per pixel: float
  noise at every pixel. Now the seed is a small integer passed `flat`, and the hash is sine-free (Hoskins).
- The pane grid used hard `step` edges: now anti-aliased with `fwidth`, and it melts into its average once a cell is
  smaller than a few pixels (no shimmer at a distance). Finer, realistic panes (0.03 x 0.036 of the footprint), thin mullions.
- Round, oval and faceted towers use `MW_CURVED`: window columns follow the angle round the axis instead of bending.
- Night glass is dark and reflective; lit windows are fewer (about 20 %), amber in flats, warm white in offices, with a
  room gradient and some blinds, never flat white.
- Walls get a surface: weathering, rain streaks, brick courses on masonry, panel joints on stone and concrete, each
  fading out below pixel size.
- Objects: Living City is now `fx.material: "polished"` (trees, cars, planes get the lit PBR material with bark, foliage
  and paint detail maps), and the authored tree (`build_models.py` `tree`) has forked limbs and ragged leaf clusters (3216 triangles).

Checked with headless Chromium on the GPU (`MW_ANGLE=vulkan`, walk view, script in the session scratchpad: set
`__mwNav.walkPoseValue`, then screenshot).

## Known gaps

- Seen in the walk view at night only (headless GPU). Day, sunset and rain not looked at yet. Not seen on a Quest 3.
- The random scene colours of the demo can tint the towers magenta or green; masonry detection then sees red-tinted walls as brick.
- Roads and light trails are unchanged (the car traffic already draws head and tail lights).

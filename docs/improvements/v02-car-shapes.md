# Car shapes pass (street cars and the ride roadster)

**What:** `scripts/blender/build_cars.py` (hatchback, saloon, SUV, city car) and `build_ride_car.py` (drive view roadster, same body loft).
- Body loft: 88 stations (was 64), a shoulder crease above the door midline with a tuck to the belt line.
- Glass: thin painted A and C pillars; the glass now wraps round the raked windscreen and rear window corners (no more painted triangles).
- Wheel arches: dark folded edge painted round each arch; the SUV black disc that hid its wheel faces is removed.
- Lamps: flatter housings and lenses, flush with the nose and tail.
- Budget raised to about 10 800 triangles per car (the Quest budget is suspended in `tech.md`); asset test caps raised knowingly.

**Not done:** no third-party model is downloaded (project rule: models are built from primitives, photos only read for proportions).
**Not seen:** the lit result in the app (Walk and ride view), day/night/rain. Stray single-face paint quads remain at the pillar corners in the preview.

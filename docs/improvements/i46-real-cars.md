# I46. Real cars: shapes from photos, paint, glass, rubber and lamps

**Date:** 2026-12-03

## Why

The owner found the cars unrealistic: the shapes were rough, and every part (paint, glass, tyres) had the same shiny
material and the same tint.

## References

Side photos from Wikimedia Commons, used only to read proportions (git-ignored, `docs/reference/05_car/real`,
licences in `sources.json`):
- Volkswagen Golf VII GTI (CC BY-SA 4.0);
- Toyota Corolla E210 (CC BY-SA 4.0);
- Toyota RAV4 NYC taxi (CC BY 4.0);
- Fiat 500 (CC BY-SA 4.0);
- Toyota Camry NYC taxi (CC BY 2.0).

## Models (`scripts/blender/build_cars.py`, replaces the cars of `build_models.py`)

| File | Car | Length x width x height, wheelbase |
|---|---|---|
| `car.glb` | Five-door hatchback (Golf VII) | 4.26 x 1.80 x 1.45 m, 2.62 m |
| `car_sedan.glb` | Saloon (Corolla E210) | 4.63 x 1.78 x 1.43 m, 2.70 m |
| `car_suv.glb` | Compact SUV (RAV4 XA50) | 4.60 x 1.86 x 1.69 m, 2.69 m |
| `car_city.glb` | City car (Fiat 500) | 3.55 x 1.63 x 1.49 m, 2.30 m |

- **Body**: a loft through 64 sections computed from profile functions: roof line, belt line, plan width (superellipse
  nose and tail) and sill.
- **Wheel arches**: cut round each wheel, with black liners behind.
- **Glass**: the side glass follows the A and C pillars; B pillars, window seals and sills are black.
- **Wheels**: tyre with shoulders and sidewall, brake disc and caliper, 5 or 10 spoke alloys, centre cap.
- **Details**:
  - headlamps in housings with indicators;
  - wrap-round tail lamps with reversing lamps;
  - grille and intakes, EU number plates;
  - mirrors on sails, door shut lines and handles;
  - wipers, roof spoiler, antenna, exhaust;
  - roof rails and arch cladding on the SUV.
- **Budget**: about 4,400 triangles and 175 KB each.
- **Removed**: `car_coupe.glb` and `car_retro.glb`. The catalog size cap went from 10.5 MB to 11 MB.

## Material (`polished-materials.ts` `CAR_SHADED`)

The vertex colour says what a surface is:

| Vertex colour | Surface | Look |
|---|---|---|
| Magenta | Paint | Takes the instance colour (`CAR_PAINTS`: white, silver, black, red, blue...), roughness 0.2, metalness 0.35 |
| Blue-black | Glass | Near mirror |
| Near-black neutral | Rubber and plastic | Matte |
| Cool light grey | Alloy and chrome | Metal |
| Yellow | Headlamps | Glow warm white |
| Red | Tail lamps | Glow red |

Only the paint takes the instance colour: glass and tyres are no longer tinted. `POLISH_GAIN` is not applied to cars.

## Seen and not seen

- Seen in the Walk view of Living City: the four cars on the street, in several real colours.
- Not seen: close-ups at night, rain, and a Quest 3.

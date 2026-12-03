# I45. Living City: zoned plan, fewer and more varied buildings, no more frozen page

**Date:** 2026-12-02

## Why

The owner's PC froze while Living City played, even with every tree removed. The city also had too many buildings, and
the same nine models repeated everywhere.

## Cause of the freeze

`StructureView` gave every building variant mesh a capacity of one instance per lot of the used pool (about 2,300) and
drew all of them every frame (`mesh.count = base.count`). Empty slots were zero-scale matrices, but the GPU still ran
their vertices: nine meshes of 600 to 2,000 triangles each came to about 28 M triangles per frame. The whole buffers were
also re-uploaded every frame.

## Changes

- **Rendering** (`xr/views/structure-view.ts`): live structures are packed at the front of each mesh, and `mesh.count`
  is now the number actually drawn. Only that range is uploaded (`addUpdateRange`). `instanceOf(mesh, slot)` gives the
  instance a slot is drawn at (tests, rainbow colours).
- **Zoned plan** (`engine/city.ts`, `ZONED_CITIES` = `living-city`):
  - **Downtown** (`far < 0.11`): towers and offices, 55 % of cells built.
  - **Commercial** (blocks on the two main streets and a ring round downtown): stores, banks, hotels, a garage,
    38 % built. 30 % of commercial blocks hold a **shopping centre** (`MALL_VARIANT` 18) that takes the whole block with
    its car park. Malls are always kept in the used pool.
  - **Residential**: brownstones, terraces, tenements, balcony blocks, 24 % built. 27 % of blocks are parks, 15 % of
    unbuilt cells keep a yard.
  - Parks are mostly lawn: about a third of their cells hold a tree.
  - For seed 1: 1,227 used lots instead of 2,367, and 173 parks instead of 117. Garden spots (trees and bushes) drop from
    3,552 to 1,579. Lots are spread over 21 models and none takes more than 15 %.
- **Models** (`scripts/blender/build_city.py`):
  - `city_mall`: two-storey precast mall with a glass barrel vault, anchor stores, rooftop plant and a car park with bays,
    lamp posts and cars. 3,800 triangles.
  - `city_retail_row`: a parade of five stores with awnings and lit fascia signs. 1,260 triangles.
  - `LIVING_CITY_MODELS` now lists variants 0 to 20.
- **Template**: 4 trees and 3 conifers in the scenery (was 18 and 14). `instancesPerKind` is 250 (was 1000).
- **Other cities**: the plain grid now keeps gardens only in the outer ring (`GARDEN_SHARE` 0.3). This applies to every
  template on the plain grid.

## Adverts and street furniture (second pass)

- **Fewer**: a zoned city has one sidewalk spot per block side downtown and on the commercial avenues, on 20 % of the
  residential blocks, none in parks. That is 850 spots instead of 2,744. Each advert note builds one object; it no longer
  fills a whole run of spots (`City.zoned`, `placerFor`).
- **Varied**: in a zoned city an advert note picks its kind per note (`AD_MIX` in `spawn-plan.ts`): 34 % LED screen,
  26 % hologram, 24 % Morris column, 16 % billboard, whatever the pitch. Street signs (arrows before) now come from one
  rare rule only.
- **New models** (`scripts/blender/build_ads.py`, `make ads`):
  - `ad_led_screen`: a giant LED wall on a monopole.
  - `ad_hologram`: a kiosk with a dancer and logo rings.
  - `ad_column`: a Morris column with a digital poster band.
  - Three printed billboards (soda, travel, car).
  - Three road signs (50 limit, no entry, parking) and three street signs (crossed name blades, bus stop, pedestrian
    crossing). These are model variants of `recipe:billboard`, `recipe:road_sign` and `recipe:street_sign`, so New York
    Skyline gets them too.
- **Animation** (`polished-materials.ts` `AD_KINDS`): pure green vertex colour is a screen that plays slides (gradient,
  logo disc, scrolling text, wipe, LED pixel grid faded with distance). Pure blue is a hologram that turns, bobs and is
  drawn as anti-aliased cyan scan lines. Both are driven by the audio clock.
- `walk-shots.mjs` has `MW_KINDS` (list instances of meshes) and `MW_FOCUS` (one shot in front of each instance).

## Haunted Hollow

`candle_cluster` (five dripping church candles on an iron tray) and `iron_gate` (cemetery gate with lanterns, spear
bars, arch and cross) are now authored models (`build_halloween.py`). They were the last procedural recipes of a
polished land template.

## Seen and not seen

- Seen: the Explore view at 0:46 shows a downtown cluster of towers, green parks and low commercial blocks; Walk views at
  street level. Blender previews of both new models.
- Seen in the Walk view: LED screens playing adverts, the hologram dancer, Morris columns, two printed billboards, the
  candle cluster and the cemetery gate.
- Not seen in the app: the road and street sign variants (none was built by the demo song; checked in Blender previews only).
- Not seen: frame rate on the owner's PC, on a Quest 3, and the weather variants.

## Tests

- `src/templates/default/living-city-zones.test.ts`: fewer buildings, more parks and fewer trees than the plain grid;
  malls alone on their block; many models, none dominant.
- `views.test.ts` and `rainbow-touch.test.ts` read instances through `instanceOf`.

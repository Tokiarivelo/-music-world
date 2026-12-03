# i48. Village, town props and zoo models: realistic shapes and surfaces

**Date:** 2026-12 · **Scope:** the 19 authored models of the Rustic Village (`00000000-0000-7000-8000-000000000008`, which also holds the zoo), Meadow Hamlet (`…0a`) and New York Skyline (`…09`) templates. Files, kinds, forward axis, base at z = 0 and the catalog (`model-catalog.ts`) are unchanged.

## Why

The owner found these objects "realistic-ish in shape but not in texture". The old buildings used stacked boxes for gables (a staircase), one flat colour per big part and boxes for tile courses; the animals were capsules on cylinders with one tone.

## What changed (shared)

`scripts/blender/realistic_parts.py` (new): closed prisms swept along X (`extrude_x`) cut into cells so each stone, brick, plaster patch and roof tile gets its own tone (`stone_fn`, `masonry`, `gable_wall`, `gable_roof`), surfaces of revolution (`lathe`), smooth tubes along a Catmull-Rom path (`ring_tube`) and Voronoi cells (`cells`, giraffe patches). Colours are written raw (`build_ocean.lin`). Gable roofs are now one thick closed solid with a tile grid, not boxes.

## Per model (before → after, triangles / KB)

| Model | Before | After | What changed |
|---|---|---|---|
| `village_cottage` | 3548 / 246 | 3134 / 243.5 | True gable body (no stair-step gables), cream plaster in patches with rising damp, rubble plinth with moss, oak posts, sill, plate, X-braces, king-post gable on both ends, tile roof with one tone per tile and moss, brick chimney with pots and a stone cap, a real gabled dormer, planked door with strap hinges, shutters with ledges, flower boxes. Parts, `mw:glow` glass, morphs `haut`/`large` and anchors `door`/`chimney_top` unchanged. |
| `village_tavern` | 3536 / 142 | 3500 / 153 | Rubble ground floor, jettied close-studded upper floor on a bressummer with brackets, slate roof with two gabled dormers, brick stack, painted hanging sign on an iron bracket, hooped barrels. |
| `village_chapel` | 3244 / 128 | 2696 / 136 | Limestone cells with lichen, a lower chancel, stepped buttresses, lancet windows with pointed heads and stone surrounds, a battlemented tower with louvres and pinnacles, an octagonal banded spire, a timber porch. |
| `village_windmill` | 884 / 38 | 1450 / 73 | Brick foot, 12-sided tarred-board body, gallery below the spin height, domed cap, fantail, lattice sails with rails, rungs and canvas. Hub (0.46, 0, 1.44), sail radius 0.98 and the x extent are unchanged so the `spin` shader still turns only the sails. The old gallery posts sat inside the spin zone and sheared; they are now below it. |
| `village_well` | 1800 / 71 | 1104 / 54 | Round rubble ring with a real inside (lathe ring section), water, coping stones, windlass with crank, rope, bucket, shingle roof. |
| `park_bench` | 1500 / 60 | 792 / 32 | Black cast-iron ends with splayed legs and arms, reddish-brown slats each in its own tone. |
| `stone_fountain` | 1800 / 70 | 912 / 55 | Lathe-turned basin, vase pedestal, bowl and spout, weathered limestone, moss at the foot, water jets. |
| `market_stall` | 2200 / 81 | 1828 / 72 | Striped canopy with flat scalloped valance, green and white produce trays, cabbages, aubergines, tomatoes, oranges, herbs. |
| `picket_fence` | 1400 / 58 | 704 / 30 | Weathered pickets in individual grey-white tones, slight lean, ball-cap posts. |
| `boxwood_hedge` | 1200 / 49 | 1200 / 50 | Many small leaf clumps, dark inside, lighter on top. |
| `flower_planter` | 1300 / 49 | 1299 / 50 | Three planks in different tones, a denser, lower cushion of flowers and leaves. |
| `village_gate` | 1700 / 66 | 1700 / 65 | Grey-weathered oak in varied tones (was orange-brown), diagonal brace. |
| `rail_fence` | 259 / 12 | 324 / 16 | Crossed stakes with three stacked rails per bay, grey weathered logs with bark. |
| `stone_wall` | 1252 / 52 | 924 / 41 | Flat dry-stone rocks in grey and ochre in two courses with upright copes and moss. |
| `elephant` | 1200 / 107 | 1154 / 141 | Dipping back and high rump, pillar legs with toenails, domed head, fan ears, ringed trunk with a curl, curved tusks, dusty hide with lighter patches and a darker belly. Part names, morphs `gros`/`haut`/`large` and anchors unchanged. |
| `giraffe` | 1048 / 40 | 1116 / 61 | Sloping back, long curved patterned neck, small head with ossicones, chestnut Voronoi patches on cream, pale lower legs. |
| `zebra` | 974 / 36 | 1295 / 58 | Stripes that follow the body (leg rings, neck bands, white belly, tan shadow tone on the rump), arched neck, upright mane. |
| `lion` | 1012 / 38 | 1260 / 65 | Deep chest, haunches, shaggy mane (dark at the face, gold at the rim), pale muzzle, tufted tail. |
| `zoo_gate` | 1800 / 69 | 984 / 43 | Brick cells in the piers, stone caps and finials, green sign beam with gold letters and an orange medallion, spear-tipped iron bars. |

Family total: 1 411 128 B → 1 454 272 B (+43 KB, limit +80 KB). Every file is under 4500 triangles and 256 KB (the cottage is the largest, 249 356 B).

## References (Wikimedia Commons, `docs/reference/{village,town,zoo}/<model>/`, git-ignored, `sources.json` next to each)

| Model | File | Licence |
|---|---|---|
| `boxwood_hedge` | Rhododendrons, boxwood, azaleas, clematis, novelties, bay trees, hardy plants, evergreens - novelties bulbs, cannas novelties, palms, araucarias, ferns, vines, orchids, flowering shrubs, ornamental (20375928709).jpg | No restrictions |
| `boxwood_hedge` | A trim box hedge - geograph.org.uk - 1734500.jpg | CC BY-SA 2.0 |
| `flower_planter` | American homes and gardens (1909) (17971753719).jpg | No restrictions |
| `flower_planter` | Flowers and cherry tomatoes growing in planter box.jpg | CC0 |
| `market_stall` | Outdoor market fruit and vegetable stall Market Place Romford London 01.jpg | CC BY-SA 4.0 |
| `market_stall` | Plant stall at the Southside Farmers Market July 2026.jpg | CC BY-SA 4.0 |
| `market_stall` | Stratford upon Avon Rother Market Square fruit vegetable stall Warwickshire England.jpg | CC BY-SA 4.0 |
| `park_bench` | Wooden bench in G Ross Lord Park 14.jpg | CC BY-SA 4.0 |
| `picket_fence` | Wavy fence and a wall BW version.jpg | CC BY-SA 4.0 |
| `picket_fence` | Border and fence Goodnestone Dover Kent England.jpg | CC BY-SA 4.0 |
| `rail_fence` | Split rail fence 2. Arkansas Post National Memorial.jpg | CC BY-SA 4.0 |
| `rail_fence` | Post and rail fence - geograph.org.uk - 2732067.jpg | CC BY-SA 2.0 |
| `stone_fountain` | Fountain of the Sea Horses - DPLA - 979a7ddb5df78412914d60abecd68ae5.jpg | Public domain |
| `stone_fountain` | City Park stone drinking fountain - Twin Falls Idaho.jpg | CC BY-SA 4.0 |
| `stone_fountain` | Hofbrunnen Kirche Bethlehem 05.jpg | CC BY-SA 4.0 |
| `stone_wall` | Weets Hill - dry stone wall and stile - Feb 2025.jpg | CC BY-SA 4.0 |
| `stone_wall` | New section of drystone wall - geograph.org.uk - 1408057.jpg | CC BY-SA 2.0 |
| `village_gate` | The Saturday evening post (1920) (14784812425).jpg | No restrictions |
| `village_chapel` | St Bartholomew Church, Thornley Village, County Durham - geograph.org.uk - 1211708.jpg | CC BY-SA 2.0 |
| `village_cottage` | Half timbered building, All Saint's St - geograph.org.uk - 1298152.jpg | CC BY-SA 2.0 |
| `village_cottage` | Hofanlage Marburger Strasse 25 in Kirchhain-Anzefahr, von Nordwesten.jpg | CC BY-SA 3.0 |
| `village_tavern` | Tudor House - West Street, Warwick - pub sign - Queen Elizabeth I (20537932462).jpg | CC BY-SA 2.0 |
| `village_well` | Kirchspiel, Rödder, Mäusescheune -- 2014 -- 2915-19.jpg | CC BY-SA 4.0 |
| `village_well` | Wanderings in Bible lands- notes of travel in Italy, Greece, Asia-Minor, Egypt, Nubia, Ethiopia, Cush, and Palestine (1894) (14804344643).jpg | No restrictions |
| `village_windmill` | Quainton Windmill - geograph.org.uk - 1595492.jpg | CC BY-SA 2.0 |
| `village_windmill` | Windmill De Viaan in Alkmaar - The Netherlands.jpg | CC BY-SA 4.0 |
| `elephant` | African bush elephant at Charitsaub, Etosha.jpg | CC BY-SA 4.0 |
| `elephant` | Ford B1212 NLGRF photo contact sheet (1976-08-16)(Gerald Ford Library).jpg | Public domain |
| `giraffe` | Reticulated Giraffe at SF Zoo.jpg | CC BY-SA 4.0 |
| `lion` | India Agriculturistan elephant used by a farmer for ploughing from Cosmographia (1544) by Sebastian Münster.jpg | Public domain |
| `lion` | Lion (Panthera leo) male and cub Etosha.jpg | CC BY-SA 4.0 |
| `zebra` | Burchell's zebra (Equus quagga burchellii) females head to tail.jpg | CC BY-SA 4.0 |
| `zoo_gate` | Entrance Court at Buffalo Zoo Correct Apr 13.jpg | Public domain |

Several searches returned weak subjects (an engraving for the planter and the gate, a contact sheet for the second elephant photo, a woodcut for the first lion photo). For those models proportions came from the one usable photo plus general knowledge, which the docstrings say.

## Seen and not seen

Seen in Blender (3q, flank, rear3q) after two rounds for every model, and in the app Walk view (vulkan, Rustic Village, 44 s and 52 s, night): cottage, tavern, chapel, well area, village gate, picket fence, stone wall, flower planter, bench, the zoo gate and a giraffe over the zoo wall. Fixes made from the shots: gable rafters that stuck out of the roof (sign of the rotation), blocky stone cells (amplitude lowered), rocks of the stone wall too round.

Not seen in the app: day, sunset and rain looks; windmill spinning (the `spin` shader was not touched, the hub position is kept); zebra, lion and elephant up close (the zoo is drawn by `ZooView` at table-top scale and the focus shots at 3 m ended inside the animals, at 16 m they were too small); Meadow Hamlet; any Quest 3 run. Lighting in the Blender previews is flat, so hue is judged, not brightness.

## Known gaps

- Face-level colours: patches and stripes are coarse (about 4 cm cells); they read as pattern at walking distance and average to an even tone far away.
- The first lion and elephant reference photos were not usable, so the lion mane is read from one photo.
- `model-parts.test.ts` pins the triangle counts of the elephant (1154) and cottage (3134); they were updated with the new models.

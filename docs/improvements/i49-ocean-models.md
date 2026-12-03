# Ocean models from real references (parts 1 and 2)

**Why.** The ocean recipes were blobby lofts of ellipsoids. Fish, mammals and the wreck now follow the real animals' proportions, fins and colours, built with the shared helpers in `scripts/blender/ocean_helpers.py` (`body` loft with per-station colour, `fin` lens blade, `tube`, `lathe`).

**What.** 13 models rebuilt in `scripts/blender/build_ocean.py`: humpback whale, great white shark, bottlenose dolphin, giant manta, green sea turtle, common octopus, wooden shipwreck, staghorn coral, ocellaris clownfish, spiny pufferfish, sardine school, moon jelly, seahorse.
- Countershading and a second fin tone on the animals, gill slits, ventral pleats, scutes and suckers drawn as colour or small geometry, bands on the clownfish edged with black.
- Staghorn coral is recursive forking branches with pale growing tips; the wreck has ribs, planks, broken masts on a silt mound.
- One fix round after the preview: clownfish pectorals enlarged and swept back (they read as small boxes from the side).
- Motion contract unchanged: nose toward +X, length along +X, same base and centre conventions. Build: `~/.venvs/bpy/bin/python scripts/blender/build_ocean.py --out <dir> --only <name>`.

| Model | Triangles | GLB size | References (`docs/reference/ocean/<name>/sources.json`, Wikimedia Commons, git-ignored) |
|---|---|---|---|
| `whale` | 1892 | 78.3 KB | 2 photos: 031 Humpback whale lobtailing Photo by G; Humpback whale |
| `shark` | 1328 | 60.3 KB | 2 photos: Great White Shark; White shark |
| `dolphin` | 1012 | 46.3 KB | 2 photos: 010 Atlantic bottlenose dolphin jumping ; Tursiops truncatus 01 |
| `manta_ray` | 1052 | 36.8 KB | 2 photos: Giant Manta AdF; Giant oceanic manta ray |
| `sea_turtle` | 1580 | 66.3 KB | 2 photos: Hawaii turtle 2; Total internal reflection of Chelonia my |
| `octopus` | 2172 | 120.1 KB | 2 photos: Octopus vulgaris Merculiano; Pulpo común |
| `shipwreck` | 1706 | 88.0 KB | 2 photos: - TBNMS - Portland - Tane Casserley; Coast watch |
| `staghorn_coral` | 1088 | 55.7 KB | 2 photos: Acropora cervicornis |
| `clownfish` | 888 | 34.3 KB | 2 photos: Amphiprion ocellaris |
| `pufferfish` | 692 | 30.8 KB | 2 photos: Finepatterned Pufferfish; Takifugu poecilonotus by DaijuAzuma |
| `fish_school` | 1456 | 53.3 KB | 2 photos: Beautiful sardine; School of sardines at the Monterey Bay A |
| `jellyfish` | 1448 | 71.5 KB | 2 photos: Aurelia aurita; Moon jellyfish at Gota Sagher |
| `seahorse` | 710 | 38.9 KB | 2 photos: Hippocampus hippocampus; Sabella pavonina - Hippocampus hippocamp |
| `kelp` | 1430 | 77.0 KB | 2 photos: Giant kelp (Macrocystis pyrifera) 01; Macrocystis pyrifera sporophyte at For |
| `seagrass` | 1188 | 55.3 KB | 2 photos: Carbon uptake and photosynthesis in a ; Life history of habitat-forming taxa i (diagrams only; modelled from the species) |
| `brain_coral` | 1262 | 71.3 KB | 2 photos: Diploria labyrinthiformis - MHNT - 201; Coral (Diploria labyrinthiformis), San |
| `coral_fan` | 1330 | 79.1 KB | 2 photos: Gorgonian Sea Fan Coral; Palmate sea fan at Super Fan Reef P606 |
| `tube_sponge` | 999 | 57.3 KB | 2 photos: Tube sponge Davy Crocker Reef 20230712; Tube Sponges Conch Reef 20230713 |
| `sea_anemone` | 1368 | 76.8 KB | 2 photos: Actiniaria; Entacmaea quadricolor (Bubble tip anem |
| `starfish` | 999 | 38.3 KB | 2 photos: Asterias rubens; Etoiles de mer commune (Asterias ruben |
| `sea_urchin` | 1200 | 66.6 KB | 2 photos: Tripneustes ventricosus (West Indian S; Erizo de mar violáceo (Sphaerechinus g |
| `crab` | 1500 | 71.5 KB | 2 photos: Red rock crab, Plagusia chabrus; Shell of red rock crab (Plagusia chabr |
| `seashell` | 1016 | 61.4 KB | 2 photos: Rheumaptera undulata (35740482971); Hydria undulata (wrong subject: a moth; modelled from real whelk shells) |

The 13 GLBs total 799,448 bytes (was 835,264). The 23 ocean GLBs total 1,357,584 bytes (was about 1,393,400), and the catalog is 10,622,088 bytes. Each GLB is under 4500 triangles and 256 KB. No colour uses #00ff00, #0000ff or #ff00ff.

**Seen.** Blender previews only (3q and side contact sheets, `preview_models.py`), judged with the checklist of the `blender-3d-models` skill § 4: parts attached, silhouettes readable, colours plausible.

**Not seen.** The Walk view in the app (skill § 2 step 5, § 4b) was not run, so there are no in-app shots at eye height and no fix rounds from them. Swim motion with the new meshes was covered by the unit tests only. The top view was not rendered. The pufferfish tail and the clownfish fins are still a little blocky. Quest frame rate was not measured.

## Part 2: reef, plants and bottom life

**What.** The other 10 models rebuilt in `build_ocean.py` from the same helpers plus a new `ribbon` (flat lens-section
leaf through points, for kelp blades and seagrass leaves):
- Kelp: haptera holdfast, three stipes with alternate blades, each on a short stalk from a gas bladder (pneumatocyst), plus an apical blade.
- Seagrass: a rooted rhizome with sheathed shoots of three strap leaves with browning tips.
- Brain coral: a low dome (the valley floor) carrying 17 winding, broken ridge tubes, spread evenly over the surface, so the meanders stay sharp at a low triangle count.
- Sea fan: recursive forks (six levels) in one plane, with fine cross-links between neighbouring tips to form the lace.
- Tube sponge: seven lathed tubes with a flared lip, a dark cavity and lumpy walls, bent outward from a fused base.
- Anemone: a striped column, an oral disc with a mouth and a crown of 32 tentacles in three cycles, splayed, with a bulb and a pink tip.
- Starfish: five curved lofted arms with an ambulacral groove underneath, a carinal row of spines, mottling and tubercle dots, and a madreporite.
- Sea urchin: a flattened test with ten meridian bands, 175 spines (shorter in the ambulacra, on top and underneath), and a base-to-tip colour gradient.
- Crab: a lofted toothed carapace, stalked eyes, chelipeds with a palm and two pale fingers, and eight four-segment legs with paler joints.
- Seashell: a log-spiral whorl tube with axial ribs, shoulder knobs, two spiral bands, brown flames and a flared salmon lip, rolled so the aperture faces sideways.
- Contract kept: base at z = 0, plants grow up from z = 0 (shader sway by height), crab front toward +X, names unchanged.
- Fix rounds from the Blender previews: the starfish had stray sticks (BMesh reuses freed vertex slots, so `verts[n0:]` caught spines of earlier arms; new vertices are now tracked by set). The brain coral was lumpy with no readable meanders, which led to the ridge-tube rebuild. The shell bands were hidden by the tube frame drift, so they are now placed by the angle round the whorl. The anemone crown was made splayed, the fan denser, and the sponge and kelp lighter.

The 10 GLBs total 670,152 bytes (were 558,136). The 23 ocean GLBs total 1,469,600 bytes (limit 1,473,000), and the catalog is 10,734,104 bytes. Each GLB is under 4500 triangles and 256 KB, and no colour uses #00ff00, #0000ff or #ff00ff.
`pnpm -C apps/web exec vitest run src/xr/shapes src/engine/swim.test.ts src/templates`: 33 files, 408 tests passed.

**Seen.** Blender 3q and side previews (two or more fix rounds per model). One in-app Walk run in Abyssal Currents at
t = 44 s (`walk-shots.mjs`, focus on whale, shark, octopus, shipwreck, brain_coral, coral_fan, crab, sea_anemone, 5 m):
the brain coral reads as a grooved dome; the anemones show splayed crowns with pink tips; the red sea fans and grey tube
sponges stand in the reef; the crab shows its toothed carapace, jointed legs and claws; kelp and seagrass stand in the
background. Nothing floats or sinks.

**Not seen.** The coral_fan and sea_anemone focus shots put the camera inside a dense cluster (faceted close-ups of a
sponge or coral only), so the fan was judged from the brain-coral shot. The crab carapace mottling and spots barely show
under the polished shader, and its 14-sided loft looks faceted up close. Starfish, urchin, shell, kelp, seagrass and
sponge were not given focus shots of their own. Only one in-app round was run (no second fix-and-look round), and no
day, sunset, night or rain variants were checked. The seagrass and seashell reference folders hold the wrong pictures
(diagrams, a moth), so they need new photos. The brain-coral meanders are coarser and more parallel than the real maze,
because of the byte budget. Quest frame rate was not measured.

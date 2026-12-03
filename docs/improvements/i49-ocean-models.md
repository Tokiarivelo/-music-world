# Ocean models from real references (part 1 of 2)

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

The 13 GLBs total 799,448 bytes (was 835,264). The 23 ocean GLBs total 1,357,584 bytes (was about 1,393,400), and the catalog is 10,622,088 bytes. Each GLB is under 4500 triangles and 256 KB. No colour uses #00ff00, #0000ff or #ff00ff.

**Seen.** Blender previews only (3q and side contact sheets, `preview_models.py`), judged with the checklist of the `blender-3d-models` skill § 4: parts attached, silhouettes readable, colours plausible.

**Not seen.** The Walk view in the app (skill § 2 step 5, § 4b) was not run, so there are no in-app shots at eye height and no fix rounds from them. Swim motion with the new meshes was covered by the unit tests only. The top view was not rendered. The pufferfish tail and the clownfish fins are still a little blocky. Quest frame rate was not measured.

## Not reworked yet

Kelp, seagrass, brain_coral, coral_fan, tube_sponge, sea_anemone, starfish, sea_urchin, crab, seashell (part 2).

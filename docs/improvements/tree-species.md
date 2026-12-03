# Real tree species

**Why.** Trees in the polished towns (Living City, Rustic Village…) were one plane-like model tinted a random saturated green per instance, so trunks turned green and every tree looked the same.

**What.**
- `scripts/blender/build_trees.py` builds eight species from reference photos (`docs/reference/01_tree_species/`, Wikimedia Commons, git-ignored, reference only): London plane (`tree`), English oak, small-leaved lime, silver birch, Lombardy poplar, weeping willow (`MODEL_VARIANTS.tree`), Norway spruce (`conifer`) and stone pine (`MODEL_VARIANTS.conifer`).
- Each species has its own trunk, recursive limbs clipped to a crown envelope, clumps of leaves and palette. `ModelSpec.scale` sets the crown width relative to the plane, so an oak is broad and a poplar a column at the same footprint.
- `tree` and `conifer` are `natural`; in city mode the instance colour is now a neutral value (`TREE_NEUTRAL`) with a slight brightness variation, and the horizon ring does the same, so the species colours show.
- Build: `~/.venvs/bpy/bin/python scripts/blender/build_trees.py` (`--only tree_oak`).

**Known gaps.** The horizon ring still draws only the base `tree` / `conifer` (no variants). Tri counts are 3000 to 10700 per species (the Quest budget is suspended, see `tech.md`); decimate before a Quest release. Seen on screen: poplar at night (Living City, Walk view). Oak, plane, linden, birch, willow, spruce and pine were checked in Blender previews only; day, sunset and rain were not checked.

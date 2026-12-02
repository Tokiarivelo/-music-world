# Requirements — 14 base plans (selectable ground plans for a world)

Every town stands on the same base: a disc inside a river ring and a ring of mountains. This spec adds **plans**: named
shapes of that base, chosen per template, so worlds look different the way fantasy towns do (a farm hamlet on a river bend,
a district closed by concentric walls, a citadel on a hill, a star fortress, a town on an island).

Inspiration (shapes only, no names, art or maps are copied): rural hamlets of fantasy anime (lanes, fields, a mill),
concentric walled districts with gates, a walled capital with a keep on a hill, a bastion fort, a lake city.

1. A template picks a plan by id (`generators.plan`); no plan = `ring`, the current base, unchanged byte for byte.
2. A plan changes only data the base already has: how many streets are kept, how much of the disc is built, the shape and
   width of the river ring, how dense each district is, and three new base features (walls with gates, farmland, a keep).
3. Walls follow the shape of the plan, have a gate wherever a kept street crosses them, and appear with the music like
   the rest of the ground (the reveal front).
4. Farmland fills the ring between the town and the river when the plan leaves one; it is ground colour only, no objects.
5. A keep (central plinth) keeps its spot free of lots and holds the first monument.
6. Traffic, lamps, metro, bridges, walk map and the editor keep working on every plan (they read the `City`).
7. The set of plans is an enum in the schema (pydantic, zod) and in the editor; the director never invents one.
8. At least five featured templates, one per plan, each passing the notes-build-world and look checks.
9. Budget: ground geometry stays one draw call; walls and fields add under 12 000 triangles per plan.
10. Placement follows the plan: lots, gardens, monuments and roadside spots are generated from the plan, not from the
    ring grid. Density depends on the band (inside the inner wall, between walls, outside), houses turn toward the
    centre or the keep when the plan says so (`radial`), tall variants cluster near the keep, and the first spots are
    always the centre of the plan, so the music still builds the world from the middle outwards.
11. Choosing a template or a ground plan uses a carousel of 3D miniatures: the ground, water, mountains and a house for
    every lot of the world, small enough to see the plan at a glance. The current miniature turns by itself, can be
    turned and zoomed with the mouse, a finger or the keyboard, and can never be edited (no picking, no tools).
12. One WebGL canvas per carousel (the others are cheap placeholders), a visible fallback when WebGL is missing, reduced
    motion stops the turning, every control is labelled in en/fr/mg.
13. Playing a world takes two independent choices: the world (New York, a village, a reef) and the ground plan its objects
    stand on. Each is a 3D miniature carousel. The plan carousel is drawn with the chosen world and starts on "the world's
    own plan"; picking nothing keeps the plan the world comes with. The choice travels in the URL (`?template=`, `?plan=`)
    and in the playlist, and is offered where a world is chosen: the song's `/choose` page and the player's picker.

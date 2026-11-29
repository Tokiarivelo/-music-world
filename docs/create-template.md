# Create and publish your own template

Music World templates are plain JSON data (`music-world.template.v1`) that describe a world's palette, terrain,
musical staff, lighting/effects, note-to-object rules, zones, and 3D shape recipes. Anyone can craft a new world
and share it in the community store.

## 1. Open the template editor

- **From any world:** on `/play/demo` (or `/play/<projectId>`), click **Edit a copy** to fork the active template.
- **From scratch or a store template:** open `/editor` directly, or pick a card on `/templates` and click **Edit a copy**.
- **Top-down map layout:** open `/maps` (`?from=<template id>`) to place, move, rotate, scale, and array objects on the
  plate from above, then save or preview in the 3D world.

## 2. Customize the world

Inside `/editor`:

- **Palette & atmosphere:** pick the background, primary, accent, secondary, and staff colors. The editor checks staff
  contrast automatically so notes stay readable.
- **Terrain, staff, and effects:** tune the plate shape, staff glow, particles, and lighting.
- **Note rules & zones:** map musical stems (drums, bass, vocals, other) and pitch/energy ranges to built-in 3D shapes
  or custom recipes, and place them in zones on the plate.
- **3D shape recipes:** open any object in the 3D part editor to tweak parts, proportions, variants, and triangle
  budgets. Saving is blocked if the template exceeds the draw-call or triangle budget so worlds stay smooth on desktop
  and Meta Quest.
- **Live preview:** watch your changes react in real time over *Neon Nocturne* (or pass `?project=<id>` to preview
  with your own uploaded song).

You can download your template JSON at any time without signing in.

## 3. Publish to the community store

1. Sign in on `/sign-in` with your e-mail address (single-use magic link).
2. In `/editor` (or on `/play/demo` after generating a world with the AI World Director), click **Publish to the store**.
3. The API re-validates the template against the schema (32 KB max, valid recipes, readable staff contrast, plain-text
   name), generates a thumbnail, and lists it in `/templates`.

## 4. Share and play in VR

Once published, anyone can open your template from `/templates` (**Use this template**) or directly via:

```text
/play/demo?template=<template-id>
```

On a Meta Quest, open the same link in Quest Browser and press **Enter VR** to step inside your world.

/**
 * Stock objects as part-tree recipes, so they open in the object editor (spec 12). They follow the proportions of the
 * runtime builtin kinds (`house-shapes.ts`, `object-shapes.ts`) in simplified form: the world keeps rendering its own
 * lit geometries (window shaders and baked colours need normals); these recipes are the editable copies a creator
 * starts from. All sizes are in the unit footprint, height normalised to 1 by `buildRecipeGeometry`.
 */
import { plainMaterial, type PartNode } from "./node-builder";
import type { ShapeRecipe } from "./recipe-builder";

export type Spec = Pick<PartNode, "id" | "name" | "primitive"> &
  Partial<Pick<PartNode, "parent" | "sides" | "taper" | "hidden" | "rings" | "profile" | "loft">> & {
    /** Hex tint of the part (it tints the colour the notes give the object; white keeps it) and its glow, 0..1. */
    color?: string;
    emissive?: number;
    size: [number, number, number];
    at?: [number, number, number];
    rot?: [number, number, number];
  };

function node(s: Spec): PartNode {
  const [x, y, z] = s.at ?? [0, 0, 0];
  const [rx, ry, rz] = s.rot ?? [0, 0, 0];
  return {
    id: s.id,
    name: s.name,
    primitive: s.primitive,
    parent: s.parent ?? null,
    hidden: s.hidden ?? false,
    position: { x, y, z },
    rotation: { x: rx, y: ry, z: rz },
    size: { x: s.size[0], y: s.size[1], z: s.size[2] },
    sides: s.sides ?? 8,
    taper: s.taper ?? 1,
    material: { ...plainMaterial(), color: s.color ?? null, emissive: s.emissive ?? 0 }, bevel: 0, profile: s.profile ?? [], rings: s.rings ?? [], loft: s.loft ?? { x: 1, z: 1, dx: 0, dz: 0 }, mesh: null, operation: "add" as const,
  };
}

export function recipe(
  name: string,
  nodes: Spec[],
  footprint: number,
  heightScale = 1,
): ShapeRecipe {
  return {
    schema: "music-world.shape.v1",
    name,
    parts: [],
    nodes: nodes.map(node),
    variants: [],
    model: null,
    budget: { maxTriangles: 500 },
    footprint,
    heightScale,
  };
}

export const STOCK_RECIPES: readonly ShapeRecipe[] = [
  recipe(
    "house",
    [
      { id: "walls", name: "Walls", primitive: "box", size: [0.84, 0.5, 0.64] },
      {
        id: "roof",
        name: "Roof",
        primitive: "gable",
        parent: "walls",
        at: [0, 0.5, 0],
        size: [0.92, 0.32, 0.72],
      },
      {
        id: "chimney",
        name: "Chimney",
        primitive: "box",
        parent: "walls",
        at: [0.26, 0.5, -0.12],
        size: [0.1, 0.34, 0.1],
      },
      {
        id: "door",
        name: "Door",
        primitive: "box",
        parent: "walls",
        at: [0, 0, 0.32],
        size: [0.14, 0.26, 0.04],
      },
      {
        id: "window_l",
        name: "Window left",
        primitive: "box",
        parent: "walls",
        at: [-0.26, 0.2, 0.32],
        size: [0.14, 0.14, 0.04],
      },
      {
        id: "window_r",
        name: "Window right",
        primitive: "box",
        parent: "walls",
        at: [0.26, 0.2, 0.32],
        size: [0.14, 0.14, 0.04],
      },
    ],
    0.4,
  ),
  recipe(
    "tower",
    [
      { id: "body", name: "Body", primitive: "box", size: [0.7, 0.7, 0.7] },
      {
        id: "setback",
        name: "Set-back top",
        primitive: "box",
        parent: "body",
        at: [0, 0.7, 0],
        size: [0.46, 0.2, 0.46],
      },
      {
        id: "antenna",
        name: "Antenna",
        primitive: "cone",
        parent: "setback",
        at: [0, 0.2, 0],
        size: [0.1, 0.3, 0.1],
        sides: 6,
      },
    ],
    0.3,
  ),
  recipe(
    "tree",
    [
      {
        id: "trunk",
        name: "Trunk",
        primitive: "cylinder",
        size: [0.14, 0.4, 0.14],
        sides: 6,
      },
      {
        id: "crown",
        name: "Crown",
        primitive: "sphere",
        parent: "trunk",
        at: [0, 0.28, 0],
        size: [0.7, 0.62, 0.7],
      },
      {
        id: "crown_top",
        name: "Crown top",
        primitive: "sphere",
        parent: "crown",
        at: [0.06, 0.38, 0.04],
        size: [0.4, 0.36, 0.4],
      },
    ],
    0.5,
  ),
  recipe(
    "conifer",
    [
      {
        id: "trunk",
        name: "Trunk",
        primitive: "cylinder",
        size: [0.1, 0.22, 0.1],
        sides: 6,
      },
      {
        id: "tier_1",
        name: "Tier 1",
        primitive: "cone",
        parent: "trunk",
        at: [0, 0.14, 0],
        size: [0.7, 0.4, 0.7],
        sides: 7,
      },
      {
        id: "tier_2",
        name: "Tier 2",
        primitive: "cone",
        parent: "trunk",
        at: [0, 0.4, 0],
        size: [0.52, 0.36, 0.52],
        sides: 7,
      },
      {
        id: "tier_3",
        name: "Tier 3",
        primitive: "cone",
        parent: "trunk",
        at: [0, 0.64, 0],
        size: [0.34, 0.32, 0.34],
        sides: 7,
      },
    ],
    0.45,
  ),
  recipe(
    "car",
    [
      {
        id: "body",
        name: "Body",
        primitive: "box",
        at: [0, 0.2, 0],
        size: [0.9, 0.3, 0.46],
      },
      {
        id: "cabin",
        name: "Cabin",
        primitive: "box",
        parent: "body",
        at: [-0.04, 0.3, 0],
        size: [0.5, 0.26, 0.4],
      },
      {
        id: "wheel_fl",
        name: "Wheel front left",
        primitive: "cylinder",
        parent: "body",
        at: [0.28, -0.08, 0.2],
        rot: [90, 0, 0],
        size: [0.2, 0.08, 0.2],
        sides: 8,
      },
      {
        id: "wheel_fr",
        name: "Wheel front right",
        primitive: "cylinder",
        parent: "body",
        at: [0.28, -0.08, -0.2],
        rot: [-90, 0, 0],
        size: [0.2, 0.08, 0.2],
        sides: 8,
      },
      {
        id: "wheel_bl",
        name: "Wheel back left",
        primitive: "cylinder",
        parent: "body",
        at: [-0.28, -0.08, 0.2],
        rot: [90, 0, 0],
        size: [0.2, 0.08, 0.2],
        sides: 8,
      },
      {
        id: "wheel_br",
        name: "Wheel back right",
        primitive: "cylinder",
        parent: "body",
        at: [-0.28, -0.08, -0.2],
        rot: [-90, 0, 0],
        size: [0.2, 0.08, 0.2],
        sides: 8,
      },
    ],
    0.5,
    0.6,
  ),
  // Street furniture: stands on a sidewalk of the town, its front (+z) toward the road. Panels take the colour of the notes.
  recipe(
    "billboard",
    [
      { id: "post_l", name: "Post left", primitive: "box", size: [0.05, 0.56, 0.05], at: [-0.3, 0, 0], color: "#3a3d45" },
      { id: "post_r", name: "Post right", primitive: "box", size: [0.05, 0.56, 0.05], at: [0.3, 0, 0], color: "#3a3d45" },
      { id: "frame", name: "Frame", primitive: "box", size: [0.92, 0.44, 0.06], at: [0, 0.5, 0], color: "#2b2d33" },
      { id: "panel", name: "Panel", primitive: "box", size: [0.84, 0.36, 0.02], at: [0, 0.54, 0.035], color: "#ffffff", emissive: 0.5 },
      { id: "stripe", name: "Stripe", primitive: "box", size: [0.84, 0.07, 0.02], at: [0, 0.54, 0.045], color: "#f4f1e6", emissive: 0.7 },
      { id: "lamp_l", name: "Lamp left", primitive: "box", size: [0.06, 0.05, 0.16], at: [-0.28, 0.94, 0.07], color: "#fff2b8", emissive: 1 },
      { id: "lamp_m", name: "Lamp middle", primitive: "box", size: [0.06, 0.05, 0.16], at: [0, 0.94, 0.07], color: "#fff2b8", emissive: 1 },
      { id: "lamp_r", name: "Lamp right", primitive: "box", size: [0.06, 0.05, 0.16], at: [0.28, 0.94, 0.07], color: "#fff2b8", emissive: 1 },
      { id: "walk", name: "Catwalk", primitive: "box", size: [0.92, 0.02, 0.1], at: [0, 0.48, -0.07], color: "#5a5e68" },
    ],
    0.5,
    1.15,
  ),
  recipe(
    "road_sign",
    [
      { id: "pole", name: "Pole", primitive: "cylinder", size: [0.05, 0.7, 0.05], sides: 8, at: [0, 0, 0], color: "#9096a0" },
      { id: "rim", name: "Rim", primitive: "cylinder", size: [0.4, 0.03, 0.4], sides: 12, at: [0, 0.8, 0.03], rot: [90, 0, 0], color: "#ffffff", emissive: 0.3 },
      { id: "face", name: "Face", primitive: "cylinder", size: [0.32, 0.03, 0.32], sides: 12, at: [0, 0.8, 0.045], rot: [90, 0, 0], color: "#e8e8ea" },
      { id: "bar", name: "Bar", primitive: "box", size: [0.2, 0.05, 0.02], at: [0, 0.78, 0.07], color: "#ffffff", emissive: 0.4 },
    ],
    0.3,
    0.9,
  ),
  recipe(
    "street_sign",
    [
      { id: "pole", name: "Pole", primitive: "cylinder", size: [0.05, 0.62, 0.05], sides: 8, at: [0, 0, 0], color: "#9096a0" },
      { id: "board", name: "Board", primitive: "box", size: [0.7, 0.24, 0.03], at: [0, 0.6, 0.03], color: "#ffffff", emissive: 0.25 },
      { id: "edge", name: "Edge", primitive: "box", size: [0.74, 0.28, 0.02], at: [0, 0.58, 0.02], color: "#eef2ee" },
      { id: "arrow", name: "Arrow", primitive: "box", size: [0.42, 0.06, 0.02], at: [-0.05, 0.69, 0.055], color: "#2b2d33" },
      { id: "head", name: "Arrow head", primitive: "prism", size: [0.14, 0.12, 0.02], sides: 3, taper: 0, at: [0.22, 0.66, 0.055], rot: [0, 0, -90], color: "#2b2d33" },
    ],
    0.45,
    0.8,
  ),
  // Builtin kinds as editable copies (spec 13, 5.5): the same proportions as the procedural shapes in `builtin-shapes.ts` and `object-shapes.ts`.
  // Equalizer needles: thin 4-sided cones side by side, tallest in the middle.
  recipe(
    "spike",
    [
      { id: "needle_1", name: "Needle 1", primitive: "cone", at: [-0.4615, 0, -0.24], size: [0.07, 0.32, 0.07], sides: 4 },
      { id: "needle_2", name: "Needle 2", primitive: "cone", at: [-0.3846, 0, 0], size: [0.07, 0.5, 0.07], sides: 4 },
      { id: "needle_3", name: "Needle 3", primitive: "cone", at: [-0.3077, 0, 0.24], size: [0.07, 0.42, 0.07], sides: 4 },
      { id: "needle_4", name: "Needle 4", primitive: "cone", at: [-0.2308, 0, -0.12], size: [0.07, 0.7, 0.07], sides: 4 },
      { id: "needle_5", name: "Needle 5", primitive: "cone", at: [-0.1538, 0, 0.12], size: [0.07, 0.86, 0.07], sides: 4 },
      { id: "needle_6", name: "Needle 6", primitive: "cone", at: [-0.0769, 0, -0.24], size: [0.07, 1, 0.07], sides: 4 },
      { id: "needle_7", name: "Needle 7", primitive: "cone", at: [0, 0, 0], size: [0.07, 0.78, 0.07], sides: 4 },
      { id: "needle_8", name: "Needle 8", primitive: "cone", at: [0.0769, 0, 0.24], size: [0.07, 0.9, 0.07], sides: 4 },
      { id: "needle_9", name: "Needle 9", primitive: "cone", at: [0.1538, 0, -0.12], size: [0.07, 0.62, 0.07], sides: 4 },
      { id: "needle_10", name: "Needle 10", primitive: "cone", at: [0.2308, 0, 0.12], size: [0.07, 0.46, 0.07], sides: 4 },
      { id: "needle_11", name: "Needle 11", primitive: "cone", at: [0.3077, 0, -0.24], size: [0.07, 0.55, 0.07], sides: 4 },
      { id: "needle_12", name: "Needle 12", primitive: "cone", at: [0.3846, 0, 0], size: [0.07, 0.36, 0.07], sides: 4 },
      { id: "needle_13", name: "Needle 13", primitive: "cone", at: [0.4615, 0, 0.24], size: [0.07, 0.28, 0.07], sides: 4 },
    ],
    0.5,
    1,
  ),
  // Crystal: an octahedron (a lathe of 4 sides with a wide middle ring).
  recipe(
    "crystal",
    [
      { id: "body", name: "Body", primitive: "lathe", at: [0, 0, 0], size: [1, 1, 1], sides: 4, rings: [{ r: 0, y: 0 }, { r: 0.5, y: 0.5 }, { r: 0, y: 1 }] },
    ],
    0.5,
    1,
  ),
  // Cluster: a faceted rock, close to the icosahedron of the procedural shape.
  recipe(
    "cluster",
    [
      { id: "body", name: "Body", primitive: "lathe", at: [0, 0, 0], size: [1, 1, 1], sides: 5, rings: [{ r: 0, y: 0 }, { r: 0.45, y: 0.27 }, { r: 0.45, y: 0.73 }, { r: 0, y: 1 }] },
    ],
    0.5,
    1,
  ),
  // Cloud: five overlapping puffs, grey underneath, white on top.
  recipe(
    "cloud",
    [
      { id: "puff_1", name: "Puff 1", primitive: "sphere", at: [-0.2516, -0.074, 0], size: [0.444, 0.296, 0.37], color: "#c7ccdb" },
      { id: "puff_2", name: "Puff 2", primitive: "sphere", at: [0.0444, -0.0888, 0.0148], size: [0.5624, 0.444, 0.444] },
      { id: "puff_3", name: "Puff 3", primitive: "sphere", at: [0.2812, -0.0592, -0.0222], size: [0.3848, 0.2664, 0.3256], color: "#c7ccdb" },
      { id: "puff_4", name: "Puff 4", primitive: "sphere", at: [-0.0666, 0.074, -0.037], size: [0.3552, 0.296, 0.296] },
      { id: "puff_5", name: "Puff 5", primitive: "sphere", at: [0.1554, 0.0888, 0.0444], size: [0.296, 0.2368, 0.2664] },
    ],
    0.5,
    0.48,
  ),
  // Bush: three leafy blobs.
  recipe(
    "bush",
    [
      { id: "blob_1", name: "Blob 1", primitive: "sphere", at: [0, 0, 0], size: [0.6, 0.4, 0.56], color: "#59a76b" },
      { id: "blob_2", name: "Blob 2", primitive: "sphere", at: [0.22, 0.01, 0.08], size: [0.4, 0.32, 0.36], color: "#8cd980" },
      { id: "blob_3", name: "Blob 3", primitive: "sphere", at: [-0.2, 0.01, -0.06], size: [0.4, 0.3, 0.36], color: "#8cd980" },
    ],
    0.5,
    0.45,
  ),
  // Bicycle: two thin wheels, three frame bars, a seat and handlebars; length along x.
  recipe(
    "bicycle",
    [
      { id: "wheel_front", name: "Front wheel", primitive: "cylinder", at: [0.32, 0.17, -0.015], size: [0.34, 0.03, 0.34], rot: [90, 0, 0], sides: 8, color: "#141419" },
      { id: "wheel_back", name: "Back wheel", primitive: "cylinder", at: [-0.32, 0.17, -0.015], size: [0.34, 0.03, 0.34], rot: [90, 0, 0], sides: 8, color: "#141419" },
      { id: "bar_top", name: "Top bar", primitive: "box", at: [0, 0.27, 0], size: [0.6, 0.02, 0.02], rot: [0, 0, 6.9], color: "#bfc7d1" },
      { id: "bar_seat", name: "Seat bar", primitive: "box", at: [-0.12, 0.29, 0], size: [0.4, 0.02, 0.02], rot: [0, 0, -57], color: "#bfc7d1" },
      { id: "bar_fork", name: "Fork", primitive: "box", at: [0.2, 0.29, 0], size: [0.4, 0.02, 0.02], rot: [0, 0, 69], color: "#bfc7d1" },
      { id: "seat", name: "Seat", primitive: "box", at: [-0.2, 0.445, 0], size: [0.1, 0.03, 0.05], color: "#141419" },
      { id: "handlebar", name: "Handlebar", primitive: "box", at: [0.34, 0.445, 0], size: [0.03, 0.03, 0.22], color: "#141419" },
    ],
    0.5,
    0.48,
  ),
  // Airplane: fuselage along x, swept wings along z, two engines, tail fin and tailplane.
  recipe(
    "airplane",
    [
      { id: "fuselage", name: "Fuselage", primitive: "cylinder", at: [0.32, 0.2, 0], size: [0.1411, 0.72, 0.1411], rot: [0, 0, 90], sides: 10, color: "#fff2e6" },
      { id: "nose", name: "Nose", primitive: "cone", at: [0.32, 0.2, 0], size: [0.1613, 0.144, 0.1613], rot: [0, 0, -90], sides: 10, color: "#bfc7d1" },
      { id: "wing", name: "Wing", primitive: "box", at: [-0.004, 0.18, 0], size: [0.216, 0.02, 1], color: "#bfc7d1" },
      { id: "engine_l", name: "Engine left", primitive: "cylinder", at: [0.104, 0.15, 0.28], size: [0.0706, 0.1152, 0.0706], rot: [0, 0, 90], sides: 8, color: "#bfc7d1" },
      { id: "engine_r", name: "Engine right", primitive: "cylinder", at: [0.104, 0.15, -0.28], size: [0.0706, 0.1152, 0.0706], rot: [0, 0, 90], sides: 8, color: "#bfc7d1" },
      { id: "tailplane", name: "Tailplane", primitive: "box", at: [-0.364, 0.19, 0], size: [0.1008, 0.02, 0.36], color: "#bfc7d1" },
      { id: "fin", name: "Tail fin", primitive: "box", at: [-0.3712, 0.2, 0], size: [0.1008, 0.2, 0.02], color: "#8cb3d9" },
      { id: "windows_l", name: "Windows left", primitive: "box", at: [0.176, 0.2375, 0.07], size: [0.252, 0.025, 0.02], color: "#8cb3d9" },
      { id: "windows_r", name: "Windows right", primitive: "box", at: [0.176, 0.2375, -0.07], size: [0.252, 0.025, 0.02], color: "#8cb3d9" },
    ],
    0.5,
    0.23,
  ),
  // Terrain ridge: a main peak and two shoulders, like the creased height field.
  recipe(
    "terrain_ridge",
    [
      { id: "peak", name: "Main peak", primitive: "cone", at: [0.05, 0, 0], size: [0.84, 1, 0.84], sides: 7 },
      { id: "shoulder_l", name: "Left shoulder", primitive: "cone", at: [-0.2, 0, 0.1], size: [0.56, 0.62, 0.56], sides: 6 },
      { id: "shoulder_r", name: "Right shoulder", primitive: "cone", at: [0.22, 0, -0.12], size: [0.54, 0.5, 0.54], sides: 6 },
    ],
    0.9,
    0.4,
  ),
  // Metro train (`buildTrainGeometry`): three cars, head toward +x; the instance colour paints the body in the colour of its line.
  recipe(
    "train",
    [
      { id: "car1_body", name: "Car 1 body", primitive: "box", at: [-0.3, 0.012, 0], size: [0.288, 0.088, 0.116] },
      { id: "car1_stripe", name: "Car 1 stripe", primitive: "box", at: [-0.3, 0.06, 0], size: [0.288, 0.02, 0.117], color: "#8c8c8c" },
      { id: "car1_windows", name: "Car 1 windows", primitive: "box", at: [-0.3, 0.078, 0], size: [0.24, 0.02, 0.1184], color: "#3b5266" },
      { id: "car1_roof", name: "Car 1 roof", primitive: "box", at: [-0.3, 0.1, 0], size: [0.288, 0.02, 0.1], color: "#d8d4c8" },
      { id: "car2_body", name: "Car 2 body", primitive: "box", at: [0, 0.012, 0], size: [0.288, 0.088, 0.116] },
      { id: "car2_stripe", name: "Car 2 stripe", primitive: "box", at: [0, 0.06, 0], size: [0.288, 0.02, 0.117], color: "#8c8c8c" },
      { id: "car2_windows", name: "Car 2 windows", primitive: "box", at: [0, 0.078, 0], size: [0.24, 0.02, 0.1184], color: "#3b5266" },
      { id: "car2_roof", name: "Car 2 roof", primitive: "box", at: [0, 0.1, 0], size: [0.288, 0.02, 0.1], color: "#d8d4c8" },
      { id: "car3_body", name: "Car 3 body", primitive: "box", at: [0.3, 0.012, 0], size: [0.288, 0.088, 0.116] },
      { id: "car3_stripe", name: "Car 3 stripe", primitive: "box", at: [0.3, 0.06, 0], size: [0.288, 0.02, 0.117], color: "#8c8c8c" },
      { id: "car3_windows", name: "Car 3 windows", primitive: "box", at: [0.3, 0.078, 0], size: [0.24, 0.02, 0.1184], color: "#3b5266" },
      { id: "car3_roof", name: "Car 3 roof", primitive: "box", at: [0.3, 0.1, 0], size: [0.288, 0.02, 0.1], color: "#d8d4c8" },
      { id: "nose", name: "Nose", primitive: "box", at: [0.462, 0.02, 0], size: [0.024, 0.07, 0.1], color: "#3b5266" },
    ],
    1.2,
    0.12,
  ),
  // Cable car cabin (`buildCabinGeometry`): body, windows all round, a shallow roof, the grip bar and the hanger arm; the origin of the model is the cabin floor.
  recipe(
    "cabin",
    [
      { id: "hanger", name: "Hanger arm", primitive: "box", at: [0, 0.1, 0], size: [0.06, 0.16, 0.06], color: "#3b3d44" },
      { id: "grip", name: "Grip bar", primitive: "box", at: [0, 0.101, 0], size: [0.07, 0.02, 0.27], color: "#3b3d44" },
      { id: "body", name: "Body", primitive: "box", at: [0, 0, 0], size: [0.3, 0.079, 0.27] },
      { id: "windows", name: "Windows", primitive: "box", at: [0, 0.019, 0], size: [0.306, 0.036, 0.276], color: "#3b5266" },
      { id: "roof", name: "Roof", primitive: "cone", at: [0, 0.079, 0], size: [0.466, 0.022, 0.425], rot: [0, 45, 0], sides: 4, color: "#d8d4c8" },
    ],
    0.5,
    1.7,
  ),
];

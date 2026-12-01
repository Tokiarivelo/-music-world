import { describe, expect, it } from "vitest";
import { booleanFallbackIds, buildNodeGeometries, buildNodePieces, plainMaterial, type PartNode } from "./node-builder";
import { isManifold } from "./node-csg";
import { buildRecipeGeometry, type ShapeRecipe } from "./recipe-builder";
import { triangleCount } from "./builtin-shapes";

const node = (extra: Partial<PartNode> & Pick<PartNode, "id">): PartNode =>
  ({
    name: extra.id,
    primitive: "box",
    hidden: false,
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    size: { x: 1, y: 1, z: 1 },
    sides: 8,
    taper: 1,
    ...extra,
  }) as PartNode;

const bounds = (g: ReturnType<typeof buildNodeGeometries>[number]) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe("node builder", () => {
  it.each([
    ["box", 12],
    ["cylinder", 32],
    ["cone", 16],
    ["sphere", 80],
    ["prism", 32],
    ["gable", 8],
  ] as const)("%s has %i triangles and stands on y = 0", (primitive, tris) => {
    const [g] = buildNodeGeometries([node({ id: "a", primitive })]);
    expect(triangleCount(g!)).toBe(tris);
    const b = bounds(g!);
    expect(b.min.y).toBeCloseTo(0, 6);
    expect(b.max.y).toBeCloseTo(1, 6);
  });

  it("applies size, position and the parent frame, and skips hidden nodes but keeps their children", () => {
    const geoms = buildNodeGeometries([
      node({ id: "p", hidden: true, position: { x: 0.2, y: 0.1, z: 0 } }),
      node({
        id: "c",
        parent: "p",
        position: { x: 0, y: 0.5, z: 0 },
        size: { x: 0.2, y: 0.4, z: 0.2 },
      }),
    ]);
    expect(geoms).toHaveLength(1);
    const b = bounds(geoms[0]!);
    expect(b.min.x).toBeCloseTo(0.1, 6);
    expect(b.max.x).toBeCloseTo(0.3, 6);
    expect(b.min.y).toBeCloseTo(0.6, 6);
    expect(b.max.y).toBeCloseTo(1.0, 6);
  });

  it("rotates a child with its parent", () => {
    const [, child] = buildNodeGeometries([
      node({ id: "p", rotation: { x: 0, y: 90, z: 0 } }),
      node({
        id: "c",
        parent: "p",
        position: { x: 0.5, y: 0, z: 0 },
        size: { x: 0.1, y: 0.1, z: 0.1 },
      }),
    ]);
    const b = bounds(child!);
    expect(b.min.z).toBeCloseTo(-0.55, 5); // +x of the parent turns to -z with a 90° yaw
  });

  it("builds a recipe from nodes only, normalised to height 1", () => {
    const recipe = {
      name: "hut",
      nodes: [node({ id: "w", size: { x: 0.8, y: 0.4, z: 0.8 } })],
      parts: [],
    } as unknown as ShapeRecipe;
    const g = buildRecipeGeometry(recipe)!;
    const b = bounds(g);
    expect(b.max.y - b.min.y).toBeCloseTo(1, 6);
    expect(triangleCount(g)).toBe(12);
  });
});

describe('part look', () => {
  const base = (m: Partial<PartNode['material']>): PartNode => node({ id: 'x', material: { ...plainMaterial(), ...m } });

  it('gives no colour attribute to plain parts', () => {
    const [g] = buildNodeGeometries([base({})]);
    expect(g!.hasAttribute('color')).toBe(false);
  });

  it('tints a part from a hex, a palette role, and boosts a glowing one', () => {
    const [a, b, c] = buildNodeGeometries(
      [base({ color: '#ff0000' }), base({ colorRole: 'accent' }), base({ emissive: 1 })].map((n, i) => ({ ...n, id: `n${i}` })),
      { accent: '#00ff00' },
    );
    expect(a!.getAttribute('color').getX(0)).toBeGreaterThan(0.9);
    expect(a!.getAttribute('color').getY(0)).toBe(0);
    expect(b!.getAttribute('color').getY(0)).toBeGreaterThan(0.9);
    expect(b!.getAttribute('color').getX(0)).toBe(0);
    expect(c!.getAttribute('color').getX(0)).toBeCloseTo(1.6);
  });
});

describe('part textures', () => {
  const tex = (texture: PartNode['material']['texture'], id: string) => node({ id, material: { ...plainMaterial(), texture } });

  it('adds the pattern id per vertex only when a part is textured', () => {
    const [plain] = buildNodeGeometries([tex('none', 'a')]);
    expect(plain!.hasAttribute('aTex')).toBe(false);
    const [a, b] = buildNodeGeometries([tex('brick', 'a'), tex('none', 'b')]);
    expect(a!.getAttribute('aTex').getX(0)).toBe(1);
    expect(b!.getAttribute('aTex').getX(0)).toBe(0);
  });

  it('keeps one attribute set when a recipe mixes textured nodes and legacy parts', () => {
    const recipe = {
      schema: 'music-world.shape.v1', name: 'mix', budget: { maxTriangles: 500 }, footprint: 0.5, heightScale: 1,
      parts: [{ op: 'box', width: 0.4, depth: 0.4, height: 0.4 }],
      nodes: [tex('glass', 'g')],
    } as unknown as ShapeRecipe;
    const g = buildRecipeGeometry(recipe)!;
    expect(g.getAttribute('aTex').count).toBe(g.getAttribute('position').count);
  });
});

describe("lathe primitive", () => {
  const vase = [
    { r: 0.3, y: 0 },
    { r: 0.5, y: 0.4 },
    { r: 0.2, y: 0.8 },
    { r: 0, y: 1 },
  ];
  const lathe = (rings: { r: number; y: number }[], sides = 8) =>
    node({ id: "l", primitive: "lathe", rings, sides, size: { x: 1, y: 1, z: 1 } } as Partial<PartNode> & { id: string });

  it("matches the triangle count of the pydantic contract (16 + 16 + 8 + 8)", () => {
    const [g] = buildNodeGeometries([lathe(vase)]);
    expect(g!.getAttribute("position").count / 3).toBe(48);
    const [cyl] = buildNodeGeometries([lathe([{ r: 0.4, y: 0 }, { r: 0.4, y: 1 }], 6)]);
    expect(cyl!.getAttribute("position").count / 3).toBe(24); // 4n like a cylinder
  });

  it("stands on y = 0 and is as wide as its widest ring", () => {
    const [g] = buildNodeGeometries([lathe(vase)]);
    const b = bounds(g!);
    expect(b.min.y).toBeCloseTo(0);
    expect(b.max.y).toBeCloseTo(1);
    expect(b.max.x).toBeCloseTo(0.5);
  });

  it("faces outward on every triangle", () => {
    const [g] = buildNodeGeometries([lathe([{ r: 0.3, y: 0 }, { r: 0.5, y: 0.5 }, { r: 0.3, y: 1 }], 8)]);
    const p = g!.getAttribute("position");
    for (let i = 0; i < p.count; i += 3) {
      const a = [p.getX(i), p.getY(i), p.getZ(i)];
      const b = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)];
      const c = [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)];
      const n = [
        (b[1]! - a[1]!) * (c[2]! - a[2]!) - (b[2]! - a[2]!) * (c[1]! - a[1]!),
        (b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!),
        (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!),
      ];
      const m = [(a[0]! + b[0]! + c[0]!) / 3, (a[1]! + b[1]! + c[1]!) / 3 - 0.5, (a[2]! + b[2]! + c[2]!) / 3];
      expect(n[0]! * m[0]! + n[1]! * m[1]! + n[2]! * m[2]!, `triangle ${i / 3}`).toBeGreaterThan(0);
    }
  });
});

describe("loft primitive", () => {
  const loft = (top: { x: number; z: number; dx: number; dz: number }) =>
    node({ id: "f", primitive: "loft", loft: top, size: { x: 1, y: 1, z: 1 } } as Partial<PartNode> & { id: string });

  it("has 12 triangles like the pydantic contract", () => {
    const [g] = buildNodeGeometries([loft({ x: 0.5, z: 0.5, dx: 0, dz: 0 })]);
    expect(g!.getAttribute("position").count / 3).toBe(12);
  });

  it("narrows to the top section and shifts it", () => {
    const [g] = buildNodeGeometries([loft({ x: 0.4, z: 1, dx: 0.3, dz: 0 })]);
    const p = g!.getAttribute("position");
    let topMin = Infinity, topMax = -Infinity;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.99) { topMin = Math.min(topMin, p.getX(i)); topMax = Math.max(topMax, p.getX(i)); }
    expect(topMax - topMin).toBeCloseTo(0.4);
    expect((topMax + topMin) / 2).toBeCloseTo(0.3);
  });
});

describe("mesh node (13-authored-models 6.1)", () => {
  const q = (values: number[]) => {
    const view = new DataView(new ArrayBuffer(values.length * 2));
    values.forEach((v, i) => view.setInt16(i * 2, v, true));
    return Buffer.from(view.buffer).toString("base64");
  };
  const mesh = { positions: q([0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 32767, 0]), indices: q([0, 1, 2, 0, 1, 3, 0, 2, 3, 1, 2, 3]), groups: null, groupNames: [] };

  it("decodes quantised positions into triangles in unit space and scales them by the node size", () => {
    const [g] = buildNodeGeometries([node({ id: "m", primitive: "mesh", mesh, size: { x: 2, y: 3, z: 1 } } as never)]);
    expect(triangleCount(g!)).toBe(4);
    g!.computeBoundingBox();
    expect(g!.boundingBox!.max.x).toBeCloseTo(2, 4);
    expect(g!.boundingBox!.max.y).toBeCloseTo(3, 4);
  });

  it("skips an index outside the vertices instead of crashing", () => {
    const [g] = buildNodeGeometries([node({ id: "m", primitive: "mesh", mesh: { ...mesh, indices: q([0, 1, 99]) } } as never)]);
    expect(g ? triangleCount(g) : 0).toBe(0);
  });
});

describe("boolean with a mesh node (13-authored-models 6.5)", () => {
  const q = (values: number[]) => {
    const view = new DataView(new ArrayBuffer(values.length * 2));
    values.forEach((v, i) => view.setInt16(i * 2, v, true));
    return Buffer.from(view.buffer).toString("base64");
  };
  const M = 16000;
  // a closed square pyramid: 5 vertices, 6 triangles (a base of two and four sides)
  const closed = { positions: q([-M, 0, -M, M, 0, -M, M, 0, M, -M, 0, M, 0, 2 * M, 0]), indices: q([0, 2, 1, 0, 3, 2, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]), groups: null, groupNames: [] };
  const open = { ...closed, indices: q([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]) }; // no base: a hole
  const cut = node({ id: "cut", primitive: "box", parent: "m", operation: "subtract", size: { x: 0.3, y: 0.3, z: 0.3 }, position: { x: 0, y: 0.1, z: 0 } } as never);
  const base = (mesh: typeof closed) => node({ id: "m", primitive: "mesh", mesh, size: { x: 1, y: 1, z: 1 } } as never);

  it("recognises closed and open surfaces", () => {
    expect(isManifold(buildNodeGeometries([base(closed)])[0]!.getAttribute("position").array)).toBe(true);
    expect(isManifold(buildNodeGeometries([base(open)])[0]!.getAttribute("position").array)).toBe(false);
  });

  it("cuts a closed mesh, and falls back to a plain addition on an open one", () => {
    expect(booleanFallbackIds([base(closed), cut])).toEqual([]);
    expect(buildNodePieces([base(closed), cut])).toHaveLength(1);
    expect(booleanFallbackIds([base(open), cut])).toEqual(["cut"]);
    expect(buildNodePieces([base(open), cut])).toHaveLength(2); // the cutter is drawn as its own part
  });
});

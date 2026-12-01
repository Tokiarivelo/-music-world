import { describe, expect, it } from "vitest";
import { buildShapeGeometry, triangleCount } from "./builtin-shapes";
import { bakeToMesh } from "./mesh-bake";
import { MESH_QUANTUM, meshGeometry } from "./node-builder";
import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from "three";

const unitBox = () => {
  const g = new BoxGeometry(0.8, 0.8, 0.8).toNonIndexed();
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  return g;
};

describe("bakeToMesh (13-authored-models 6.2)", () => {
  it("round-trips a geometry within one quantum and keeps the triangle count", () => {
    const source = buildShapeGeometry("crystal", []);
    const baked = bakeToMesh(source);
    expect(baked.ok).toBe(true);
    if (!baked.ok) return;
    const back = meshGeometry(baked.mesh);
    expect(triangleCount(back)).toBe(baked.triangles);
    expect(baked.triangles).toBeLessThanOrEqual(triangleCount(source));
    const a = source.getAttribute("position").array;
    const b = back.getAttribute("position").array;
    // corners of the kept triangles come out in the same order while no triangle collapsed
    if (baked.triangles === triangleCount(source)) for (let i = 0; i < a.length; i += 1) expect(Math.abs(a[i]! - b[i]!)).toBeLessThanOrEqual(1 / MESH_QUANTUM);
  });

  it("welds shared corners: a box has 8 vertices", () => {
    const baked = bakeToMesh(unitBox());
    expect(baked.ok && baked.vertices).toBe(8);
    expect(baked.ok && baked.triangles).toBe(12);
  });

  it("keeps the part of each triangle as its face group", () => {
    const groups = Array.from({ length: 12 }, (_, i) => (i < 4 ? 0 : 1));
    const baked = bakeToMesh(unitBox(), groups, ["body", "roof"]);
    expect(baked.ok && baked.mesh.groupNames).toEqual(["body", "roof"]);
    expect(baked.ok && Array.from(Buffer.from(baked.mesh.groups!, "base64"))).toEqual(groups);
  });

  it("refuses geometry outside the unit space or over the limits, without throwing", () => {
    const far = new BufferGeometry();
    far.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 2, 0], 3));
    expect(bakeToMesh(far)).toEqual({ ok: false, reason: "out-of-range" });
    expect(bakeToMesh(new BufferGeometry().setAttribute("position", new Float32BufferAttribute([], 3)))).toEqual({ ok: false, reason: "empty" });
    const many = new BufferGeometry();
    const tri = Array.from({ length: 1001 }, (_, i) => [i / 2000, 0, 0, i / 2000 + 0.0004, 0, 0, i / 2000, 0.0004, 0.2]).flat();
    many.setAttribute("position", new Float32BufferAttribute(tri, 3));
    expect(bakeToMesh(many)).toEqual({ ok: false, reason: "too-many-triangles" });
    expect(bakeToMesh(unitBox(), undefined, Array.from({ length: 17 }, (_, i) => `g${i}`))).toEqual({ ok: false, reason: "too-many-groups" });
  });
});

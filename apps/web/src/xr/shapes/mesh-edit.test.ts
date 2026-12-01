import { describe, expect, it } from "vitest";
import { MESH_QUANTUM } from "./node-builder";
import type { MeshData } from "./mesh-bake";
import { falloffWeight, mirrorVertex, moveVertices, vertexPositions } from "./mesh-edit";

const enc = (values: number[]) => {
  const view = new DataView(new ArrayBuffer(values.length * 2));
  values.forEach((v, i) => view.setInt16(i * 2, Math.round(v * MESH_QUANTUM), true));
  return Buffer.from(view.buffer).toString("base64");
};
// a row of vertices along x: -0.4, -0.2, 0, 0.2, 0.4 at y = z = 0 (vertex 2 is on the plane x = 0)
const row = (): MeshData => ({
  positions: enc([-0.4, 0, 0, -0.2, 0, 0, 0, 0, 0, 0.2, 0, 0, 0.4, 0, 0]),
  indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 3, 4]).buffer).toString("base64"),
  groups: null,
  groupNames: [],
});
const xs = (m: MeshData) => Array.from(vertexPositions(m)).filter((_, i) => i % 3 === 0);
const q = 1 / MESH_QUANTUM;

describe("moveVertices (13-authored-models 7.1)", () => {
  it("moves only the selection with radius 0", () => {
    const moved = xs(moveVertices(row(), [3], { x: 0.1, y: 0, z: 0 }, { radius: 0, falloff: "linear", symmetry: false }));
    expect(moved[3]).toBeCloseTo(0.3, 4);
    expect(moved.filter((_, i) => i !== 3).map((v, i) => v - xs(row()).filter((_, k) => k !== 3)[i]!).every((d) => Math.abs(d) <= q)).toBe(true);
  });

  it("fades the move with the distance: full at the vertex, half at half the radius, none at the radius", () => {
    const soft = { radius: 0.4, falloff: "linear", symmetry: false } as const;
    const moved = xs(moveVertices(row(), [2], { x: 0, y: 0, z: 0 }, soft));
    expect(moved).toEqual(xs(row()));
    const up = vertexPositions(moveVertices(row(), [2], { x: 0, y: 0.2, z: 0 }, soft));
    expect(up[2 * 3 + 1]).toBeCloseTo(0.2, 4);
    expect(up[3 * 3 + 1]).toBeCloseTo(0.1, 3);
    expect(up[4 * 3 + 1]).toBeCloseTo(0, 4);
    expect(falloffWeight("smooth", 0.2, 0.4)).toBeCloseTo(0.5, 6);
    expect(falloffWeight("none", 0.3, 0.4)).toBe(1);
  });

  it("with symmetry the facing vertex moves mirrored", () => {
    const soft = { radius: 0, falloff: "linear", symmetry: true } as const;
    const pos = vertexPositions(row());
    expect(mirrorVertex(pos, 0)).toBe(4);
    expect(mirrorVertex(pos, 2)).toBe(2);
    const moved = vertexPositions(moveVertices(row(), [4], { x: 0.05, y: 0.1, z: 0 }, soft));
    expect(moved[4 * 3]).toBeCloseTo(0.45, 4);
    expect(moved[0]).toBeCloseTo(-0.45, 4);
    expect(moved[1]).toBeCloseTo(0.1, 4);
    expect(moved[4 * 3 + 1]).toBeCloseTo(0.1, 4);
  });

  it("stays in the unit space, ignores unknown indices and leaves triangles alone", () => {
    const moved = moveVertices(row(), [4, 99, -1], { x: 5, y: 0, z: 0 }, { radius: 0, falloff: "none", symmetry: false });
    expect(vertexPositions(moved)[4 * 3]).toBeCloseTo(1, 4);
    expect(moved.indices).toBe(row().indices);
    expect(moveVertices(row(), [99], { x: 1, y: 0, z: 0 }, { radius: 1, falloff: "linear", symmetry: true })).toEqual(row());
  });

  it("is pure: the input is not changed", () => {
    const input = row();
    const before = JSON.stringify(input);
    moveVertices(input, [1], { x: 0.1, y: 0.1, z: 0.1 }, { radius: 0.5, falloff: "smooth", symmetry: true });
    expect(JSON.stringify(input)).toBe(before);
  });
});

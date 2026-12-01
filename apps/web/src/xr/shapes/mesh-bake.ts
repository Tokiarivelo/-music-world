/**
 * Bake any non-indexed geometry (a builtin kind, a recipe) into the data of a `mesh` node (13-authored-models 6.2): positions
 * are quantised to int16 (`MESH_QUANTUM`), identical quantised vertices are welded, triangles that collapse are dropped, and
 * the part each triangle came from is kept as its face group. Pure; the inverse is `meshGeometry` (`node-builder.ts`).
 * Limits mirror `MAX_MESH_VERTICES` / `MAX_MESH_TRIANGLES` / `MAX_FACE_GROUPS` of the pydantic contract.
 */
import { BufferGeometry, Float32BufferAttribute } from "three";
import { MESH_QUANTUM } from "./node-builder";

export const MAX_MESH_VERTICES = 1200;
export const MAX_MESH_TRIANGLES = 1000;
export const MAX_FACE_GROUPS = 16;

export interface MeshData {
  positions: string;
  indices: string;
  groups: string | null;
  groupNames: string[];
  groupColors?: (string | null)[];
}

export type BakeResult = { ok: true; mesh: MeshData; triangles: number; vertices: number } | { ok: false; reason: "empty" | "out-of-range" | "too-many-triangles" | "too-many-vertices" | "too-many-groups" };

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]!);
  return btoa(text);
}

/**
 * `triangleGroups` gives, for each triangle of `geometry`, the index in `groupNames` of the part it belongs to (omit it for one
 * group). Fails (never throws) when the geometry does not fit the unit space or the limits.
 */
export function bakeToMesh(geometry: BufferGeometry, triangleGroups?: ArrayLike<number>, groupNames: readonly string[] = []): BakeResult {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = flat.getAttribute("position").array;
  const corners = Math.floor(pos.length / 3);
  if (corners < 3) return { ok: false, reason: "empty" };
  if (groupNames.length > MAX_FACE_GROUPS) return { ok: false, reason: "too-many-groups" };
  const vertexOf = new Map<string, number>();
  const verts: number[] = [];
  const tris: number[] = [];
  const kept: number[] = [];
  for (let t = 0; t * 3 + 2 < corners; t += 1) {
    const ids: number[] = [];
    for (let c = 0; c < 3; c += 1) {
      const q = [0, 1, 2].map((a) => Math.round(pos[(t * 3 + c) * 3 + a]! * MESH_QUANTUM));
      if (q.some((v) => v > MESH_QUANTUM || v < -MESH_QUANTUM)) return { ok: false, reason: "out-of-range" };
      const key = q.join(",");
      let id = vertexOf.get(key);
      if (id === undefined) {
        id = verts.length / 3;
        vertexOf.set(key, id);
        verts.push(...q);
      }
      ids.push(id);
    }
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue; // collapsed by the quantisation
    tris.push(...ids);
    kept.push(triangleGroups ? Math.min(Math.max(0, triangleGroups[t] ?? 0), Math.max(0, groupNames.length - 1)) : 0);
  }
  const vertices = verts.length / 3;
  const triangles = tris.length / 3;
  if (triangles === 0) return { ok: false, reason: "empty" };
  if (triangles > MAX_MESH_TRIANGLES) return { ok: false, reason: "too-many-triangles" };
  if (vertices > MAX_MESH_VERTICES) return { ok: false, reason: "too-many-vertices" };
  const p = new DataView(new ArrayBuffer(verts.length * 2));
  verts.forEach((v, i) => p.setInt16(i * 2, v, true));
  const x = new DataView(new ArrayBuffer(tris.length * 2));
  tris.forEach((v, i) => x.setUint16(i * 2, v, true));
  const names = groupNames.length > 0 ? [...groupNames] : [];
  return {
    ok: true,
    triangles,
    vertices,
    mesh: { positions: base64(new Uint8Array(p.buffer)), indices: base64(new Uint8Array(x.buffer)), groups: names.length > 0 ? base64(Uint8Array.from(kept)) : null, groupNames: names },
  };
}

/** Bakes several parts as one mesh with a face group per part (the group name is the part name), welded across parts. */
export function bakePiecesToMesh(pieces: readonly { name: string; geometry: BufferGeometry }[]): BakeResult {
  if (pieces.length > MAX_FACE_GROUPS) return { ok: false, reason: "too-many-groups" };
  const flats = pieces.map((p) => (p.geometry.index ? p.geometry.toNonIndexed() : p.geometry));
  const merged = new BufferGeometry();
  const all = flats.flatMap((g) => Array.from(g.getAttribute("position").array));
  merged.setAttribute("position", new Float32BufferAttribute(all, 3));
  const groups = flats.flatMap((g, k) => new Array<number>(Math.floor(g.getAttribute("position").count / 3)).fill(k));
  return bakeToMesh(merged, groups, pieces.map((p) => p.name));
}

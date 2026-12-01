/**
 * Soft vertex edit of a baked `mesh` node (13-authored-models 7.1). Pure: every function returns new `MeshData`, so an edit
 * is one history step. Positions stay quantised int16 (`MESH_QUANTUM`); a moved vertex is clamped to the unit space.
 */
import { MESH_QUANTUM } from "./node-builder";
import type { MeshData } from "./mesh-bake";

export type Falloff = "none" | "linear" | "smooth";
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
export interface SoftMove {
  /** Distance (unit space) over which the move fades to nothing; 0 moves only the selected vertices. */
  readonly radius: number;
  readonly falloff: Falloff;
  /** Mirror across the plane x = 0: the vertex facing a selected one moves the same way, mirrored. */
  readonly symmetry: boolean;
}

function bytesOf(text: string): Uint8Array {
  const raw = atob(text);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function base64Of(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 1) text += String.fromCharCode(bytes[i]!);
  return btoa(text);
}

/** Vertex positions in unit space, three numbers per vertex. */
export function vertexPositions(mesh: Pick<MeshData, "positions">): Float64Array {
  const bytes = bytesOf(mesh.positions);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float64Array(Math.floor(bytes.byteLength / 6) * 3);
  for (let i = 0; i < out.length; i += 1) out[i] = view.getInt16(i * 2, true) / MESH_QUANTUM;
  return out;
}

function encode(positions: Float64Array): string {
  const view = new DataView(new ArrayBuffer(positions.length * 2));
  for (let i = 0; i < positions.length; i += 1) view.setInt16(i * 2, Math.max(-MESH_QUANTUM, Math.min(MESH_QUANTUM, Math.round(positions[i]! * MESH_QUANTUM))), true);
  return base64Of(new Uint8Array(view.buffer));
}

/** Weight 1 at distance 0 down to 0 at `radius`. */
export function falloffWeight(kind: Falloff, distance: number, radius: number): number {
  if (distance <= 1e-12) return 1;
  if (radius <= 0 || distance >= radius) return 0;
  const t = 1 - distance / radius;
  if (kind === "none") return 1;
  return kind === "smooth" ? t * t * (3 - 2 * t) : t;
}

/** The vertex that faces `v` across x = 0 (within one quantum), or -1 when there is none. A vertex on the plane faces itself. */
export function mirrorVertex(positions: Float64Array, v: number): number {
  const eps = 1.5 / MESH_QUANTUM;
  const x = positions[v * 3]!;
  const y = positions[v * 3 + 1]!;
  const z = positions[v * 3 + 2]!;
  for (let u = 0; u * 3 < positions.length; u += 1) {
    if (Math.abs(positions[u * 3]! + x) <= eps && Math.abs(positions[u * 3 + 1]! - y) <= eps && Math.abs(positions[u * 3 + 2]! - z) <= eps) return u;
  }
  return -1;
}

/**
 * Moves the `selection` by `delta` and the vertices around it by a share of it that fades with the distance
 * (`falloff` over `radius`). With `symmetry`, the mirror of each selected vertex moves by the mirrored delta. A vertex takes the
 * move of its nearest handle. Unknown indices are ignored; triangles and groups are untouched.
 */
export function moveVertices(mesh: MeshData, selection: readonly number[], delta: Vec3, soft: SoftMove): MeshData {
  const pos = vertexPositions(mesh);
  const count = pos.length / 3;
  const handles = new Map<number, Vec3>();
  for (const v of selection) if (Number.isInteger(v) && v >= 0 && v < count) handles.set(v, delta);
  if (soft.symmetry) {
    for (const v of [...handles.keys()]) {
      const m = mirrorVertex(pos, v);
      if (m >= 0 && !handles.has(m)) handles.set(m, { x: -delta.x, y: delta.y, z: delta.z });
    }
  }
  if (handles.size === 0) return mesh;
  const out = Float64Array.from(pos);
  for (let u = 0; u < count; u += 1) {
    let best = 0;
    let move: Vec3 | null = null;
    for (const [h, d] of handles) {
      const dist = Math.hypot(pos[u * 3]! - pos[h * 3]!, pos[u * 3 + 1]! - pos[h * 3 + 1]!, pos[u * 3 + 2]! - pos[h * 3 + 2]!);
      const w = handles.has(u) && h === u ? 1 : falloffWeight(soft.falloff, dist, soft.radius);
      if (w > best) {
        best = w;
        move = d;
      }
    }
    if (!move || best === 0) continue;
    out[u * 3] = pos[u * 3]! + move.x * best;
    out[u * 3 + 1] = pos[u * 3 + 1]! + move.y * best;
    out[u * 3 + 2] = pos[u * 3 + 2]! + move.z * best;
  }
  return { ...mesh, positions: encode(out) };
}

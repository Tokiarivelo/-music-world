import { Matrix4, Vector3 } from 'three';
import { moveVertices, vertexPositions, type Falloff, type SoftMove, type Vec3 } from '@/xr/shapes/mesh-edit';
import { nodeWorldMatrices } from '@/xr/shapes/node-builder';
import type { PartNode } from './node-model';

/** Settings of the vertex tool: how far a move reaches and fades, and the x mirror. */
export interface VertexSettings extends SoftMove {
  readonly radius: number;
  readonly falloff: Falloff;
  readonly symmetry: boolean;
}
export const DEFAULT_VERTEX_SETTINGS: VertexSettings = { radius: 0.2, falloff: 'smooth', symmetry: false };
export const VERTEX_RADIUS_MAX = 1;

/** Object-space matrix of a mesh node's unit space: its place down the parent chain, then its size. */
export function meshMatrix(nodes: readonly PartNode[], id: string): Matrix4 | null {
  const node = nodes.find((n) => n.id === id);
  const world = nodeWorldMatrices(nodes).get(id);
  if (!node || !world) return null;
  return world.clone().multiply(new Matrix4().makeScale(node.size?.x ?? 0.5, node.size?.y ?? 0.5, node.size?.z ?? 0.5));
}

/** Vertices of a mesh node in object space (what the stage draws and picks). */
export function vertexWorldPoints(nodes: readonly PartNode[], id: string): Float64Array {
  const node = nodes.find((n) => n.id === id);
  const matrix = meshMatrix(nodes, id);
  if (!node?.mesh || !matrix) return new Float64Array(0);
  const local = vertexPositions(node.mesh);
  const out = new Float64Array(local.length);
  const p = new Vector3();
  for (let i = 0; i * 3 < local.length; i += 1) {
    p.set(local[i * 3]!, local[i * 3 + 1]!, local[i * 3 + 2]!).applyMatrix4(matrix);
    out.set([p.x, p.y, p.z], i * 3);
  }
  return out;
}

/**
 * The vertex nearest to a ray, among those within `tolerance` of it (nearest to the eye on a tie): `-1` when none.
 * `points` are object-space positions, three numbers each.
 */
export function pickVertexOnRay(points: ArrayLike<number>, origin: Vec3, direction: Vec3, tolerance: number): number {
  const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
  const d = { x: direction.x / len, y: direction.y / len, z: direction.z / len };
  let best = -1;
  let bestT = Infinity;
  for (let i = 0; i * 3 < points.length; i += 1) {
    const vx = points[i * 3]! - origin.x;
    const vy = points[i * 3 + 1]! - origin.y;
    const vz = points[i * 3 + 2]! - origin.z;
    const t = vx * d.x + vy * d.y + vz * d.z;
    if (t < 0) continue;
    const off = Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t);
    if (off <= tolerance && t < bestT) {
      best = i;
      bestT = t;
    }
  }
  return best;
}

/** A move in object space as the mesh node sees it (unit space): undoes the node's place, turn and size. */
export function toLocalDelta(nodes: readonly PartNode[], id: string, delta: Vec3): Vec3 {
  const matrix = meshMatrix(nodes, id);
  if (!matrix) return { x: 0, y: 0, z: 0 };
  const inverse = matrix.clone().invert();
  inverse.setPosition(0, 0, 0); // a direction: only the linear part
  const v = new Vector3(delta.x, delta.y, delta.z).applyMatrix4(inverse);
  return { x: v.x, y: v.y, z: v.z };
}

/** The mesh node with `selection` moved by the object-space `delta` (soft and mirrored as set); the other nodes are unchanged. */
export function moveNodeVertices(nodes: readonly PartNode[], id: string, selection: readonly number[], delta: Vec3, settings: VertexSettings): PartNode[] {
  return nodes.map((n) => {
    if (n.id !== id || !n.mesh) return n;
    const mesh = moveVertices(n.mesh as never, selection, toLocalDelta(nodes, id, delta), settings);
    return { ...n, mesh: mesh as unknown as typeof n.mesh };
  });
}

/** Centre of the selected vertices in object space (where the gizmo stands), or null when none is selected. */
export function selectionCentre(points: ArrayLike<number>, selection: readonly number[]): Vec3 | null {
  const picked = selection.filter((v) => v >= 0 && v * 3 + 2 < points.length);
  if (picked.length === 0) return null;
  const sum = picked.reduce((s, v) => ({ x: s.x + points[v * 3]!, y: s.y + points[v * 3 + 1]!, z: s.z + points[v * 3 + 2]! }), { x: 0, y: 0, z: 0 });
  return { x: sum.x / picked.length, y: sum.y / picked.length, z: sum.z / picked.length };
}

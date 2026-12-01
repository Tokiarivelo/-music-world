import { describe, expect, it } from 'vitest';
import { vertexPositions } from '@/xr/shapes/mesh-edit';
import { addNode, type PartNode } from './node-model';
import { DEFAULT_VERTEX_SETTINGS, moveNodeVertices, pickVertexOnRay, selectionCentre, toLocalDelta, vertexWorldPoints } from './vertex-edit';

const enc = (v: number[]) => {
  const view = new DataView(new ArrayBuffer(v.length * 2));
  v.forEach((x, i) => view.setInt16(i * 2, Math.round(x * 32767), true));
  return Buffer.from(view.buffer).toString('base64');
};
function node(size = { x: 2, y: 1, z: 1 }, position = { x: 0, y: 0, z: 0 }): PartNode[] {
  const [base] = addNode([], 'mesh', null);
  return [{ ...base!, id: 'm', name: 'Mesh', size, position, mesh: { positions: enc([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0]), indices: Buffer.from(new Uint16Array([0, 1, 2]).buffer).toString('base64'), groups: null, groupNames: [], groupColors: [] } as never }];
}
const hard = { ...DEFAULT_VERTEX_SETTINGS, radius: 0 };

describe('vertex edit helpers (13-authored-models 7.2)', () => {
  it('puts the vertices in object space through the node size and place', () => {
    const p = vertexWorldPoints(node({ x: 2, y: 1, z: 1 }, { x: 0, y: 0.5, z: 0 }), 'm');
    expect(Array.from(p).map((v) => Math.round(v * 100) / 100)).toEqual([-1, 0.5, 0, 1, 0.5, 0, 0, 1.5, 0]);
  });

  it('picks the vertex nearest to a ray within the tolerance, the nearest to the eye on a tie', () => {
    const points = [0, 0, 0, 0, 0, -1, 0.5, 0, 0];
    expect(pickVertexOnRay(points, { x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, 0.05)).toBe(0);
    expect(pickVertexOnRay(points, { x: 0.5, y: 0.2, z: 5 }, { x: 0, y: 0, z: -1 }, 0.1)).toBe(-1);
    expect(pickVertexOnRay(points, { x: 0.52, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, 0.05)).toBe(2);
    expect(pickVertexOnRay(points, { x: 0, y: 0, z: -5 }, { x: 0, y: 0, z: -1 }, 0.05)).toBe(-1); // behind the eye
  });

  it('turns an object-space move into the node unit space, through its size', () => {
    expect(toLocalDelta(node({ x: 2, y: 4, z: 1 }), 'm', { x: 1, y: 1, z: 1 })).toEqual({ x: 0.5, y: 0.25, z: 1 });
  });

  it('moves the picked vertex by the object-space delta and leaves the other nodes alone', () => {
    const nodes = node({ x: 2, y: 1, z: 1 });
    const moved = moveNodeVertices(nodes, 'm', [0], { x: 0.5, y: 0, z: 0 }, hard); // size x is 2: half a metre is a quarter of the unit space
    expect(vertexPositions(moved[0]!.mesh as never)[0]).toBeCloseTo(-0.25, 3);
    expect(vertexPositions(moved[0]!.mesh as never)[3]).toBeCloseTo(0.5, 3);
    expect(moveNodeVertices(nodes, 'nope', [0], { x: 1, y: 0, z: 0 }, hard)).toEqual(nodes);
  });

  it('centres the gizmo on the selection', () => {
    const points = [0, 0, 0, 2, 0, 0, 0, 4, 0];
    expect(selectionCentre(points, [0, 1])).toEqual({ x: 1, y: 0, z: 0 });
    expect(selectionCentre(points, [])).toBeNull();
    expect(selectionCentre(points, [9])).toBeNull();
  });
});

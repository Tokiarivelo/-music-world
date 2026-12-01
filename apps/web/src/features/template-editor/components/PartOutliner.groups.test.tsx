import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildNodePieces } from '@/xr/shapes/node-builder';
import { bakePiecesToMesh } from '@/xr/shapes/mesh-bake';
import { BoxGeometry } from 'three';
import { addNode, setMeshGroupColor, type PartNode } from '../lib/node-model';
import { PartOutliner } from './PartOutliner';

afterEach(cleanup);

const box = (x: number) => {
  const g = new BoxGeometry(0.3, 0.3, 0.3).toNonIndexed();
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g.translate(x, 0.15, 0);
  return g;
};

function meshNodes(): PartNode[] {
  const baked = bakePiecesToMesh([{ name: 'wall', geometry: box(-0.2) }, { name: 'roof', geometry: box(0.2) }]);
  if (!baked.ok) throw new Error(baked.reason);
  const [base] = addNode([], 'mesh', null);
  return [{ ...base!, id: 'm', name: 'Mesh', size: { x: 1, y: 1, z: 1 }, mesh: { ...baked.mesh, groupColors: [] } as never }];
}

describe('face-group colours (13-authored-models 6.4)', () => {
  it('bakes one face group per part', () => {
    const [node] = meshNodes();
    expect(node!.mesh!.groupNames).toEqual(['wall', 'roof']);
  });

  it('setMeshGroupColor writes one group and drops the list when none is left', () => {
    const [a] = setMeshGroupColor(meshNodes(), 'm', 1, 'accent');
    expect(a!.mesh!.groupColors).toEqual([null, 'accent']);
    const [b] = setMeshGroupColor([a!], 'm', 1, null);
    expect(b!.mesh!.groupColors).toEqual([]);
    expect(setMeshGroupColor(meshNodes(), 'm', 9, 'accent')[0]).toEqual(meshNodes()[0]);
  });

  it('a coloured group tints only its triangles when the part is built', () => {
    const nodes = setMeshGroupColor(meshNodes(), 'm', 1, 'accent');
    const [piece] = buildNodePieces(nodes, { accent: '#ff0000' });
    const colors = piece!.geometry.getAttribute('color').array;
    const reds = Array.from({ length: colors.length / 3 }, (_, v) => colors[v * 3]! > 0.9 && colors[v * 3 + 1]! < 0.1).filter(Boolean).length;
    expect(reds).toBe(piece!.geometry.getAttribute('position').count / 2); // the roof is half of the triangles
  });

  it('the outliner lists the groups under the mesh and sets their colour role', () => {
    const onChange = vi.fn();
    render(<PartOutliner nodes={meshNodes()} selection={[]} onSelect={() => undefined} onChange={onChange} />);
    expect(screen.getByText('wall')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Colour of the group roof'), { target: { value: 'primary' } });
    expect((onChange.mock.calls[0]![0] as PartNode[])[0]!.mesh!.groupColors).toEqual([null, 'primary']);
  });
});

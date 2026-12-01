import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STOCK_RECIPES } from '@/xr/shapes/stock-recipes';
import * as m from './node-model';
import type { PartNode } from './node-model';
import type { Template } from '@/templates/generated';

const house = STOCK_RECIPES.find((r) => r.name === 'house')!.nodes as PartNode[];

function valid(nodes: readonly PartNode[]): boolean {
  const seen = new Set<string>();
  for (const n of nodes) {
    if (seen.has(n.id) || (n.parent && !seen.has(n.parent))) return false;
    seen.add(n.id);
  }
  return nodes.length <= m.MAX_NODES && nodes.every((n) => m.nodeDepth(nodes, n.id) <= m.MAX_NODE_DEPTH);
}

describe('node-model', () => {
  it('renames, trims and refuses an empty name', () => {
    expect(m.renameNode(house, 'walls', '  Main  ').find((n) => n.id === 'walls')!.name).toBe('Main');
    expect(m.renameNode(house, 'walls', '   ')).toEqual(house);
  });

  it('hides one part without touching the others', () => {
    const out = m.toggleHidden(house, 'roof');
    expect(out.find((n) => n.id === 'roof')!.hidden).toBe(true);
    expect(out.filter((n) => n.hidden)).toHaveLength(1);
    expect(m.toggleHidden(out, 'roof')).toEqual(house);
  });

  it('deletes a part with its children', () => {
    const out = m.deleteNode(house, 'walls');
    expect(out).toHaveLength(0);
    const roof = m.deleteNode(house, 'roof');
    expect(roof.some((n) => n.id === 'roof')).toBe(false);
    expect(valid(roof)).toBe(true);
  });

  it('duplicates a subtree with fresh ids and remapped parents', () => {
    const out = m.duplicateNode(house, 'walls');
    expect(out).toHaveLength(house.length * 2);
    expect(valid(out)).toBe(true);
    const copyRoot = out.find((n) => n.name === 'Walls copy')!;
    expect(copyRoot.id).not.toBe('walls');
    expect(out.filter((n) => n.parent === copyRoot.id).length).toBe(house.filter((n) => n.parent === 'walls').length);
  });

  it('refuses to go over the node or depth limits', () => {
    let nodes: PartNode[] = [];
    for (let i = 0; i < m.MAX_NODES + 5; i += 1) nodes = m.addNode(nodes, 'box', null);
    expect(nodes).toHaveLength(m.MAX_NODES);
    expect(m.duplicateNode(nodes, nodes[0]!.id)).toHaveLength(m.MAX_NODES);
    let chain = m.addNode([], 'box', null);
    for (let i = 0; i < 6; i += 1) chain = m.addNode(chain, 'box', chain[chain.length - 1]!.id);
    expect(chain).toHaveLength(m.MAX_NODE_DEPTH);
    expect(valid(chain)).toBe(true);
  });

  it('adds a child right after its parent subtree', () => {
    const out = m.addNode(house, 'sphere', 'walls');
    expect(out[out.length - 1]!.parent).toBe('walls');
    expect(valid(out)).toBe(true);
  });

  it('swaps the primitive', () => {
    expect(m.setNodePrimitive(house, 'roof', 'cone').find((n) => n.id === 'roof')!.primitive).toBe('cone');
  });

  it('clamps numbers into the schema bounds', () => {
    fc.assert(
      fc.property(fc.constantFrom(...(Object.keys(m.NODE_BOUNDS) as m.NodeField[])), fc.double({ noNaN: false }), (field, value) => {
        const out = m.setNodeNumber(house, 'walls', field, value).find((n) => n.id === 'walls')!;
        const v = m.readNodeField(out, field);
        expect(v).toBeGreaterThanOrEqual(m.NODE_BOUNDS[field].min);
        expect(v).toBeLessThanOrEqual(m.NODE_BOUNDS[field].max);
      }),
    );
  });

  it('never mutates its input', () => {
    const before = JSON.stringify(house);
    m.duplicateNode(house, 'walls'); m.deleteNode(house, 'roof'); m.setNodeNumber(house, 'walls', 'sx', 1); m.addNode(house, 'box', null);
    expect(JSON.stringify(house)).toBe(before);
  });

  it('mirrors a subtree across an axis with fresh ids', () => {
    const base = m.addNode(house, 'box', null);
    const moved = m.setNodeNumber(m.setNodeNumber(base, 'box_1', 'px', 0.4), 'box_1', 'ry', 30);
    const out = m.mirrorNode(moved, 'box_1', 'x');
    const copy = out.find((n) => n.name === 'Box mirror')!;
    expect(copy.position?.x).toBeCloseTo(-0.4);
    expect(copy.rotation?.y).toBe(-30);
    expect(out).toHaveLength(moved.length + 1);
    expect(valid(out)).toBe(true);
  });

  it('arrays a part and keeps the tree valid', () => {
    const out = m.arrayNode(house, 'roof', 'x', 3, 0.2);
    expect(out).toHaveLength(house.length + 2 * m.subtreeIds(house, 'roof').size);
    expect(out.find((n) => n.name === 'Roof 3')!.position?.x).toBeCloseTo((house.find((n) => n.id === 'roof')!.position?.x ?? 0) + 0.4);
    expect(valid(out)).toBe(true);
  });

  it('refuses a mirror or array that would exceed the node limit', () => {
    let full = [...house];
    while (full.length < m.MAX_NODES) full = m.addNode(full, 'box', null);
    expect(m.mirrorNode(full, 'box_1', 'x')).toEqual(full);
    expect(m.arrayNode(full, 'box_1', 'x', 4, 0.1)).toEqual(full);
  });

  it('nudges within the bounds', () => {
    const out = m.nudgeNode(house, 'roof', 'y', 100);
    expect(out.find((n) => n.id === 'roof')!.position?.y).toBe(2);
  });

  it('sets the look of one part: hex clears the role, roles clear the hex, numbers clamp', () => {
    const a = m.setNodeMaterial(house, 'roof', { color: '#FF8800' });
    expect(a.find((n) => n.id === 'roof')!.material.color).toBe('#ff8800');
    const b = m.setNodeMaterial(a, 'roof', { colorRole: 'accent', emissive: 3, roughness: -1 });
    const roof = b.find((n) => n.id === 'roof')!.material;
    expect(roof).toMatchObject({ color: null, colorRole: 'accent', emissive: 1, roughness: 0 });
    expect(m.setNodeMaterial(b, 'roof', { color: 'nope' }).find((n) => n.id === 'roof')!.material.color).toBeNull();
    expect(b.find((n) => n.id === 'walls')!.material).toEqual(house.find((n) => n.id === 'walls')!.material);
  });

  it('sets a texture and ignores an unknown one', () => {
    const a = m.setNodeMaterial(house, 'roof', { texture: 'brick' });
    expect(a.find((n) => n.id === 'roof')!.material.texture).toBe('brick');
    const b = m.setNodeMaterial(a, 'roof', { texture: 'lava' as never });
    expect(b.find((n) => n.id === 'roof')!.material.texture).toBe('brick');
  });

  it('clamps the bevel and gives an extrusion a default outline', () => {
    expect(m.setNodeBevel(house, 'walls', 9).find((n) => n.id === 'walls')!.bevel).toBe(0.45);
    expect(m.setNodeBevel(house, 'walls', -1).find((n) => n.id === 'walls')!.bevel).toBe(0);
    const swapped = m.setNodePrimitive(house, 'walls', 'extrude').find((n) => n.id === 'walls')!;
    expect(swapped.profile).toHaveLength(4);
    expect(m.isConvexProfile(swapped.profile)).toBe(true);
    expect(m.addNode(house, 'extrude', null).at(-1)!.profile).toHaveLength(4);
  });

  it('edits an outline within its limits and tells convex from not convex', () => {
    let nodes = m.addNode(house, 'extrude', null);
    const id = nodes.at(-1)!.id;
    nodes = m.setProfile(nodes, id, m.regularProfile(6));
    expect(nodes.find((n) => n.id === id)!.profile).toHaveLength(6);
    for (let i = 0; i < 10; i += 1) nodes = m.addProfilePoint(nodes, id, 0);
    expect(nodes.find((n) => n.id === id)!.profile).toHaveLength(m.MAX_PROFILE_POINTS);
    for (let i = 0; i < 20; i += 1) nodes = m.removeProfilePoint(nodes, id, 0);
    expect(nodes.find((n) => n.id === id)!.profile).toHaveLength(m.MIN_PROFILE_POINTS);
    nodes = m.setProfilePoint(nodes, id, 0, 'x', 5);
    expect(nodes.find((n) => n.id === id)!.profile[0]!.x).toBe(0.5);
    const dent = [{ x: -0.5, z: -0.5 }, { x: 0, z: 0 }, { x: 0.5, z: -0.5 }, { x: 0, z: 0.5 }];
    expect(m.isConvexProfile(dent)).toBe(false);
  });

  it('combines a part with its parent only when the tree allows it', () => {
    expect(m.canCombine(house, 'walls')).toBe(false); // a root
    expect(m.canCombine(house, 'roof')).toBe(true);
    const cut = m.setNodeOperation(house, 'roof', 'subtract');
    expect(cut.find((n) => n.id === 'roof')!.operation).toBe('subtract');
    expect(m.setNodeOperation(house, 'walls', 'union')).toEqual(house);
    const withKnob = m.addNode(cut, 'box', 'roof');
    const knob = withKnob.find((n) => !cut.some((o) => o.id === n.id))!;
    expect(knob.parent).toBe('roof');
    expect(m.canCombine(withKnob, knob.id)).toBe(false); // its parent is combined
    expect(valid(cut)).toBe(true);
  });
});

describe('variants', () => {
  it('adds up to nine, patches with clamps and removes', async () => {
    const { addVariant, patchVariant, removeVariant, MAX_VARIANTS } = await import('./node-model');
    const base = { recipes: [{ name: 'a', parts: [], nodes: [], variants: [] }] } as unknown as Template;
    const list = (t: Template) => t.recipes[0]!.variants;
    let t = base;
    for (let i = 0; i < 12; i++) t = addVariant(t, 0);
    expect(list(t)).toHaveLength(MAX_VARIANTS);
    t = patchVariant(t, 0, 0, { height: 9, jitter: -1, name: '' });
    expect(list(t)[0]).toMatchObject({ height: 1.5, jitter: 0, name: 'Variant 1' });
    t = removeVariant(t, 0, 0);
    expect(list(t)).toHaveLength(MAX_VARIANTS - 1);
  });

  it('spreads a part around the vertical axis (radial array)', () => {
    const root = house.find((n) => !n.parent)!;
    const out = m.radialArrayNode(house, root.id, 4);
    expect(out.length).toBeGreaterThan(house.length);
    expect(valid(out)).toBe(true);
    const copies = out.filter((n) => /^.* [234]$/.test(n.name) && !house.some((h) => h.id === n.id));
    expect(copies).toHaveLength(3);
    const r = Math.hypot(root.position?.x ?? 0, root.position?.z ?? 0);
    for (const c of copies) expect(Math.hypot(c.position?.x ?? 0, c.position?.z ?? 0)).toBeCloseTo(r, 2);
  });

  it('leaves the tree alone when a radial array would overflow it', () => {
    const full = Array.from({ length: m.MAX_NODES }, (_, i) => ({ ...house[0]!, id: `p_${i}`, parent: null })) as PartNode[];
    expect(m.radialArrayNode(full, 'p_0', 3)).toEqual(full);
  });

  it('resets position, rotation or size of one part', () => {
    const moved = m.setNodeNumber(m.setNodeNumber(house, 'walls', 'px', 0.4), 'walls', 'ry', 30);
    expect(m.resetNodeTransform(moved, 'walls', 'position').find((n) => n.id === 'walls')!.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(m.resetNodeTransform(moved, 'walls', 'rotation').find((n) => n.id === 'walls')!.rotation).toEqual({ x: 0, y: 0, z: 0 });
    expect(m.resetNodeTransform(moved, 'walls', 'size').find((n) => n.id === 'walls')!.size).toEqual({ x: 0.3, y: 0.3, z: 0.3 });
    expect(m.resetNodeTransform(moved, 'walls', 'position').find((n) => n.id === 'roof')).toEqual(moved.find((n) => n.id === 'roof'));
  });

  it('drops the parts that hang from another selected part (effective roots)', () => {
    const child = house.find((n) => n.parent)!;
    expect(m.effectiveRoots(house, [child.parent!, child.id])).toEqual([child.parent]);
    expect(m.effectiveRoots(house, [child.id])).toEqual([child.id]);
  });

  it('knows which re-parenting is allowed', () => {
    const child = house.find((n) => n.parent)!;
    const root = house.find((n) => !n.parent)!;
    expect(m.canReparent(house, child.id, null)).toBe(true);
    expect(m.canReparent(house, child.id, child.parent!)).toBe(false); // already there
    expect(m.canReparent(house, root.id, child.id)).toBe(false); // would make a cycle
    expect(m.canReparent(house, root.id, root.id)).toBe(false);
  });

  it('scales a part and its children as a group', () => {
    const parentId = house.find((n) => n.parent)!.parent!;
    const out = m.scaleGroupBy(house, parentId, [1.2, 1.2, 1.2]);
    const kid = house.find((n) => n.parent === parentId)!;
    const grown = out.find((n) => n.id === kid.id)!;
    expect(grown.size!.x).toBeGreaterThan(kid.size!.x);
    expect(out.filter((n, i) => n === house[i]).length).toBeLessThan(house.length);
  });
});

describe('lathe rings and loft top', () => {
  const lathe = m.addNode([], 'lathe', null);
  const id = lathe[0]!.id;

  it('starts a lathe with a valid vase profile', () => {
    expect(m.isValidRings(lathe[0]!.rings)).toBe(true);
    expect(m.addNode([], 'box', null)[0]!.rings).toEqual([]);
  });

  it('keeps the rings going up and bounded', () => {
    const moved = m.setRing(lathe, id, 1, 'y', 5);
    expect(moved[0]!.rings[1]!.y).toBeLessThan(moved[0]!.rings[2]!.y);
    expect(m.setRing(lathe, id, 0, 'r', 9)[0]!.rings[0]!.r).toBe(0.5);
    expect(m.setRing(lathe, id, 9, 'r', 0.1)).toEqual(lathe);
  });

  it('adds and removes rings within 2 to 8', () => {
    let nodes = lathe;
    for (let i = 0; i < 10; i++) nodes = m.addRing(nodes, id, 0);
    expect(nodes[0]!.rings.length).toBeLessThanOrEqual(m.MAX_RINGS);
    expect(m.isValidRings(nodes[0]!.rings)).toBe(true);
    for (let i = 0; i < 10; i++) nodes = m.removeRing(nodes, id, 0);
    expect(nodes[0]!.rings).toHaveLength(m.MIN_RINGS);
  });

  it('clamps the loft top', () => {
    const loft = m.addNode([], 'loft', null);
    const out = m.setLoft(m.setLoft(loft, loft[0]!.id, 'x', 0), loft[0]!.id, 'dz', 3);
    expect(out[0]!.loft.x).toBe(0.05);
    expect(out[0]!.loft.dz).toBe(0.5);
  });
});

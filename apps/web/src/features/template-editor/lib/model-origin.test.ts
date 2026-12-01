import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryObject } from './inventory-model';
import { fetchModelAssets, modelOriginOf, usesImportedModel } from './model-origin';

const ID = `a_${'cd'.repeat(16)}`;
const base = { kind: 'recipe:x', name: 'x', recipeIndex: 0, authored: false, modelFile: null } as unknown as InventoryObject;
const obj = (change: Partial<InventoryObject>): InventoryObject => ({ ...base, ...change }) as InventoryObject;

afterEach(() => vi.unstubAllGlobals());

describe('model origin of an inventory object (13-authored-models 4.4)', () => {
  const assets = new Map([[ID, { id: ID, license: 'CC-BY-4.0', author: 'Ada' }]]);
  it('names the licence and author of an imported model', () => {
    expect(modelOriginOf(obj({ modelFile: ID }), assets)).toEqual({ kind: 'imported', license: 'CC-BY-4.0', author: 'Ada' });
  });
  it('still says imported while the licence is unknown (signed out, not loaded yet)', () => {
    expect(modelOriginOf(obj({ modelFile: ID }), new Map())).toEqual({ kind: 'imported', license: null, author: null });
  });
  it('calls a catalogue model authored, and a plain recipe nothing', () => {
    expect(modelOriginOf(obj({ modelFile: 'elephant' }), assets)).toEqual({ kind: 'authored' });
    expect(modelOriginOf(obj({ authored: true }), assets)).toEqual({ kind: 'authored' });
    expect(modelOriginOf(obj({}), assets)).toBeNull();
  });
  it('only asks for the account models when one is used', () => {
    expect(usesImportedModel([obj({ modelFile: 'elephant' }), obj({})])).toBe(false);
    expect(usesImportedModel([obj({ modelFile: ID })])).toBe(true);
  });
  it('reads the list and survives errors and junk', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: ID, license: 'MIT', author: null }, 5, { id: 3 }]), { status: 200 })));
    expect([...(await fetchModelAssets()).values()]).toEqual([{ id: ID, license: 'MIT', author: null }]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    expect((await fetchModelAssets()).size).toBe(0);
  });
});

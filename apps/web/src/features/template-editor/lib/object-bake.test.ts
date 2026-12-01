import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { TemplateSchema } from '@/templates/generated';
import { buildShapeGeometry, triangleCount } from '@/xr/shapes/builtin-shapes';
import { validateTemplate } from './editor-validate';
import { templateObjects, type InventoryObject } from './inventory-model';
import { copyBuiltinAsMesh, resetBuiltinKind } from './object-source';

const objects = templateObjects(NEON_NOCTURNE);
const base = objects[0]!;
/** A builtin object of `kind` as the inventory lists it (the default template does not use every kind). */
const of = (kind: string): InventoryObject => objects.find((o) => o.kind === kind) ?? { ...base, kind: kind as InventoryObject['kind'], name: kind, recipeIndex: null };

describe('convert to mesh and reset (13-authored-models 6.3)', () => {
  it('bakes a generator kind into a kind_<kind> mesh recipe the world then draws', () => {
    const result = copyBuiltinAsMesh(NEON_NOCTURNE, of('cloud'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const recipe = result.template.recipes.find((r) => r.name === 'kind_cloud')!;
    expect(recipe.nodes).toHaveLength(1);
    expect(recipe.nodes[0]!.primitive).toBe('mesh');
    expect(validateTemplate(result.template)).toEqual([]);
    expect(TemplateSchema.parse(JSON.parse(JSON.stringify(result.template))).recipes.some((r) => r.name === 'kind_cloud')).toBe(true);
    const drawn = buildShapeGeometry('cloud', result.template.recipes as never);
    expect(triangleCount(drawn)).toBe(result.triangles);
    expect(triangleCount(drawn)).toBeLessThanOrEqual(triangleCount(buildShapeGeometry('cloud', [])));
  });

  it('reset removes the recipe and gives the generator back', () => {
    const result = copyBuiltinAsMesh(NEON_NOCTURNE, of('crystal'));
    if (!result.ok) throw new Error(result.reason);
    const reset = resetBuiltinKind(result.template, 'crystal');
    expect(reset.recipes).toHaveLength(NEON_NOCTURNE.recipes.length);
    expect(triangleCount(buildShapeGeometry('crystal', reset.recipes as never))).toBe(triangleCount(buildShapeGeometry('crystal', [])));
    expect(resetBuiltinKind(NEON_NOCTURNE, 'crystal')).toBe(NEON_NOCTURNE);
  });

  it('refuses what is not a generator, and a second conversion changes nothing', () => {
    expect(copyBuiltinAsMesh(NEON_NOCTURNE, of('building'))).toEqual({ ok: false, reason: 'not-a-generator' });
    const first = copyBuiltinAsMesh(NEON_NOCTURNE, of('tree'));
    if (!first.ok) throw new Error(first.reason);
    expect(copyBuiltinAsMesh(first.template, of('tree'))).toMatchObject({ ok: true, template: first.template });
  });
});

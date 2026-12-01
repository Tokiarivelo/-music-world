// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { TemplateSchema } from '@/templates/generated';
import { bakeModel, modelSpecOf } from '@/xr/shapes/model-bake';
import { modelUrl, parseModelParts } from '@/xr/shapes/model-parts';
import { templateObjects } from './inventory-model';
import { validateTemplate } from './editor-validate';
import { modelOriginOf } from './model-origin';
import { addImportedRecipe } from './model-import';
import { checkConventions } from './model-conventions';
import { patchOverrides, setMorph, updateModel } from './model-edit';

const ID = `a_${'12'.repeat(16)}`;

describe('import, edit, save and play (13-authored-models 4.5)', () => {
  it('takes an imported model through the recipe, the part and shape-key edits, a save round trip and the world bake', async () => {
    // The file the server would store (here a catalogue GLB with named parts and shape keys stands in for it).
    const bytes = readFileSync(join(process.cwd(), 'public/models/elephant.glb'));
    const parts = (await parseModelParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)))!;
    expect(parts.morphNames.length).toBeGreaterThan(0);

    // 1. import: the dialog adds a recipe whose model is the asset
    const added = addImportedRecipe(NEON_NOCTURNE, { id: ID, name: 'My Elephant', license: 'CC-BY-4.0', author: 'Ada', sizeBytes: 1, triangles: 1, url: `/api/models/${ID}.glb` })!;
    const index = added.template.recipes.length - 1;
    expect(added.kind).toBe('recipe:my_elephant');
    expect(added.template.recipes[index]!.model!.file).toBe(ID);
    expect(modelUrl(ID)).toBe(`/api/models/${ID}.glb`);

    // 2. the inventory shows it as imported with its licence
    const object = templateObjects(added.template).find((o) => o.kind === added.kind)!;
    expect(modelOriginOf(object, new Map([[ID, { id: ID, license: 'CC-BY-4.0', author: 'Ada' }]]))).toEqual({ kind: 'imported', license: 'CC-BY-4.0', author: 'Ada' });

    // 3. edit: hide a part, move a shape key, tint
    const block0 = added.template.recipes[index]!.model!;
    const hidden = parts.parts[0]!.name;
    const morph = parts.morphNames[0]!;
    const block = { ...setMorph(patchOverrides(block0, [hidden], { hidden: true }), morph, 0.8), tint: '#88ccff' };
    expect(checkConventions(parts, block).length).toBeGreaterThan(0);
    const edited = updateModel(added.template, index, block);

    // 4. save: valid for the editor and for the generated contract, and the edits survive a JSON round trip
    expect(validateTemplate(edited)).toEqual([]);
    const saved = TemplateSchema.parse(JSON.parse(JSON.stringify(edited)));
    const savedBlock = saved.recipes[index]!.model!;
    expect(savedBlock.file).toBe(ID);
    expect(savedBlock.overrides[hidden]).toMatchObject({ hidden: true });
    expect(savedBlock.morphs[morph]).toBe(0.8);

    // 5. play: the world bakes the model from the saved block (what `structure-view` does once the file has loaded)
    expect(modelSpecOf(undefined, savedBlock)!.file).toBe(ID);
    const plain = bakeModel(parts, { ...block0 })!;
    const played = bakeModel(parts, savedBlock)!;
    expect(played.getAttribute('position').count).toBeLessThan(plain.getAttribute('position').count);
    expect(played.getAttribute('color')).toBeDefined();
  });
});

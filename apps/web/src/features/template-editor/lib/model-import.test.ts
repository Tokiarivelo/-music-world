import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { isAssetModel, modelUrl } from '@/xr/shapes/model-parts';
import { addImportedRecipe, importModel, importProblems, parseImported, type ImportForm } from './model-import';
import { newRecipe } from './recipe-model';
import type { Template } from '@/templates/generated';

const ID = `a_${'0123456789abcdef'.repeat(2)}`;
const OK: ImportForm = { name: 'Crate', license: 'CC0-1.0', author: '', file: { name: 'crate.glb', size: 1000 } };
const ANSWER = {
  model: { id: ID, name: 'Crate', license: 'CC0-1.0', author: null, sizeBytes: 900, triangles: 12, url: `/api/models/${ID}.glb` },
  report: { trianglesBefore: 12, trianglesAfter: 12, verticesBefore: 24, verticesAfter: 8, bytesAfter: 900, simplified: false },
};

afterEach(() => vi.unstubAllGlobals());

describe('import form checks (13-authored-models 3.5)', () => {
  it('accepts a small glb with a name and a licence that needs no author', () => {
    expect(importProblems(OK)).toEqual([]);
  });
  it('names every problem', () => {
    expect(importProblems({ ...OK, file: null })).toEqual(['file']);
    expect(importProblems({ ...OK, file: { name: 'a.stl', size: 10 } })).toEqual(['extension'])
    expect(importProblems({ ...OK, file: { name: 'a.FBX', size: 10 } })).toEqual([]);
    expect(importProblems({ ...OK, file: { name: 'a.GLB', size: 3 * 1024 * 1024 } })).toEqual(['size']);
    expect(importProblems({ ...OK, name: '  ' })).toEqual(['name']);
    expect(importProblems({ ...OK, name: 'x'.repeat(41) })).toEqual(['name']);
    expect(importProblems({ ...OK, license: 'CC-BY-4.0' })).toEqual(['author']);
    expect(importProblems({ ...OK, license: 'CC-BY-4.0', author: 'Ada' })).toEqual([]);
    expect(importProblems({ ...OK, author: 'x'.repeat(81) })).toEqual(['author']);
  });
});

describe('API answer and upload', () => {
  it('reads a well-formed answer and refuses the rest', () => {
    expect(parseImported(ANSWER)?.model.id).toBe(ID);
    expect(parseImported({ ...ANSWER, model: { ...ANSWER.model, id: 'a_x' } })).toBeNull();
    expect(parseImported(null)).toBeNull();
    expect(parseImported({ model: ANSWER.model })).toBeNull();
  });

  it('posts a multipart form and returns the report', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(ANSWER), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const done = await importModel(new Blob(['glTF']), { name: ' Crate ', license: 'CC-BY-4.0', author: ' Ada ' });
    expect(done.report.trianglesAfter).toBe(12);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/models');
    const form = init.body as FormData;
    expect([form.get('name'), form.get('license'), form.get('author')]).toEqual(['Crate', 'CC-BY-4.0', 'Ada']);
  });

  it('turns a refusal into an ApiError with the server code', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'MODEL_QUOTA_EXCEEDED', message: 'x', details: [] } }), { status: 409 })));
    await expect(importModel(new Blob(['x']), { name: 'a', license: 'CC0-1.0', author: '' })).rejects.toMatchObject({ code: 'MODEL_QUOTA_EXCEEDED', status: 409 });
    expect(new ApiError('X', 1)).toBeInstanceOf(Error);
  });
});

describe('recipe of an imported model', () => {
  const template = { recipes: [newRecipe([])] } as unknown as Template;
  it('adds a partless recipe whose model.file is the asset id, with a free name', () => {
    const added = addImportedRecipe(template, { ...ANSWER.model, name: 'Shape' });
    const recipe = added!.template.recipes[1]!;
    expect(recipe.name).toBe('shape_2');
    expect(recipe.model?.file).toBe(ID);
    expect(recipe.parts).toEqual([]);
    expect(added!.kind).toBe('recipe:shape_2');
  });
  it('is not added past the recipe limit', () => {
    const full = { recipes: Array.from({ length: 16 }, (_, i) => ({ ...newRecipe([]), name: `r${i}` })) } as unknown as Template;
    expect(addImportedRecipe(full, ANSWER.model)).toBeNull();
  });
  it('loads an asset id from the API and the others from /models', () => {
    expect(isAssetModel(ID)).toBe(true);
    expect(isAssetModel('elephant')).toBe(false);
    expect(modelUrl(ID)).toBe(`/api/models/${ID}.glb`);
    expect(modelUrl('elephant')).toBe('/models/elephant.glb');
  });
});

describe('Blender sources (.blend, .py)', () => {
  it('accepts a .blend like any model, within the model size limit', () => {
    expect(importProblems({ ...OK, file: { name: 'Crate.BLEND', size: 1000 } })).toEqual([]);
    expect(importProblems({ ...OK, file: { name: 'crate.blend', size: 3 * 1024 * 1024 } })).toEqual(['size']);
  });
  it('accepts a script up to 256 KB and names its own size problem', () => {
    expect(importProblems({ ...OK, file: { name: 'make.py', size: 256 * 1024 } })).toEqual([]);
    expect(importProblems({ ...OK, file: { name: 'make.py', size: 256 * 1024 + 1 } })).toEqual(['scriptSize']);
  });
  it('still refuses other formats', () => {
    expect(importProblems({ ...OK, file: { name: 'crate.stl', size: 10 } })).toEqual(['extension']);
  });
});

import { apiFetch } from '@/lib/api-client';
import type { Template } from '@/templates/generated';
import { MAX_RECIPES } from '../consts/recipe.consts';
import { addRecipe, freshRecipeName, sanitizeRecipeName } from './recipe-model';

/** Import of a GLB (spec 13, 3.5; docs/decisions/003-model-import.md). Limits mirror `apps/api/music_world/models/domain/limits.py`. */

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
/** A Blender Python script (`.py`) is code the server runs in Blender's sandbox: it stays small (server limit 256 KB). */
export const MAX_IMPORT_SCRIPT_BYTES = 256 * 1024;
export const IMPORT_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'own'] as const;
export type ImportLicense = (typeof IMPORT_LICENSES)[number];
const NO_AUTHOR_NEEDED: readonly ImportLicense[] = ['CC0-1.0', 'own'];
export const MAX_IMPORT_NAME = 40;
export const MAX_IMPORT_AUTHOR = 80;

export interface ImportForm {
  readonly name: string;
  readonly license: ImportLicense;
  readonly author: string;
  readonly file: { readonly name: string; readonly size: number } | null;
}

export const IMPORT_EXTENSIONS = ['.glb', '.fbx', '.obj', '.usd', '.usda', '.usdc', '.blend', '.py'] as const;
export type ImportProblem = 'file' | 'extension' | 'size' | 'scriptSize' | 'name' | 'author';

/** True for a Blender Python script, the one format the server may refuse for being disabled. */
export const isScriptFile = (name: string): boolean => name.toLowerCase().endsWith('.py');

/** What is wrong with the form before anything is sent (the server checks again). Empty when it can be sent. */
export function importProblems(form: ImportForm): ImportProblem[] {
  const problems: ImportProblem[] = [];
  if (!form.file) problems.push('file');
  else if (!IMPORT_EXTENSIONS.some((e) => form.file!.name.toLowerCase().endsWith(e))) problems.push('extension');
  else if (isScriptFile(form.file.name)) {
    if (form.file.size > MAX_IMPORT_SCRIPT_BYTES) problems.push('scriptSize');
  } else if (form.file.size > MAX_IMPORT_BYTES) problems.push('size');
  const name = form.name.trim();
  if (name.length < 1 || name.length > MAX_IMPORT_NAME) problems.push('name');
  if (form.author.trim().length > MAX_IMPORT_AUTHOR || (form.author.trim() === '' && !NO_AUTHOR_NEEDED.includes(form.license))) problems.push('author');
  return problems;
}

export interface ImportedModel {
  readonly id: string;
  readonly name: string;
  readonly license: string;
  readonly author: string | null;
  readonly sizeBytes: number;
  readonly triangles: number;
  readonly url: string;
}

export interface ImportReport {
  readonly trianglesBefore: number;
  readonly trianglesAfter: number;
  readonly verticesBefore: number;
  readonly verticesAfter: number;
  readonly bytesAfter: number;
  readonly simplified: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The API answer, checked field by field (never trusted as typed). `null` when it is not the expected shape. */
export function parseImported(body: unknown): { model: ImportedModel; report: ImportReport } | null {
  if (!isRecord(body) || !isRecord(body.model) || !isRecord(body.report)) return null;
  const m = body.model;
  const r = body.report;
  if (typeof m.id !== 'string' || !/^a_[0-9a-f]{32}$/.test(m.id) || typeof m.name !== 'string') return null;
  return {
    model: {
      id: m.id,
      name: m.name,
      license: typeof m.license === 'string' ? m.license : '',
      author: typeof m.author === 'string' ? m.author : null,
      sizeBytes: num(m.sizeBytes),
      triangles: num(m.triangles),
      url: typeof m.url === 'string' ? m.url : `/api/models/${m.id}.glb`,
    },
    report: {
      trianglesBefore: num(r.trianglesBefore),
      trianglesAfter: num(r.trianglesAfter),
      verticesBefore: num(r.verticesBefore),
      verticesAfter: num(r.verticesAfter),
      bytesAfter: num(r.bytesAfter),
      simplified: r.simplified === true,
    },
  };
}

/** Uploads the file; throws `ApiError` (code `MODEL_*`, `AUTH_REQUIRED`…) when the server refuses it. */
export async function importModel(file: Blob, form: Pick<ImportForm, 'name' | 'license' | 'author'>): Promise<{ model: ImportedModel; report: ImportReport }> {
  const data = new FormData();
  data.set('file', file, file instanceof File ? file.name : 'model.glb');
  data.set('name', form.name.trim());
  data.set('license', form.license);
  if (form.author.trim()) data.set('author', form.author.trim());
  const body = parseImported(await (await apiFetch('/api/models', { method: 'POST', body: data })).json());
  if (!body) throw new Error('unexpected answer from /api/models');
  return body;
}

/** Adds a recipe that shows the imported model (no parts of its own; `model.overrides` edit it part by part). */
export function addImportedRecipe(template: Template, model: ImportedModel): { template: Template; kind: string } | null {
  if (template.recipes.length >= MAX_RECIPES) return null;
  const base = sanitizeRecipeName(model.name) || 'model';
  const name = freshRecipeName(template.recipes.map((r) => r.name), base);
  const recipe: Template['recipes'][number] = {
    schema: 'music-world.shape.v1',
    name,
    parts: [],
    nodes: [],
    variants: [],
    model: { file: model.id, forward: 'x', flip: false, scale: 1, rotation: { x: 0, y: 0, z: 0 }, tint: null, overrides: {}, morphs: {} },
    budget: { maxTriangles: 2000 },
    footprint: 0.25,
    heightScale: 1,
  };
  return { template: addRecipe(template, recipe), kind: `recipe:${name}` };
}

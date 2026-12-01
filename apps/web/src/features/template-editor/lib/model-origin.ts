import { isAssetModel } from '@/xr/shapes/model-parts';
import { apiJson } from '@/lib/api-client';
import type { InventoryObject } from './inventory-model';

/** Where the 3D model of an inventory object comes from, for the inventory row (spec 13, 4.4). */
export interface ModelAssetInfo {
  readonly id: string;
  readonly license: string;
  readonly author: string | null;
}

export type ModelOrigin =
  | { readonly kind: 'imported'; readonly license: string | null; readonly author: string | null }
  | { readonly kind: 'authored' }
  | null;

/** `imported` for an uploaded model (with its licence and author once known), `authored` for a model of the catalog, else `null`. */
export function modelOriginOf(object: InventoryObject, assets: ReadonlyMap<string, ModelAssetInfo>): ModelOrigin {
  if (object.modelFile && isAssetModel(object.modelFile)) {
    const asset = assets.get(object.modelFile);
    return { kind: 'imported', license: asset?.license ?? null, author: asset?.author ?? null };
  }
  if (object.modelFile || object.authored) return { kind: 'authored' };
  return null;
}

/** True when some object shows an imported model (so the list of the account's models is worth fetching). */
export function usesImportedModel(objects: readonly InventoryObject[]): boolean {
  return objects.some((o) => o.modelFile !== null && isAssetModel(o.modelFile));
}

/** The caller's imported models by id; empty when signed out or on any error (the row then shows no licence). */
export async function fetchModelAssets(): Promise<Map<string, ModelAssetInfo>> {
  try {
    const body = await apiJson('/api/models');
    const map = new Map<string, ModelAssetInfo>();
    if (!Array.isArray(body)) return map;
    for (const item of body as unknown[]) {
      if (typeof item !== 'object' || item === null) continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id === 'string' && typeof r.license === 'string') map.set(r.id, { id: r.id, license: r.license, author: typeof r.author === 'string' ? r.author : null });
    }
    return map;
  } catch {
    return new Map();
  }
}

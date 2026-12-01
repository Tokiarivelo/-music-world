import { BUILDING_VARIANTS } from '@/engine/city';
import { BUILTIN_KINDS } from '../consts/template-editor.consts';

/**
 * Editability table (spec 13, phase 5): how each builtin kind, engine object and generator is edited. Pure data,
 * tested so that no kind is missing. A route says where the edit is stored; `state` says how far it is done.
 *
 * - `recipe`: part recipe (`recipe.nodes`), edited as parts.
 * - `generator`: parametric generator (typed parameter block of the template).
 * - `model`: authored model (`recipe.model`).
 */
export type EditRoute = 'recipe' | 'generator' | 'model';
/** `parts`: editable as parts; `parameters`: editable through parameters; `model`: authored model; `not-yet`: planned. */
export type EditState = 'parts' | 'parameters' | 'model' | 'not-yet';

export interface Editability {
  readonly id: string;
  readonly group: 'kind' | 'engine' | 'generator';
  readonly route: EditRoute;
  readonly state: EditState;
}

const kind = (id: (typeof BUILTIN_KINDS)[number], route: EditRoute, state: EditState): Editability => ({ id, group: 'kind', route, state });
const engine = (id: string, route: EditRoute, state: EditState): Editability => ({ id, group: 'engine', route, state });
const generator = (id: string, state: EditState): Editability => ({ id, group: 'generator', route: 'generator', state });

/** Builtin kinds: those with an authored model are editable as a model; the rest wait for their stock recipe (5.5). */
const KINDS: Record<(typeof BUILTIN_KINDS)[number], Editability> = {
  terrain_ridge: kind('terrain_ridge', 'recipe', 'not-yet'),
  building: kind('building', 'recipe', 'parts'),
  spike: kind('spike', 'recipe', 'not-yet'),
  crystal: kind('crystal', 'recipe', 'not-yet'),
  cluster: kind('cluster', 'recipe', 'not-yet'),
  cloud: kind('cloud', 'recipe', 'not-yet'),
  tree: kind('tree', 'recipe', 'parts'),
  conifer: kind('conifer', 'recipe', 'parts'),
  bush: kind('bush', 'recipe', 'not-yet'),
  car: kind('car', 'recipe', 'parts'),
  bicycle: kind('bicycle', 'recipe', 'not-yet'),
  airplane: kind('airplane', 'recipe', 'not-yet'),
};

/** Engine objects (`EngineObjectId` ids, patches grouped under `patch`). */
const ENGINE: Editability[] = [
  ...BUILDING_VARIANTS.map((v) => engine(`building.${v}`, 'recipe', 'parts')),
  engine('scaffold', 'recipe', 'parts'),
  engine('crane', 'recipe', 'parts'),
  engine('signals', 'recipe', 'parts'),
  engine('streets', 'generator', 'not-yet'),
  engine('lakes', 'generator', 'not-yet'),
  engine('bridges', 'generator', 'not-yet'),
  engine('patch', 'generator', 'not-yet'),
  engine('train', 'recipe', 'not-yet'),
  engine('cabin', 'recipe', 'not-yet'),
];

/** Generated structures: roads, rivers, bridges, ground, rails, city layout. */
const GENERATORS: Editability[] = ['roads', 'rivers', 'ground', 'rails', 'layout'].map((id) => generator(id, 'not-yet'));

export const EDITABILITY: readonly Editability[] = [...Object.values(KINDS), ...ENGINE, ...GENERATORS];

/** Editability of a builtin kind, an engine object id or a generator; `null` when unknown. */
export function editabilityOf(id: string): Editability | null {
  const key = id.startsWith('patch.') ? 'patch' : id;
  return EDITABILITY.find((e) => e.id === key) ?? null;
}

export function notYetEditable(): Editability[] {
  return EDITABILITY.filter((e) => e.state === 'not-yet');
}

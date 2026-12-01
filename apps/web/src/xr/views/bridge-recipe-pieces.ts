/**
 * Bridge pieces the template draws from its own recipes (`bridge_deck`, `bridge_tower`, `bridge_lamp`): each kind is baked once
 * and placed as one instanced mesh (one draw call), so an edited recipe costs three draw calls at most. The music lays them
 * with the rest of the bridge: deck first, then the towers, then the lamps (`bridgeBuilt`).
 */
import { InstancedMesh, Matrix4, Quaternion, Euler, Vector3, type BufferGeometry, type Material } from 'three';
import { BRIDGE_DECK_RECIPE, BRIDGE_LAMP_RECIPE, BRIDGE_TOWER_RECIPE, type City } from '@/engine/city';
import { bridgePieces, type BridgePiece, type BridgeSkip } from '../shapes/bridge-geometry';
import type { PartPalette } from '../shapes/node-builder';
import type { ShapeRecipe } from '../shapes/recipe-builder';
import { unitFromRecipe } from '../shapes/transit-recipes';

interface Kind {
  readonly key: keyof BridgeSkip;
  readonly recipe: string;
  readonly pieces: keyof ReturnType<typeof bridgePieces>;
  /** Share of the bridge's build in which this kind appears. */
  readonly from: number;
  readonly to: number;
}

const KINDS: readonly Kind[] = [
  { key: 'deck', recipe: BRIDGE_DECK_RECIPE, pieces: 'deck', from: 0, to: 0.5 },
  { key: 'towers', recipe: BRIDGE_TOWER_RECIPE, pieces: 'towers', from: 0.5, to: 0.8 },
  { key: 'lamps', recipe: BRIDGE_LAMP_RECIPE, pieces: 'lamps', from: 0.85, to: 1 },
];

/** The kinds a template replaces, for `buildBridgeGeometry` to leave out of the merged mesh. */
export function bridgeSkipOf(recipes: readonly ShapeRecipe[]): BridgeSkip {
  const has = (name: string): boolean => recipes.some((r) => r.name === name);
  return { deck: has(BRIDGE_DECK_RECIPE), towers: has(BRIDGE_TOWER_RECIPE), lamps: has(BRIDGE_LAMP_RECIPE) };
}

export class BridgeRecipePieces {
  readonly meshes: Array<{ mesh: InstancedMesh; kind: Kind }> = [];

  constructor(city: City, recipes: readonly ShapeRecipe[], material: Material, palette?: PartPalette) {
    const all = bridgePieces(city);
    const m = new Matrix4();
    const q = new Quaternion();
    for (const kind of KINDS) {
      const geometry: BufferGeometry | null = unitFromRecipe(recipes, kind.recipe, palette);
      const list: BridgePiece[] = all[kind.pieces];
      if (!geometry || list.length === 0) {
        geometry?.dispose();
        continue;
      }
      const mesh = new InstancedMesh(geometry, material, list.length);
      mesh.name = `city:bridge-${kind.pieces}`;
      mesh.frustumCulled = false;
      list.forEach((p, i) => {
        q.setFromEuler(new Euler(0, p.yaw, 0).reorder('YXZ'));
        q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), p.pitch));
        mesh.setMatrixAt(i, m.compose(new Vector3(p.x, p.y, p.z), q, new Vector3(p.sx, p.sy, p.sz)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.count = 0;
      this.meshes.push({ mesh, kind });
    }
  }

  /** Shows the first part of each kind, from the share of the bridges built (0 to 1). */
  update(built: number): void {
    for (const { mesh, kind } of this.meshes) {
      const share = Math.min(1, Math.max(0, (built - kind.from) / (kind.to - kind.from)));
      mesh.count = Math.floor(mesh.instanceMatrix.count * share);
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.geometry.dispose();
  }
}

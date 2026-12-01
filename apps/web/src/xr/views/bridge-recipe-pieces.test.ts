import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { cityOf } from '@/engine/city';
import { NEON_NOCTURNE } from '@/templates/default';
import type { Template } from '@/templates/generated';
import { buildBridgeGeometry, bridgePieces } from '../shapes/bridge-geometry';
import type { ShapeRecipe } from '../shapes/recipe-builder';
import { STOCK_RECIPES } from '../shapes/stock-recipes';
import { BridgeRecipePieces, bridgeSkipOf } from './bridge-recipe-pieces';

const house = STOCK_RECIPES.find((r) => r.name === 'house')! as ShapeRecipe;
const named = (name: string): ShapeRecipe => ({ ...structuredClone(house), name }) as ShapeRecipe;
const template = NEON_NOCTURNE as Template;
const city = cityOf(template, 1);

describe('bridge pieces from recipes (13-authored-models 8.5c)', () => {
  it('finds the pieces to replace only for the recipes the template has', () => {
    expect(bridgeSkipOf([])).toEqual({ deck: false, towers: false, lamps: false });
    expect(bridgeSkipOf([named('bridge_lamp')])).toEqual({ deck: false, towers: false, lamps: true });
  });

  it('leaves a replaced piece out of the merged mesh, and nothing else', () => {
    const full = buildBridgeGeometry(city).getAttribute('position').count;
    const noLamps = buildBridgeGeometry(city, undefined, { lamps: true }).getAttribute('position').count;
    const noTowers = buildBridgeGeometry(city, undefined, { towers: true }).getAttribute('position').count;
    const noDeck = buildBridgeGeometry(city, undefined, { deck: true }).getAttribute('position').count;
    expect(noLamps).toBeLessThan(full);
    expect(noTowers).toBeLessThan(full);
    expect(noDeck).toBeLessThanOrEqual(full); // the open bridges of this city are a suspension and a tower bridge: no plain deck
    expect(buildBridgeGeometry(city, undefined, {}).getAttribute('position').count).toBe(full);
  });

  it('places lamps and deck segments, with sane sizes', () => {
    const pieces = bridgePieces(city);
    expect(pieces.lamps.length).toBeGreaterThan(0);
    expect(pieces.towers.length).toBeGreaterThan(0);
    for (const p of [...pieces.lamps, ...pieces.towers, ...pieces.deck]) {
      expect(p.sx).toBeGreaterThan(0);
      expect(p.sy).toBeGreaterThan(0);
      expect(p.sz).toBeGreaterThan(0);
    }
  });

  it('draws each kind as one instanced mesh and lays them as the bridges are built', () => {
    const recipes = [named('bridge_lamp'), named('bridge_tower'), named('bridge_deck')];
    const view = new BridgeRecipePieces(city, recipes, new MeshBasicMaterial(), template.palette);
    expect(view.meshes.length).toBeLessThanOrEqual(3);
    expect(view.meshes.length).toBeGreaterThan(0);
    view.update(0);
    expect(view.meshes.every(({ mesh }) => mesh.count === 0)).toBe(true);
    view.update(1);
    expect(view.meshes.every(({ mesh }) => mesh.count === mesh.instanceMatrix.count)).toBe(true);
    expect(new BridgeRecipePieces(city, [], new MeshBasicMaterial()).meshes).toHaveLength(0);
    view.dispose();
  });
});

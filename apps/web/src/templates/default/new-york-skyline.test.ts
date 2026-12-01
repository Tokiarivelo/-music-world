import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILDING_VARIANTS, templateHasCity } from '@/engine/city';
import { templateIsCity } from '@/engine/town';
import { TemplateSchema } from '@/templates/generated';
import { AUTHORED_BUILDING_SIZE, buildingModelsOf, isNaturalModel } from '@/xr/shapes/model-catalog';

const FILE = resolve(__dirname, '../../../../api/music_world/templates/infrastructure/featured/new-york-skyline.json');
const NY = TemplateSchema.parse(JSON.parse(readFileSync(FILE, 'utf8')));

describe('new-york-skyline featured template', () => {
  it('is a polished literal city with the Statue of Liberty as a natural-colour monument', () => {
    expect(NY.id).toBe('new-york-skyline');
    expect(NY.fx.material).toBe('polished');
    expect(templateIsCity(NY)).toBe(true);
    expect(templateHasCity(NY)).toBe(true);
    expect(isNaturalModel('recipe:statue_of_liberty')).toBe(true);
    expect(NY.mappings.some((m) => m.spawn === 'recipe:statue_of_liberty')).toBe(true);
  });

  it('draws every one of the nine building variants from an authored model (no procedural building)', () => {
    const models = buildingModelsOf(NY.id);
    for (let i = 0; i < BUILDING_VARIANTS.length; i += 1) {
      expect(models[i], `variant ${BUILDING_VARIANTS[i]}`).toBeTruthy();
      expect(existsSync(join(process.cwd(), 'public/models', `${models[i]}.glb`))).toBe(true);
    }
    expect(new Set(Object.values(models)).size).toBe(9);
  });

  it('Living City keeps its four old variants and only five authored ones', () => {
    expect(Object.keys(buildingModelsOf('living-city'))).toHaveLength(5);
  });

  it('gives every authored building a real size: taller than a walker (eye 0.075) with a sane range', () => {
    for (const file of Object.values(buildingModelsOf(NY.id))) {
      const size = AUTHORED_BUILDING_SIZE[file];
      expect(size, file).toBeDefined();
      expect(size!.min).toBeGreaterThan(0.075 * 8);
      expect(size!.max).toBeGreaterThanOrEqual(size!.min);
      expect(size!.footprint).toBeLessThan(0.8);
      expect(size!.max / size!.footprint).toBeLessThan(7); // no needle
    }
  });
});

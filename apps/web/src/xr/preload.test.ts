import { describe, expect, it } from 'vitest';
import { canPreload, modelFiles } from './preload';
import { MODELS } from './shapes/model-catalog';

describe('preload', () => {
  it('lists each GLB file once', () => {
    const files = modelFiles(MODELS);
    expect(files.length).toBeGreaterThan(10);
    expect(new Set(files).size).toBe(files.length);
  });
  it('is off when the user saves data', () => {
    expect(canPreload({ connection: { saveData: true } })).toBe(false);
    expect(canPreload({})).toBe(true);
  });
});

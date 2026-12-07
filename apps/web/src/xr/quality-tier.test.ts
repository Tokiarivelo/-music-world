import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import {
  AUTO_DOWNGRADE_FPS,
  initialQuality,
  isSoftwareRendererName,
  MAX_PROBE_MS,
  MIN_PROBE_MS,
  MIN_PROBE_SAMPLES,
  probeVerdict,
  FpsProbe,
  QualityStore,
  RENDER_QUALITY_STORAGE_KEY,
} from './quality-tier';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

const samples = (min: number, max: number) =>
  fc.array(fc.double({ min, max, noNaN: true }), { minLength: MIN_PROBE_SAMPLES, maxLength: 200 });

describe('probeVerdict', () => {
  it('keeps high when every frame is fast', () => {
    fc.assert(
      fc.property(samples(AUTO_DOWNGRADE_FPS, 240), fc.integer({ min: MIN_PROBE_MS, max: 60_000 }), (fps, ms) => {
        expect(probeVerdict(fps, ms)).toBe('keep');
      }),
    );
  });

  it('downgrades when every frame is slow', () => {
    fc.assert(
      fc.property(samples(0, AUTO_DOWNGRADE_FPS - 0.01), fc.integer({ min: MIN_PROBE_MS, max: 60_000 }), (fps, ms) => {
        expect(probeVerdict(fps, ms)).toBe('downgrade');
      }),
    );
  });

  it('measures until the window and the sample count are reached, then gives up on too few frames', () => {
    expect(probeVerdict([60, 60], MIN_PROBE_MS)).toBe('measuring');
    expect(probeVerdict(new Array(MIN_PROBE_SAMPLES).fill(60), MIN_PROBE_MS - 1)).toBe('measuring');
    expect(probeVerdict([60, 60], MAX_PROBE_MS)).toBe('downgrade');
  });
});

describe('initialQuality and QualityStore', () => {
  it('URL override wins over storage, defaults to high', () => {
    expect(initialQuality('low', 'high')).toEqual({ quality: 'low', userChosen: true });
    expect(initialQuality(null, 'low')).toEqual({ quality: 'low', userChosen: true });
    expect(initialQuality(null, null)).toEqual({ quality: 'high', userChosen: false });
  });

  it('reads ?quality= and the stored choice, ignores junk', () => {
    expect(new QualityStore(() => ({ search: '?quality=low', storage: null })).quality).toBe('low');
    const storage = memoryStorage({ [RENDER_QUALITY_STORAGE_KEY]: 'low' });
    expect(new QualityStore(() => ({ search: '', storage })).quality).toBe('low');
    expect(new QualityStore(() => ({ search: '?quality=ultra', storage: null })).state).toEqual({ quality: 'high', userChosen: false });
  });

  it('never overrides a user-chosen tier (probe or software renderer)', () => {
    fc.assert(
      fc.property(fc.constantFrom('high' as const, 'low' as const), fc.array(fc.boolean(), { maxLength: 6 }), (tier, events) => {
        const store = new QualityStore(() => ({ search: '', storage: memoryStorage() }));
        store.choose(tier);
        for (const software of events) (software ? store.noteRenderer('SwiftShader') : store.autoDowngrade());
        expect(store.state).toEqual({ quality: tier, userChosen: true });
      }),
    );
  });

  it('downgrades once and notifies; stores the user choice', () => {
    const storage = memoryStorage();
    const store = new QualityStore(() => ({ search: '', storage }));
    const listener = vi.fn();
    store.subscribe(listener);
    store.noteRenderer('ANGLE (Intel, Vulkan)');
    expect(store.quality).toBe('high');
    store.autoDowngrade();
    store.autoDowngrade();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.quality).toBe('low');
    store.choose('high');
    expect(storage.data.get(RENDER_QUALITY_STORAGE_KEY)).toBe('high');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('names software rasterizers', () => {
    expect(isSoftwareRendererName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))')).toBe(true);
    expect(isSoftwareRendererName('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftwareRendererName('Adreno (TM) 650')).toBe(false);
  });
});

describe('FpsProbe', () => {
  const run = (dt: number, frames: number) => {
    const probe = new FpsProbe();
    let verdict = probe.frame(0);
    for (let i = 1; i <= frames && verdict === 'measuring'; i++) verdict = probe.frame(i * dt);
    return verdict;
  };

  it('keeps high at 60 fps and downgrades at 15 fps', () => {
    expect(run(1000 / 60, 1000)).toBe('keep');
    expect(run(1000 / 15, 1000)).toBe('downgrade');
  });

  it('restarts after a gap instead of judging a hidden tab as slow', () => {
    const probe = new FpsProbe();
    for (let i = 0; i < 10; i++) probe.frame(i * 16);
    expect(probe.frame(60_000)).toBe('measuring');
    let verdict = probe.frame(60_016);
    for (let i = 2; verdict === 'measuring' && i < 1000; i++) verdict = probe.frame(60_000 + i * 16);
    expect(verdict).toBe('keep');
  });
});

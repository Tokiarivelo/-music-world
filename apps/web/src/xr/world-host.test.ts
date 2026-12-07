import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { DEMO_ANALYSIS as demo } from '@/engine/__fixtures__/demo-analysis';
import { buildSpawnPlan } from '@/engine/spawn-plan';
import { DEFAULT_TEMPLATE } from '@/templates/default';
import { DESKTOP_CAMERA_AZIMUTH_DEG, DESKTOP_CAMERA_DISTANCE_M, DESKTOP_CAMERA_ELEVATION_DEG } from './constants';
import { NavigationController } from './navigation/navigation-controller';
import { createMusicWorld, desktopCameraPose, type WorldHostDeps } from './world-host';

/** Minimal preact-like signal: `subscribe` calls back at once, then on each change. */
function fakeSignal(initial: string) {
  const listeners = new Set<(value: string) => void>();
  const signal = {
    value: initial,
    set(value: string) {
      signal.value = value;
      listeners.forEach((fn) => fn(value));
    },
    subscribe(fn: (value: string) => void) {
      listeners.add(fn);
      fn(signal.value);
      return () => listeners.delete(fn);
    },
  };
  return signal;
}

function fakeDeps(withSession = false) {
  const worlds: Array<ReturnType<typeof makeWorld>> = [];
  const navigation = new NavigationController();
  const scene = { setScene: vi.fn(), setLightLevel: vi.fn(),
      setScaleMode: vi.fn(), setControls: vi.fn(), navigation, disposeNavigation: vi.fn() };
  function makeWorld(container: HTMLElement) {
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    return {
      launchXR: vi.fn(),
      exitXR: vi.fn(),
      destroy: vi.fn(),
      camera: { position: { set: vi.fn() }, lookAt: vi.fn(), fov: 50, aspect: 1, near: 0.1, updateProjectionMatrix: vi.fn() },
      session: withSession ? ({} as XRSession) : undefined,
      visibilityState: fakeSignal(withSession ? 'visible' : 'non-immersive'),
      renderer: {
        dispose: vi.fn(),
        forceContextLoss: vi.fn(),
        domElement: canvas,
        setPixelRatio: vi.fn(),
        setSize: vi.fn(),
        getContext: () => ({ RENDERER: 0, getExtension: () => null, getParameter: () => 'fake GPU' }) as unknown as WebGL2RenderingContext,
      },
    };
  }
  const deps = {
    installEmulator: vi.fn(async () => {}),
    createWorld: vi.fn(async (container: HTMLElement) => {
      const world = makeWorld(container);
      worlds.push(world);
      return world as unknown as Awaited<ReturnType<WorldHostDeps['createWorld']>>;
    }),
    installScene: vi.fn(async () => scene),
    xr: () => undefined,
  } satisfies WorldHostDeps;
  return { deps, worlds, scene };
}

describe('setPaletteOverride', () => {
  it('re-shows the same song with merged colors, restores on null, resets on another template', async () => {
    const { deps, scene } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const clock = { now: () => 3 };
    handle.setPaletteOverride({ background: '#112233' }); // before any load: nothing to show yet
    expect(scene.setScene).not.toHaveBeenCalled();
    handle.load({ analysis: demo, template: DEFAULT_TEMPLATE, seed: 1, clock });
    expect(scene.setScene.mock.calls[0]![0].template.palette.background).toBe('#112233');
    handle.setPaletteOverride(null);
    expect(scene.setScene.mock.calls[1]![0].template.palette).toEqual(DEFAULT_TEMPLATE.palette);
    expect((scene.setScene.mock.calls[1]![1] as { now(): number }).now()).toBe(3);
    handle.setPaletteOverride({ accent: '#abcdef' });
    handle.load({ analysis: demo, template: { ...DEFAULT_TEMPLATE, id: 'other' }, seed: 1, clock });
    expect(scene.setScene.mock.calls[3]![0].template.palette.accent).toBe(DEFAULT_TEMPLATE.palette.accent);
    expect(DEFAULT_TEMPLATE.palette.accent).not.toBe('#abcdef');
    handle.dispose();
  });
});

describe('setLightLevel', () => {
  it('forwards the level without rebuilding the world, and not after dispose', async () => {
    const { deps, scene } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    handle.setLightLevel(1.3);
    expect(scene.setLightLevel).toHaveBeenCalledWith(1.3);
    expect(scene.setScene).not.toHaveBeenCalled();
    handle.dispose();
    handle.setLightLevel(0.8);
    expect(scene.setLightLevel).toHaveBeenCalledOnce();
  });
});

describe('createMusicWorld', () => {
  it('releases the world, renderer and canvas on every one of 5 mount/unmount cycles', async () => {
    const container = document.createElement('div');
    const { deps, worlds } = fakeDeps();
    for (let i = 0; i < 5; i++) {
      const handle = await createMusicWorld(container, deps);
      expect(container.querySelectorAll('canvas')).toHaveLength(1);
      handle.dispose();
      handle.dispose(); // idempotent
      expect(container.querySelectorAll('canvas')).toHaveLength(0);
    }
    expect(deps.installEmulator).toHaveBeenCalledTimes(5);
    for (const world of worlds) {
      expect(world.destroy).toHaveBeenCalledOnce();
      expect(world.renderer.dispose).toHaveBeenCalledOnce();
      expect(world.renderer.forceContextLoss).toHaveBeenCalledOnce();
      expect(world.exitXR).not.toHaveBeenCalled();
    }
  });

  it('serializes concurrent creations (IWSDK cannot init two worlds at once)', async () => {
    const { deps } = fakeDeps();
    let active = 0;
    let maxActive = 0;
    const create = deps.createWorld;
    deps.createWorld = vi.fn(async (container: HTMLElement) => {
      maxActive = Math.max(maxActive, ++active);
      await new Promise((resolve) => queueMicrotask(() => resolve(undefined)));
      active--;
      return create(container);
    });
    const handles = await Promise.all([1, 2, 3].map(() => createMusicWorld(document.createElement('div'), deps)));
    expect(maxActive).toBe(1);
    handles.forEach((h) => h.dispose());
  });

  it('exits an active XR session before destroying', async () => {
    const { deps, worlds } = fakeDeps(true);
    (await createMusicWorld(document.createElement('div'), deps)).dispose();
    expect(worlds[0]?.exitXR).toHaveBeenCalledOnce();
  });

  it('reports VR unsupported when WebXR is missing (Enter VR stays hidden)', async () => {
    const { deps } = fakeDeps();
    expect(await (await createMusicWorld(document.createElement('div'), deps)).isVRSupported()).toBe(false);
  });
});

describe('WorldHandle.onSessionChange (07-xr-mode requirement 1.3)', () => {
  it('reports the current state, then each session start and end, until unsubscribed', async () => {
    const { deps, worlds } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const seen: boolean[] = [];
    const off = handle.onSessionChange((immersive) => seen.push(immersive));
    worlds[0]!.visibilityState.set('visible');
    worlds[0]!.visibilityState.set('visible-blurred');
    worlds[0]!.visibilityState.set('non-immersive');
    off();
    worlds[0]!.visibilityState.set('visible');
    expect(seen).toEqual([false, true, true, false]);
    handle.dispose();
  });
});

describe('WorldHandle.setControls (07-xr-mode requirement 3.4)', () => {
  it('hands the player commands to the XR systems without rebuilding the world', async () => {
    const { deps, scene } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const controls = {
      toggle: vi.fn(),
      seekBy: vi.fn(),
      seek: vi.fn(),
      isPlaying: () => false,
      duration: () => 10,
      title: 'Song',
      templates: [{ id: 'a', name: 'A' }],
      templateId: 'a',
      selectTemplate: vi.fn(),
    };
    handle.setControls(controls);
    expect(scene.setControls).toHaveBeenLastCalledWith(controls);
    expect(scene.setScene).not.toHaveBeenCalled();
    handle.dispose();
    handle.setControls(null);
    expect(scene.setControls).toHaveBeenCalledOnce();
  });
});

describe('WorldHandle.load', () => {
  it('builds the spawn plan once and hands it to the scene with the audio clock', async () => {
    const { deps, scene } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const clock = { now: () => 0 };
    handle.load({ analysis: demo, template: DEFAULT_TEMPLATE, seed: 1, clock });
    expect(scene.setScene).toHaveBeenCalledOnce();
    const [plan, passedClock] = scene.setScene.mock.calls[0]!;
    expect(plan).toEqual(buildSpawnPlan(demo, DEFAULT_TEMPLATE, 1));
    expect((passedClock as { now(): number }).now()).toBe(0);
    handle.load({ analysis: demo, template: DEFAULT_TEMPLATE, seed: 1, clock });
    handle.dispose();
    handle.load({ analysis: demo, template: DEFAULT_TEMPLATE, seed: 1, clock });
    expect(scene.setScene).toHaveBeenCalledTimes(2);
  });
});

describe('desktop camera (04-default-template requirement 1)', () => {
  it('looks down at the configured elevation and azimuth from the configured distance', () => {
    const { position, target } = desktopCameraPose();
    const dx = position.x - target.x;
    const dy = position.y - target.y;
    const dz = position.z - target.z;
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(DESKTOP_CAMERA_DISTANCE_M, 9);
    expect((Math.asin(dy / DESKTOP_CAMERA_DISTANCE_M) * 180) / Math.PI).toBeCloseTo(DESKTOP_CAMERA_ELEVATION_DEG, 9);
    expect((Math.atan2(dx, dz) * 180) / Math.PI).toBeCloseTo(DESKTOP_CAMERA_AZIMUTH_DEG, 9);
    expect(DESKTOP_CAMERA_ELEVATION_DEG).toBeGreaterThanOrEqual(25);
    expect(DESKTOP_CAMERA_ELEVATION_DEG).toBeLessThanOrEqual(35);
  });
});

describe('WorldHandle navigation commands (08-navigation-mode requirements 1, 4, 6.3)', () => {
  it('switches modes, selects presets and resets, reporting each change', async () => {
    const { deps, scene } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const seen: Array<[string, string | null]> = [];
    const off = handle.onNavigationChange((s) => seen.push([s.mode, s.preset]));
    handle.setCameraMode('explore');
    handle.setViewPreset('top');
    handle.resetView();
    handle.setCameraMode('cinematic');
    off();
    handle.setCameraMode('explore');
    expect(seen).toEqual([
      ['cinematic', null],
      ['explore', 'overview'],
      ['explore', 'top'],
      ['explore', 'overview'],
      ['cinematic', null],
    ]);
    expect(scene.setScene).not.toHaveBeenCalled();
    handle.dispose();
  });

  it('takes pointer input only in the explore mode and unbinds on dispose', async () => {
    const { deps, scene, worlds } = fakeDeps();
    const handle = await createMusicWorld(document.createElement('div'), deps);
    const canvas = worlds[0]!.renderer.domElement;
    const wheel = (): WheelEvent => {
      const e = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
      canvas.dispatchEvent(e);
      return e;
    };
    expect(wheel().defaultPrevented).toBe(false);
    handle.setCameraMode('explore');
    expect(canvas.style.touchAction).toBe('none');
    expect(wheel().defaultPrevented).toBe(true);
    handle.setCameraMode('cinematic');
    expect(canvas.style.touchAction).toBe('');
    handle.setCameraMode('explore');
    handle.dispose();
    expect(wheel().defaultPrevented).toBe(false);
    expect(scene.disposeNavigation).toHaveBeenCalledOnce();
    handle.setViewPreset('top');
    expect(scene.navigation.state.preset).toBe('overview');
  });
});

describe('cappedPixelRatio follows the render quality', () => {
  it('caps at 2 (high) or 1.25 (low), never below 1, for any input', async () => {
    const { cappedPixelRatio, LOW_PIXEL_RATIO, MAX_PIXEL_RATIO } = await import('./world-host');
    expect(cappedPixelRatio(3, 'high')).toBe(2);
    expect(cappedPixelRatio(3, 'low')).toBe(1.25);
    fc.assert(
      fc.property(fc.oneof(fc.double(), fc.constantFrom(NaN, Infinity, -Infinity)), fc.constantFrom('high' as const, 'low' as const), (dpr, tier) => {
        const r = cappedPixelRatio(dpr, tier);
        expect(r).toBeGreaterThanOrEqual(1);
        expect(r).toBeLessThanOrEqual(tier === 'low' ? LOW_PIXEL_RATIO : MAX_PIXEL_RATIO);
      }),
    );
  });
});

describe('park and attach (world keep-alive)', () => {
  it('takes the canvas out of the page at 1 x 1, then puts it into the next container', async () => {
    const { deps, worlds } = fakeDeps();
    const first = document.createElement('div');
    const handle = await createMusicWorld(first, deps);
    const world = worlds[0]!;
    handle.park();
    expect(first.contains(world.renderer.domElement)).toBe(false);
    expect(world.renderer.setSize).toHaveBeenLastCalledWith(1, 1);
    const next = document.createElement('div');
    handle.attach(next);
    expect(next.contains(world.renderer.domElement)).toBe(true);
    handle.dispose();
    expect(world.destroy).toHaveBeenCalledTimes(1);
  });
});

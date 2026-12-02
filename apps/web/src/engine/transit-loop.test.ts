import { describe, expect, it } from 'vitest';
import { buildCity } from './city';
import { loopFrame, loopTrainAt, loopVertex, metroLoop, LOOP_TRAINS } from './transit';
import { buildTransitGeometry, loopTieMatrices } from '@/xr/shapes/transit-geometry';
import { DEFAULT_RAIL } from './city';

const city = (plan: 'citadel' | 'wheel' | 'ring' | 'bastion') => buildCity(7, 84, false, 2, false, 'city', undefined, undefined, undefined, plan);

describe('metro loop on free plans', () => {
  it('exists on plans with two ring roads, not on the grid plan', () => {
    expect(metroLoop(city('citadel'))).not.toBeNull();
    expect(metroLoop(city('wheel'))).not.toBeNull();
    expect(metroLoop(city('ring'))).toBeNull();
  });

  it('is a closed ring with stations and pillars away from each other', () => {
    const loop = metroLoop(city('citadel'))!;
    expect(loop.pts[0]![0]).toBeCloseTo(loop.pts[loop.pts.length - 1]![0], 9);
    expect(loop.pts[0]![1]).toBeCloseTo(loop.pts[loop.pts.length - 1]![1], 9);
    expect(loop.stations.length).toBe(4);
    expect(loop.pillars.length).toBeGreaterThan(5);
    const f0 = loopFrame(loop, 0);
    const f1 = loopFrame(loop, loop.length);
    expect(f1.x).toBeCloseTo(f0.x, 6);
    expect(f1.z).toBeCloseTo(f0.z, 6);
  });

  it('trains stop at the stations and move continuously', () => {
    const loop = metroLoop(city('citadel'))!;
    let prev = loopTrainAt(loop, 0, 0).s;
    let maxJump = 0;
    for (let t = 0.1; t < 120; t += 0.1) {
      const s = loopTrainAt(loop, 0, t).s;
      const d = Math.abs(s - prev) % loop.length; // the arc wraps at the seam
      maxJump = Math.max(maxJump, Math.min(d, loop.length - d));
      prev = s;
    }
    expect(maxJump).toBeLessThan(0.3); // 0.1 s at the top speed 1.5 x 1.5 (eased peak) is well below this
    const starts = new Set(Array.from({ length: LOOP_TRAINS }, (_, i) => loopTrainAt(loop, i, 0).s.toFixed(3)));
    expect(starts.size).toBe(LOOP_TRAINS);
  });

  it('miter factor is 1 on a straight and larger in a bend', () => {
    const straight = { pts: [[0, 0], [1, 0], [2, 0], [0, 0]] as const };
    expect(loopVertex({ pts: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 0]] }, 1).miter).toBeCloseTo(1, 6);
    expect(loopVertex(straight, 0).miter).toBeGreaterThan(1);
  });

  it('builds geometry and sleepers', () => {
    const c = city('citadel');
    const loop = metroLoop(c)!;
    const g = buildTransitGeometry([], null, 1, DEFAULT_RAIL, true, [loop]);
    expect(g.getAttribute('position').count).toBeGreaterThan(1000);
    const ties = loopTieMatrices(loop, DEFAULT_RAIL, 1);
    expect(ties.length).toBeGreaterThan(50);
    expect(Number.isFinite(ties[10]!.yaw)).toBe(true);
  });
});

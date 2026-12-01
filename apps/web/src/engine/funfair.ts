/**
 * The funfair layout (pure): the interior of one whole block of a city with an urban norm, laid out from its entrance
 * gate like the zoo (`engine/zoo.ts`, same local frame and gate sides). A fence closes the estate; behind the gate a
 * fountain, benches and stalls line the path, then a carousel and a big top, a ferris wheel, a drop tower and a roller
 * coaster. The wheel and the carousel turn on the audio clock and the twelve gondolas ride the wheel, upright. All
 * lengths are plate metres, scaled by the estate (a 50 m block is the reference, 5 plate units).
 */
import type { ZooEstate } from './city';
import { ZOO_WALL_INSET, type ZooItem } from './zoo';

export const FUNFAIR_GONDOLAS = 12;
/** Turn speed of the wheel and of the carousel (rad/s). */
export const FUNFAIR_WHEEL_RATE = 0.16;
export const FUNFAIR_CAROUSEL_RATE = 0.7;
/** Seconds of one drop tower ride. */
export const FUNFAIR_DROP_PERIOD = 14;

export function funfairLayout(estate: ZooEstate): ZooItem[] {
  const cx = (estate.x0 + estate.x1) / 2;
  const cz = (estate.z0 + estate.z1) / 2;
  const alongX = estate.gate >= 2;
  const width = alongX ? estate.x1 - estate.x0 : estate.z1 - estate.z0;
  const depth = alongX ? estate.z1 - estate.z0 : estate.x1 - estate.x0;
  const k = Math.min(width, depth) / 5; // 1 on the reference 50 m block
  const map = (lx: number, lz: number): [number, number] => {
    switch (estate.gate) {
      case 0: return [estate.x0 + lz, cz + lx];
      case 1: return [estate.x1 - lz, cz - lx];
      case 2: return [cx - lx, estate.z0 + lz];
      default: return [cx + lx, estate.z1 - lz];
    }
  };
  const [ax, az] = map(1, 0);
  const [bx, bz] = map(0, 0);
  const base = Math.atan2(-(az - bz), ax - bx);
  const out: ZooItem[] = [];
  const put = (kind: string, lx: number, lz: number, turn: number, size: number, extra: Partial<ZooItem> = {}): void => {
    const [x, z] = map(lx, lz);
    out.push({ kind, x, z, yaw: base + turn, size, ...extra });
  };
  // fence, with a gap for the gate
  const hw = width / 2 - ZOO_WALL_INSET;
  const gate = 0.7 * k;
  const run = (from: number, to: number, fixed: number, vertical: boolean): void => {
    const n = Math.max(1, Math.round((to - from) / 0.4));
    const len = (to - from) / n;
    for (let i = 0; i < n; i += 1) {
      const mid = from + len * (i + 0.5);
      if (vertical) put('rail_fence', fixed, mid, Math.PI / 2, len);
      else put('rail_fence', mid, fixed, 0, len);
    }
  };
  run(-hw, -gate, ZOO_WALL_INSET, false);
  run(gate, hw, ZOO_WALL_INSET, false);
  run(ZOO_WALL_INSET, depth - ZOO_WALL_INSET, -hw, true);
  run(ZOO_WALL_INSET, depth - ZOO_WALL_INSET, hw, true);
  run(-hw, hw, depth - ZOO_WALL_INSET, false);
  put('fair_gate', 0, ZOO_WALL_INSET, 0, 1.4 * k);
  put('stone_fountain', 0, 0.9 * k, 0, 0.35 * k);
  put('park_bench', -0.5 * k, 0.9 * k, Math.PI / 2, 0.2 * k);
  put('park_bench', 0.5 * k, 0.9 * k, -Math.PI / 2, 0.2 * k);
  put('market_stall', -1.1 * k, 0.7 * k, 0.3, 0.4 * k);
  put('market_stall', 1.1 * k, 0.7 * k, -0.3, 0.4 * k);
  put('fair_carousel', -1.3 * k, 1.9 * k, 0, 1.3 * k, { spin: { rate: FUNFAIR_CAROUSEL_RATE, axis: 'y' } });
  put('fair_big_top', 1.4 * k, 1.9 * k, 0, 1.5 * k);
  // the ferris wheel: frame, turning wheel (about its axle at half its diameter) and the gondolas on its rim
  const wheel = 2.3 * k;
  const wx = -1.2 * k;
  const wz = 3.9 * k;
  put('fair_ferris_frame', wx, wz, 0, wheel);
  put('fair_ferris_wheel', wx, wz, 0, wheel, { spin: { rate: FUNFAIR_WHEEL_RATE, axis: 'z', pivot: wheel / 2 } });
  for (let g = 0; g < FUNFAIR_GONDOLAS; g += 1) {
    put('fair_ferris_gondola', wx, wz, 0, 0.12 * wheel, { orbit: { cy: wheel / 2, radius: 0.49 * wheel, phase: (2 * Math.PI * g) / FUNFAIR_GONDOLAS, rate: FUNFAIR_WHEEL_RATE } });
  }
  put('fair_drop_tower', 0.2 * k, 4.2 * k, 0.5, 0.6 * k);
  // the seat ring rides the mast: from the foot (its model sits at 1.25) to just under the top cap
  put('fair_drop_seats', 0.2 * k, 4.2 * k, 0.5, 0.6 * k, { ride: { low: -1.15, high: 0.5, period: FUNFAIR_DROP_PERIOD } });
  put('fair_coaster', 1.5 * k, 3.5 * k, 0, 2.0 * k);
  return out;
}

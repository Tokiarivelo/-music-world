/**
 * Aurora sky backdrop (northern-lights mode): three tall curtains of green, cyan and violet light hang above the plate.
 * The notes themselves are not drawn here any more: the staff view turns its five lines into aurora ribbons and keeps
 * its note glyphs, colored by pitch with the aurora colors. Redrawn only when the song time or the mode change, so a
 * paused song costs nothing. Nothing is shown unless `skyStore` is on.
 */
import { Group } from 'three';
import type { SpawnPlan } from '@/engine/spawn-plan';
import { SKY_CURTAINS, SKY_CURTAIN_SPACING_GAPS, SKY_HEIGHT_GAPS, skyHeightFraction, skyPath, skyU } from '@/engine/sky';
import { staffPoint } from '@/engine/staff';
import type { WorldState } from '@/engine/world-state';
import { objectScale, scaleStore } from '../scale';
import { skyStore } from '../sky-store';
import { GLASS_LIGHT } from '../shapes/city-materials';
import { AURORA_COLORS, AURORA_GREENS, AURORA_TOPS } from './aurora-colors';
import { buildRingGeometry, createAuroraCurtain, NOTE_LIGHTS, type AuroraCurtain } from './aurora-curtain';
import type { WorldView } from './world-view';

export { AURORA_COLORS } from './aurora-colors';

/** Beats for the aurora to turn through the whole colour wheel. */
const BEATS_PER_TURN = 48;

/** Position in beats at time `t` (fractional between two beats), by binary search over the beat times. */
export function beatPosition(beats: readonly number[], t: number): number {
  if (beats.length === 0) return t * 2;
  let lo = 0, hi = beats.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  const prev = beats[lo - 1] ?? 0;
  const next = beats[lo] ?? prev + 0.5;
  return Math.max(0, lo - 1) + (next > prev ? Math.min(1, Math.max(0, (t - prev) / (next - prev))) : 0);
}

export class SkyNotesView implements WorldView {
  readonly object = new Group();
  private readonly curtains: AuroraCurtain[] = [];
  private readonly rings: AuroraCurtain[] = [];
  private readonly offScale: () => void;
  private readonly unsubscribe: () => void;
  private lastT = Number.NaN;

  constructor(private readonly plan: SpawnPlan) {
    const path = skyPath(plan);
    const gap = path.lineGap;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Curtains: one ribbon per aurora color, shifted sideways so the three hang side by side like in the sky.
    const a = staffPoint(path, 0.45);
    const b = staffPoint(path, 0.55);
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    for (let i = 0; i < SKY_CURTAINS; i += 1) {
      const next = AURORA_COLORS[(i + 1) % AURORA_COLORS.length]!;
      const curtain = createAuroraCurtain(path, { primary: AURORA_GREENS[i % AURORA_GREENS.length]!, accent: next, secondary: AURORA_TOPS[i % AURORA_TOPS.length]! }, gap * SKY_HEIGHT_GAPS / 0.22, 0.55, reduced, true);
      const side = (i - (SKY_CURTAINS - 1) / 2) * SKY_CURTAIN_SPACING_GAPS * gap;
      curtain.mesh.position.set(nx * side, 0, nz * side);
      curtain.mesh.visible = false; // the arcs above the town are gone; the notes still light them, the horizon rings stay
      this.curtains.push(curtain);
      this.object.add(curtain.mesh);
    }
    // The real thing fills the sky: three curtains all the way round the horizon, at different distances and heights,
    // with drifting patches of light between dark gaps. Plate units: the landscape reaches about 55 of them.
    const size = plan.template.terrain.size;
    const rings = [
      // On the horizons, round the world: low bases far out, never an arc over the town.
      { radius: size * 6.0, bottom: size * 0.04, height: size * 1.3, bands: 4 },
      { radius: size * 7.6, bottom: size * 0.05, height: size * 1.7, bands: 3 },
      { radius: size * 9.2, bottom: size * 0.06, height: size * 2.1, bands: 4 },
      { radius: size * 11.0, bottom: size * 0.08, height: size * 2.6, bands: 5 },
    ];
    rings.forEach((r, i) => {
      const colors = { primary: AURORA_GREENS[i % AURORA_GREENS.length]!, accent: AURORA_COLORS[(i + 1) % AURORA_COLORS.length]!, secondary: AURORA_TOPS[i % AURORA_TOPS.length]! };
      const ring = createAuroraCurtain(path, colors, r.height / 0.22, 0.5, reduced, true, { geometry: buildRingGeometry(r.radius, r.bottom, r.height), bands: r.bands });
      this.curtains.push(ring);
      this.rings.push(ring);
      this.object.add(ring.mesh);
    });
    const fit = (): void => {
      // The rings are calibrated on an 80 m plate: keep their size in the wide immersive plate.
      for (const r of this.rings) r.mesh.scale.setScalar(objectScale(scaleStore.mode));
    };
    fit();
    this.offScale = scaleStore.subscribe(fit);
    this.unsubscribe = skyStore.subscribe(() => {
      this.lastT = Number.NaN;
    });
    this.object.visible = false;
  }

  update(state: WorldState): void {
    const on = skyStore.enabled;
    this.object.visible = on;
    if (!on || state.t === this.lastT) return;
    this.lastT = state.t;
    for (const c of this.curtains) c.update(state.t);
    // The colours turn with the beats, one full turn every `BEATS_PER_TURN`; the glass of the buildings mirrors them.
    const hue = (beatPosition(this.plan.beats, state.t) / BEATS_PER_TURN) * Math.PI * 2;
    this.curtains.forEach((c, i) => c.setRhythm(hue + i * 0.35, state.pulses.beat));
    GLASS_LIGHT.color.set(AURORA_COLORS[0]).offsetHSL(hue / (Math.PI * 2), 0, 0);
    GLASS_LIGHT.pulse.value = state.pulses.beat;
    // The notes hang in the three curtains: each curtain glows around the notes that sit on it, at their own height.
    for (let i = 0; i < SKY_CURTAINS; i += 1) {
      const lights = state.skyNotes
        .filter((n) => n.curtain === i)
        .map((n) => {
          const r = this.plan.records[n.index]!;
          return { x: skyU(this.plan, r, state.t), y: skyHeightFraction(r.midi), strength: n.sounding ? 1 : n.glow * 0.7 };
        })
        .sort((a, b) => b.strength - a.strength)
        .slice(0, NOTE_LIGHTS);
      this.curtains[i]!.setNotes(lights);
    }
  }

  dispose(): void {
    this.unsubscribe();
    this.offScale();
    for (const c of this.curtains) c.dispose();
    this.object.removeFromParent();
  }
}

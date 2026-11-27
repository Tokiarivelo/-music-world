/**
 * Sound of the weather at the end of the song (`xr/ambience.ts`): crickets in fair weather, rain and thunder otherwise.
 * No geometry: it only listens to the world state. Plays only while the song time moves (a pause is silent).
 */
import { Group } from 'three';
import type { SpawnPlan } from '@/engine/spawn-plan';
import type { WorldState } from '@/engine/world-state';
import { Ambience, ambienceAt } from '../ambience';
import { weatherStore } from '../weather-store';
import type { WorldView } from './world-view';

export class AmbienceView implements WorldView {
  readonly object = new Group();
  private readonly ambience = new Ambience();
  private lastT = Number.NaN;

  constructor(private readonly plan: SpawnPlan) {
    this.object.name = 'ambience';
  }

  update(state: WorldState): void {
    // Sounds while the song plays and after it ended (the clock stops at the end, the night goes on).
    const moving = (Number.isFinite(this.lastT) && state.t !== this.lastT) || state.t >= this.plan.durationSec - 0.05;
    this.lastT = state.t;
    this.ambience.update(ambienceAt(this.plan, state.t, weatherStore.settings.mode), moving);
  }

  dispose(): void {
    this.ambience.dispose();
    this.object.removeFromParent();
  }
}

/**
 * The ambient sound of a ride (V01 R10): wheels on the rails, tyres on the road, water round a submarine, wind round a
 * cabin or an airship, and a soft chime when the vehicle halts at a stop. Very low under the music. Made in code with the
 * Web Audio API (noise through filters), so there is no sample file and no licence to record. Pure part
 * (`rideSoundAt`): levels from the kind of route and the speed. Playing part (`RideSound`): filtered noise behind gains,
 * driven every frame by the audio clock time of the world (no timer). Random grain is fine: sound is not world state.
 */
import type { RideSoundKind } from '@/engine/ride';

/** Overall level: well under the music. */
export const RIDE_SOUND_MASTER = 0.1;
/** A vehicle moving at this many of its own lengths per second is at full level. */
export const RIDE_SOUND_FULL_SPEED = 2.5;

export interface RideSoundLevels {
  /** Low rolling noise (wheels, tyres, engine bed). */
  readonly rumble: number;
  /** Bright rush (wind, water). */
  readonly rush: number;
}

/** The two layers from the kind, the speed in vehicle lengths per second and whether the ride is on (cab or follow camera, not muted). Pure. */
export function rideSoundAt(kind: RideSoundKind, lengthsPerSec: number, on: boolean): RideSoundLevels {
  if (!on) return { rumble: 0, rush: 0 };
  const v = Math.min(1, Math.max(0, lengthsPerSec / RIDE_SOUND_FULL_SPEED));
  switch (kind) {
    case 'rail': return { rumble: 0.9 * v, rush: 0.25 * v * v };
    case 'road': return { rumble: 0.5 * v, rush: 0.2 * v };
    case 'water': return { rumble: 0.3 + 0.2 * v, rush: 0.5 * v };
    case 'air': return { rumble: 0.15 * v, rush: 0.9 * v };
  }
}

/** The Web Audio side. Safe where there is no AudioContext (tests, servers): it then does nothing. */
export class RideSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rumbleGain: GainNode | null = null;
  private rushGain: GainNode | null = null;
  private disposed = false;
  private wasStopped = false;

  private ensure(): boolean {
    if (this.ctx) return true;
    if (typeof AudioContext === 'undefined' || this.disposed) return false;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const layer = (type: BiquadFilterType, freq: number, q: number): GainNode => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master!);
      source.start();
      return gain;
    };
    this.rumbleGain = layer('lowpass', 220, 0.8);
    this.rushGain = layer('bandpass', 1800, 0.5);
    return true;
  }

  /** Called every frame. `playing` false (a pause) or `on` false (not riding, or muted) silences it; `stopped` plays the chime when a halt begins. */
  update(levels: RideSoundLevels, playing: boolean, stopped: boolean): void {
    const silent = !playing || (levels.rumble <= 0 && levels.rush <= 0);
    if (silent && !this.ctx) return;
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    this.master!.gain.setTargetAtTime(playing ? RIDE_SOUND_MASTER : 0, now, 0.3);
    this.rumbleGain!.gain.setTargetAtTime(levels.rumble, now, 0.4);
    this.rushGain!.gain.setTargetAtTime(levels.rush * 0.5, now, 0.4);
    if (stopped && !this.wasStopped && playing) this.chime();
    this.wasStopped = stopped;
  }

  /** Two soft notes: the vehicle halts at a stop. */
  private chime(): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.05;
    for (const [i, freq] of [880, 659].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0 + i * 0.28);
      gain.gain.linearRampToValueAtTime(0.9, t0 + i * 0.28 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.28 + 0.9);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start(t0 + i * 0.28);
      osc.stop(t0 + i * 0.28 + 1);
    }
  }

  dispose(): void {
    this.disposed = true;
    void this.ctx?.close();
    this.ctx = null;
  }
}

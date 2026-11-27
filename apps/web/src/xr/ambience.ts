/**
 * The sound of the weather at the end of the song, so the world is never silent when the music stops: crickets when the
 * weather is fair, rain and distant thunder when it rains or storms. Made in code with the Web Audio API (no sample
 * files). Pure part (`ambienceAt`): levels from the song time and the weather. Playing part (`Ambience`): oscillators
 * and noise behind a master gain, driven by those levels. Random chirps are fine here: sound is not world state.
 */
import type { SpawnPlan } from '@/engine/spawn-plan';
import { weatherAt, type Weather, type WeatherMode } from '@/engine/weather';

/** Seconds before the end when the ambience starts to fade in, and when it is at full level. */
export const AMBIENCE_FADE_FROM_END_SEC = 14;
export const AMBIENCE_FULL_FROM_END_SEC = 4;

export interface AmbienceLevels {
  readonly crickets: number;
  readonly rain: number;
  readonly thunder: number;
  /** Id of the current lightning strike (changes at each one), -1 when none. */
  readonly strike: number;
}

/** 0 well before the end, 1 for the last seconds and after the end. */
export function tailAt(plan: Pick<SpawnPlan, 'durationSec'>, t: number): number {
  const from = plan.durationSec - AMBIENCE_FADE_FROM_END_SEC;
  const to = plan.durationSec - AMBIENCE_FULL_FROM_END_SEC;
  const k = Math.min(1, Math.max(0, (t - from) / Math.max(1e-6, to - from)));
  return k * k * (3 - 2 * k);
}

/** What the world sounds like at time `t`: crickets in fair weather, rain when it rains, thunder in a storm. */
export function ambienceAt(plan: SpawnPlan, t: number, mode: WeatherMode): AmbienceLevels {
  const tail = tailAt(plan, t);
  if (tail <= 0) return { crickets: 0, rain: 0, thunder: 0, strike: -1 };
  const w: Weather = weatherAt(plan, Math.min(t, plan.durationSec), mode);
  const fair = Math.min(1, Math.max(0, 1 - w.rain * 1.6 - w.storm));
  return { crickets: fair * tail, rain: w.rain * tail, thunder: w.storm * tail, strike: w.strike };
}

const MASTER = 0.5;
const CRICKET_VOICES = 5;

/** The Web Audio side. Safe to create where there is no AudioContext (tests, servers): it then does nothing. */
export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rumbleGain: GainNode | null = null;
  private crickets: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly nextChirp: number[] = [];
  private lastStrike = -1;
  private level: AmbienceLevels = { crickets: 0, rain: 0, thunder: 0, strike: -1 };
  private disposed = false;

  /** Creates the audio graph on first use (it needs a user gesture before: the Play button has been pressed by then). */
  private ensure(): boolean {
    if (this.ctx) return true;
    if (typeof AudioContext === 'undefined' || this.disposed) return false;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.noise = noiseBuffer(ctx, 2);
    // Rain: a bright hiss and a duller patter.
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    const hiss = this.loop(ctx, 'bandpass', 4200, 0.6);
    const patter = this.loop(ctx, 'lowpass', 900, 0.7);
    hiss.connect(this.rainGain);
    patter.connect(this.rainGain);
    this.rainGain.connect(this.master);
    // Thunder rumbles through a low filter, opened by each strike.
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    this.loop(ctx, 'lowpass', 140, 0.9).connect(this.rumbleGain);
    this.rumbleGain.connect(this.master);
    // Crickets: every voice schedules its own chirps (three quick pulses) at its own pitch and pace.
    this.crickets = ctx.createGain();
    this.crickets.gain.value = 0;
    this.crickets.connect(this.master);
    for (let i = 0; i < CRICKET_VOICES; i += 1) this.nextChirp.push(ctx.currentTime + Math.random());
    return true;
  }

  private loop(ctx: AudioContext, type: BiquadFilterType, freq: number, q: number): BiquadFilterNode {
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    source.connect(filter);
    source.start();
    return filter;
  }

  /** One chirp of cricket `voice`: three pulses of a pure tone, a few milliseconds apart. */
  private chirp(voice: number, at: number): void {
    const ctx = this.ctx!;
    const freq = 4200 + voice * 190 + Math.random() * 60;
    for (let p = 0; p < 3; p += 1) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const env = ctx.createGain();
      const t0 = at + p * 0.075;
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(0.12, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.055);
      osc.connect(env);
      env.connect(this.crickets!);
      osc.start(t0);
      osc.stop(t0 + 0.07);
    }
  }

  /** Called every frame with what the world sounds like now; `playing` false (a pause) silences it. */
  update(levels: AmbienceLevels, playing: boolean): void {
    const silent = !playing || (levels.crickets <= 0 && levels.rain <= 0 && levels.thunder <= 0);
    if (silent && !this.ctx) return;
    if (!this.ensure()) return;
    const ctx = this.ctx!;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const on = playing ? 1 : 0;
    this.master!.gain.setTargetAtTime(MASTER * on, now, 0.4);
    this.rainGain!.gain.setTargetAtTime(0.32 * levels.rain, now, 0.5);
    this.crickets!.gain.setTargetAtTime(levels.crickets, now, 0.5);
    this.level = levels;
    if (levels.crickets > 0.02 && playing) {
      for (let i = 0; i < CRICKET_VOICES; i += 1) {
        while (this.nextChirp[i]! < now + 0.25) {
          if (this.nextChirp[i]! >= now - 0.05) this.chirp(i, this.nextChirp[i]!);
          this.nextChirp[i]! += 0.9 + i * 0.13 + Math.random() * 0.5;
        }
      }
    } else {
      for (let i = 0; i < CRICKET_VOICES; i += 1) this.nextChirp[i] = now + Math.random();
    }
    if (levels.strike !== this.lastStrike) {
      if (levels.strike >= 0 && levels.thunder > 0.1 && playing) this.thunder(levels.thunder);
      this.lastStrike = levels.strike;
    }
  }

  /** A roll of thunder: a quick swell and a long fall. */
  private thunder(strength: number): void {
    const g = this.rumbleGain!.gain;
    const now = this.ctx!.currentTime + 0.4 + Math.random() * 0.8; // the sound arrives after the flash
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(1.6 * strength, now + 0.12);
    g.exponentialRampToValueAtTime(0.01, now + 4.2);
    g.setValueAtTime(0, now + 4.3);
  }

  get current(): AmbienceLevels {
    return this.level;
  }

  dispose(): void {
    this.disposed = true;
    void this.ctx?.close();
    this.ctx = null;
  }
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

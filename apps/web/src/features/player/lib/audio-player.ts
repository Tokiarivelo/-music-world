import type {
  AudioBufferLike,
  AudioBufferSourceNodeLike,
  AudioClock,
  AudioContextLike,
} from '../interfaces/audio.interfaces';

/** The separated parts of a song, as the analysis names them. */
export const STEM_NAMES = ['drums', 'bass', 'vocals', 'other'] as const;
export type StemName = (typeof STEM_NAMES)[number];
export type StemBuffers = Partial<Record<StemName, AudioBufferLike>>;

export const MIN_RATE = 0.25;
export const MAX_RATE = 4;

/**
 * Plays one decoded song and is the audio clock of the world.
 *
 * `now() = playing ? offset + (ctx.currentTime - startedAtCtx) * rate : offset`, clamped to [0, duration].
 * `AudioBufferSourceNode`s are one-shot, so a new one is created on every play / seek / rate change while playing.
 */
export class AudioPlayer implements AudioClock {
  private sources: AudioBufferSourceNodeLike[] = [];
  private stems: StemBuffers = {};
  private silenced: ReadonlySet<StemName> = new Set();
  private startedAtCtx = 0;
  private offsetSec = 0;
  private currentRate = 1;
  private playing = false;
  private muted = false;
  private volumeLevel = 1;
  private gainNode: ReturnType<NonNullable<AudioContextLike['createGain']>> | null = null;

  constructor(
    private readonly ctx: AudioContextLike,
    private readonly buffer: AudioBufferLike,
  ) {}

  duration(): number {
    return this.buffer.duration;
  }

  now(): number {
    const raw = this.playing ? this.offsetSec + (this.ctx.currentTime - this.startedAtCtx) * this.currentRate : this.offsetSec;
    return clamp(raw, 0, this.duration());
  }

  /** True while the song is advancing (false once the end is reached). */
  isPlaying(): boolean {
    return this.playing && this.now() < this.duration();
  }

  rate(): number {
    return this.currentRate;
  }

  /** Starts or resumes; restarts from 0 when at the end. */
  play(): void {
    if (this.isPlaying()) return;
    const from = this.now() >= this.duration() ? 0 : this.now();
    this.startAt(from);
  }

  pause(): void {
    if (!this.playing) return;
    this.offsetSec = this.now();
    this.playing = false;
    this.releaseSource();
  }

  seek(sec: number): void {
    if (!Number.isFinite(sec)) throw new RangeError(`seek: not a finite time: ${sec}`);
    const target = clamp(sec, 0, this.duration());
    if (this.playing) this.startAt(target);
    else this.offsetSec = target;
  }

  setRate(rate: number): void {
    if (!Number.isFinite(rate) || rate < MIN_RATE || rate > MAX_RATE) {
      throw new RangeError(`setRate: rate must be in [${MIN_RATE}, ${MAX_RATE}], got ${rate}`);
    }
    if (this.playing) {
      this.offsetSec = this.now();
      this.startedAtCtx = this.ctx.currentTime;
      for (const source of this.sources) source.playbackRate.value = rate;
    }
    this.currentRate = rate;
  }

  /** Silences the song without touching its clock ("Play my edits" plays the synthesized score instead). */
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.gainNode) this.gainNode.gain.value = this.gain();
  }

  /** Master volume in [0, 1], kept across plays and seeks; muting stays separate. */
  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) throw new RangeError(`setVolume: not a finite volume: ${volume}`);
    this.volumeLevel = clamp(volume, 0, 1);
    if (this.gainNode) this.gainNode.gain.value = this.gain();
  }

  /** The separated stems of the song (kept for the life of the player: switching a part back on never reloads it). */
  setStems(stems: StemBuffers): void {
    this.stems = stems;
    if (this.silenced.size > 0 && this.playing) this.startAt(this.now());
  }

  /**
   * Parts of the song that are not played. With nothing silenced the original mix plays; otherwise the stems that are
   * kept are played together (needs `setStems`; until the stems are loaded the mix goes on).
   */
  setSilencedStems(silenced: ReadonlySet<StemName>): void {
    const same = silenced.size === this.silenced.size && [...silenced].every((s) => this.silenced.has(s));
    this.silenced = silenced;
    if (!same && this.playing) this.startAt(this.now());
  }

  private stemMode(): boolean {
    return this.silenced.size > 0 && STEM_NAMES.some((name) => this.stems[name] !== undefined);
  }

  volume(): number {
    return this.volumeLevel;
  }

  /** Stops and rewinds to 0. */
  stop(): void {
    this.playing = false;
    this.offsetSec = 0;
    this.releaseSource();
  }

  private startAt(offset: number): void {
    this.releaseSource();
    let out: unknown = this.ctx.destination;
    if (this.ctx.createGain) {
      this.gainNode?.disconnect();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.gain();
      this.gainNode.connect(this.ctx.destination);
      out = this.gainNode;
    }
    const buffers: AudioBufferLike[] = this.stemMode()
      ? STEM_NAMES.flatMap((name) => (this.silenced.has(name) || !this.stems[name] ? [] : [this.stems[name]]))
      : [this.buffer];
    for (const buffer of buffers) {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = this.currentRate;
      source.connect(out);
      source.start(0, offset);
      this.sources.push(source);
    }
    this.offsetSec = offset;
    this.startedAtCtx = this.ctx.currentTime;
    this.playing = true;
  }

  private gain(): number {
    return this.muted ? 0 : this.volumeLevel;
  }

  private releaseSource(): void {
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already ended: nothing to stop
      }
      source.disconnect();
    }
    this.sources = [];
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

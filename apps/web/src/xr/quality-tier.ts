/**
 * Render quality tier (15-render-quality requirement 2). `high`: sharp canvas (pixel ratio up to 2) and, in later
 * phases, shadows and post-process; `low`: light path for weak GPUs. The tier is chosen in this order: `?quality=`
 * (not stored), the stored user choice, a software renderer (`low`), then `high`; a one-time fps probe may downgrade
 * `high` to `low` once, never when the user chose the tier. View state of the page, never part of the world state.
 */

export type RenderQuality = 'high' | 'low';

/** `localStorage` key of the user's choice. */
export const RENDER_QUALITY_STORAGE_KEY = 'music-world.renderQuality';
/** Median fps under this during the probe downgrades `high` to `low`. */
export const AUTO_DOWNGRADE_FPS = 28;
/** Fewest frames the probe needs before judging. */
export const MIN_PROBE_SAMPLES = 20;
/** The probe measures at least this long (first frames compile shaders and upload geometry). */
export const MIN_PROBE_MS = 3000;
/** The probe gives up after this long: too few frames by then means too slow for `high`. */
export const MAX_PROBE_MS = 8000;

export type ProbeVerdict = 'measuring' | 'keep' | 'downgrade';

export interface QualityState {
  readonly quality: RenderQuality;
  /** True when the URL or the user picked the tier: the probe and the renderer check never override it. */
  readonly userChosen: boolean;
}

/** Tier named by a string, or null. */
export function parseQuality(value: string | null | undefined): RenderQuality | null {
  return value === 'high' || value === 'low' ? value : null;
}

/** Does a WebGL renderer string name a CPU rasterizer? */
export function isSoftwareRendererName(renderer: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render driver|mesa offscreen/i.test(renderer);
}

/** Starting tier from the URL override and the stored choice (pure). */
export function initialQuality(urlOverride: RenderQuality | null, stored: RenderQuality | null): QualityState {
  const chosen = urlOverride ?? stored;
  return { quality: chosen ?? 'high', userChosen: chosen !== null };
}

/** Median fps of the samples is under the threshold, with enough samples to judge. */
export function shouldAutoDowngrade(fpsSamples: readonly number[], threshold = AUTO_DOWNGRADE_FPS): boolean {
  if (fpsSamples.length < MIN_PROBE_SAMPLES) return false;
  const sorted = [...fpsSamples].sort((a, b) => a - b);
  return (sorted[Math.floor(sorted.length / 2)] ?? 0) < threshold;
}

/** What the fps probe does now (pure): keep measuring, keep `high`, or downgrade. */
export function probeVerdict(fpsSamples: readonly number[], elapsedMs: number, minWindowMs = MIN_PROBE_MS): ProbeVerdict {
  const enough = fpsSamples.length >= MIN_PROBE_SAMPLES;
  if (elapsedMs >= MAX_PROBE_MS && !enough) return 'downgrade';
  if (elapsedMs < minWindowMs || !enough) return 'measuring';
  return shouldAutoDowngrade(fpsSamples) ? 'downgrade' : 'keep';
}

type Listener = (state: QualityState) => void;

interface QualityEnv {
  readonly search: string;
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
}

function browserEnv(): QualityEnv {
  if (typeof window === 'undefined') return { search: '', storage: null };
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // Blocked storage (private mode, sandboxed frame): the choice lasts for the page only.
  }
  return { search: window.location.search, storage };
}

export class QualityStore {
  private current: QualityState | null = null;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly env: () => QualityEnv = browserEnv) {}

  get state(): QualityState {
    if (!this.current) {
      const { search, storage } = this.env();
      let stored: RenderQuality | null = null;
      try {
        stored = parseQuality(storage?.getItem(RENDER_QUALITY_STORAGE_KEY));
      } catch {
        stored = null;
      }
      this.current = initialQuality(parseQuality(new URLSearchParams(search).get('quality')), stored);
    }
    return this.current;
  }

  get quality(): RenderQuality {
    return this.state.quality;
  }

  /** The user picks a tier: stored, and never overridden by the probe. */
  choose(quality: RenderQuality): void {
    try {
      this.env().storage?.setItem(RENDER_QUALITY_STORAGE_KEY, quality);
    } catch {
      // Blocked storage: keep the choice for this page.
    }
    this.update({ quality, userChosen: true });
  }

  /** The renderer is a CPU rasterizer: start on `low` unless the user chose. */
  noteRenderer(name: string): void {
    if (isSoftwareRendererName(name)) this.autoDowngrade();
  }

  /** The probe found the device too slow: `low`, once, unless the user chose. */
  autoDowngrade(): void {
    const s = this.state;
    if (s.userChosen || s.quality === 'low') return;
    this.update({ quality: 'low', userChosen: false });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private update(next: QualityState): void {
    const prev = this.state;
    this.current = next;
    if (prev.quality === next.quality && prev.userChosen === next.userChosen) return;
    for (const listener of this.listeners) listener(next);
  }
}

export const qualityStore = new QualityStore();

/** Frames further apart than this (hidden tab, debugger, long load) are not samples: the probe restarts. */
export const PROBE_GAP_MS = 1000;

/**
 * One-time fps probe: feed it the time of each drawn frame; it answers `measuring` until it can judge. Elapsed time is
 * the sum of the frame gaps it kept, so a hidden tab never counts as a slow device.
 */
export class FpsProbe {
  private last: number | null = null;
  private elapsed = 0;
  private samples: number[] = [];

  frame(nowMs: number): ProbeVerdict {
    const prev = this.last;
    this.last = nowMs;
    if (prev === null) return 'measuring';
    const dt = nowMs - prev;
    if (!(dt > 0) || dt > PROBE_GAP_MS) {
      this.elapsed = 0;
      this.samples = [];
      return 'measuring';
    }
    this.elapsed += dt;
    this.samples.push(1000 / dt);
    return probeVerdict(this.samples, this.elapsed);
  }
}

/**
 * The camera of a miniature: it turns round the middle and zooms, nothing else (no pan, no picking). Pure state, so the
 * limits are testable without a canvas. Angles in radians, `distance` in plate metres.
 */
export interface OrbitLimits {
  readonly minDistance: number;
  readonly maxDistance: number;
  /** Highest and lowest look-down angle (0 = from straight above). The camera never goes under the ground. */
  readonly minPolar: number;
  readonly maxPolar: number;
}

export class OrbitState {
  azimuth = Math.PI / 5;
  polar = 0.95;
  distance: number;

  constructor(readonly limits: OrbitLimits, distance: number) {
    this.distance = this.clampDistance(distance);
  }

  private clampDistance(d: number): number {
    return Math.min(this.limits.maxDistance, Math.max(this.limits.minDistance, d));
  }

  /** Turn by a drag of `dx`, `dy` pixels over a canvas `height` pixels high (a full height is half a turn). */
  rotate(dx: number, dy: number, height: number): void {
    const k = Math.PI / Math.max(1, height);
    this.azimuth -= dx * k;
    this.polar = Math.min(this.limits.maxPolar, Math.max(this.limits.minPolar, this.polar - dy * k));
  }

  /** Turn by steps (keyboard, auto-turn). */
  turn(dAzimuth: number, dPolar = 0): void {
    this.azimuth += dAzimuth;
    this.polar = Math.min(this.limits.maxPolar, Math.max(this.limits.minPolar, this.polar + dPolar));
  }

  /** Multiply the distance (< 1 zooms in). */
  zoom(factor: number): void {
    this.distance = this.clampDistance(this.distance * factor);
  }

  /** Camera position round a target at `(0, ty, 0)`. */
  position(ty = 0): [number, number, number] {
    const s = Math.sin(this.polar);
    return [this.distance * s * Math.sin(this.azimuth), ty + this.distance * Math.cos(this.polar), this.distance * s * Math.cos(this.azimuth)];
  }
}

/** Limits for a miniature of this radius. */
export function limitsFor(radius: number): OrbitLimits {
  return { minDistance: radius * 0.45, maxDistance: radius * 4.5, minPolar: 0.12, maxPolar: 1.5 };
}

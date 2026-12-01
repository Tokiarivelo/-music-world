/** Flat-shaded, vertex-coloured geometry builder shared by the city ground and the transit models (viaducts, trains, cable cars). */
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

/** Colors of the ground follow the template: darker and tinted toward its terrain color in a night palette. */
export interface CityTone {
  readonly gain: number;
  readonly tint: Color;
  readonly tintAmount: number;
}

export const DAY_TONE: CityTone = { gain: 1, tint: new Color('#ffffff'), tintAmount: 0 };

export class Builder {
  readonly positions: number[] = [];
  private readonly scratch = new Color();

  constructor(private readonly tone: CityTone) {}

  readonly colors: number[] = [];
  /** Surface kind of the vertices being added (stone, planks, asphalt…): a procedural texture in the bridge shader. */
  kind = 0;
  readonly kinds: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, c: Color): number {
    const t = this.scratch.copy(c).multiplyScalar(this.tone.gain).lerp(this.tone.tint, this.tone.tintAmount);
    this.positions.push(x, y, z);
    this.colors.push(t.r, t.g, t.b);
    this.kinds.push(this.kind);
    return this.positions.length / 3 - 1;
  }

  /** Horizontal rectangle, facing up. */
  rect(x0: number, z0: number, x1: number, z1: number, y: number, c: Color): void {
    const a = this.vertex(x0, y, z0, c);
    const b = this.vertex(x0, y, z1, c);
    const d = this.vertex(x1, y, z1, c);
    const e = this.vertex(x1, y, z0, c);
    this.indices.push(a, b, d, a, d, e);
  }

  /** Vertical wall between two ground points, from `y0` to `y1`, double sided by construction. */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, c: Color): void {
    const a = this.vertex(x0, y0, z0, c);
    const b = this.vertex(x1, y0, z1, c);
    const d = this.vertex(x1, y1, z1, c);
    const e = this.vertex(x0, y1, z0, c);
    this.indices.push(a, b, d, a, d, e, a, d, b, a, e, d);
  }

  box(cx: number, cz: number, hx: number, hz: number, y0: number, y1: number, c: Color): void {
    this.rect(cx - hx, cz - hz, cx + hx, cz + hz, y1, c);
    this.wall(cx - hx, cz - hz, cx + hx, cz - hz, y0, y1, c);
    this.wall(cx - hx, cz + hz, cx + hx, cz + hz, y0, y1, c);
    this.wall(cx - hx, cz - hz, cx - hx, cz + hz, y0, y1, c);
    this.wall(cx + hx, cz - hz, cx + hx, cz + hz, y0, y1, c);
  }

  /** A quad through four 3D corners, double sided (a sloped deck piece or wall). */
  quad(p: ReadonlyArray<readonly [number, number, number]>, c: Color): void {
    const [a, b, d, e] = p.map(([x, y, z]) => this.vertex(x, y, z, c)) as [number, number, number, number];
    this.indices.push(a, b, d, a, d, e, a, d, b, a, e, d);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    if (this.kinds.some((k) => k !== 0)) geometry.setAttribute('aMat', new Float32BufferAttribute(this.kinds, 1));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}


/** A pyramid on a rectangle: four triangles, closed by nothing underneath (it stands on something). */
export function pyramid(b: Builder, cx: number, cz: number, hx: number, hz: number, y0: number, y1: number, c: Color): void {
  const apex = b.vertex(cx, y1, cz, c);
  const corners = [b.vertex(cx - hx, y0, cz - hz, c), b.vertex(cx + hx, y0, cz - hz, c), b.vertex(cx + hx, y0, cz + hz, c), b.vertex(cx - hx, y0, cz + hz, c)];
  for (let i = 0; i < 4; i += 1) {
    const p = corners[i]!;
    const q = corners[(i + 1) % 4]!;
    b.indices.push(p, q, apex, p, apex, q);
  }
}

/** A thin ribbon between two 3D points, `thick` high and wide, seen from every side (cables, hangers, rails). */
export function ribbon(b: Builder, p0: readonly [number, number, number], p1: readonly [number, number, number], thick: number, c: Color): void {
  b.quad([[p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], [p1[0], p1[1] + thick, p1[2]], [p0[0], p0[1] + thick, p0[2]]], c);
  b.quad([[p0[0] - thick / 2, p0[1] + thick / 2, p0[2]], [p1[0] - thick / 2, p1[1] + thick / 2, p1[2]], [p1[0] + thick / 2, p1[1] + thick / 2, p1[2]], [p0[0] + thick / 2, p0[1] + thick / 2, p0[2]]], c);
  b.quad([[p0[0], p0[1] + thick / 2, p0[2] - thick / 2], [p1[0], p1[1] + thick / 2, p1[2] - thick / 2], [p1[0], p1[1] + thick / 2, p1[2] + thick / 2], [p0[0], p0[1] + thick / 2, p0[2] + thick / 2]], c);
}

/** A box between two corners at any height (centre, half sizes, base and top), closed on all sides. */
export function slab(b: Builder, cx: number, cz: number, hx: number, hz: number, y0: number, y1: number, c: Color): void {
  b.box(cx, cz, hx, hz, y0, y1, c);
  b.rect(cx - hx, cz - hz, cx + hx, cz + hz, y0, c);
}

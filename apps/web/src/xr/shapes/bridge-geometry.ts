/**
 * Bridges (modelled from reference photographs of real ones, docs/reference/bridges: the Golden Gate Bridge, Tower
 * Bridge, the Pont Valentre of Cahors, a covered timber bridge). Each bridge is emitted in the order it is built:
 * foundations (abutments, piers, tower bases), then the deck from both banks toward the middle, then towers, cables,
 * walls, roofs and rails. The music lays the pieces one by one by revealing a growing part of the index buffer
 * (`engine/bridges.ts`), so the order here is the order on screen. One merged geometry, vertex colours.
 *
 * Styles: `arch` (concrete), `suspension` (Golden Gate: orange tapered towers with portal struts and X bracing, parabolic
 * main cables, suspenders, stiffening truss), `tower` (Tower Bridge: stone towers with turrets and Gothic windows, blue
 * high-level walkway, blue chains, bascule seam), `stone` (multi-arch masonry with cutwaters), `gothic` (the same with
 * fortified gate towers and battlements) and `timber` (covered bridge with a shingled roof, a window band, trestles).
 */
import { BufferGeometry, Color } from 'three';
import { BRIDGE_END_Y, BRIDGE_VSCALE, BRIDGE_WSCALE, bridgeDeckRaw, type Bridge, type BridgeSpec, type City } from '@/engine/city';
import { MAT } from './bridge-material';
import { Builder, DAY_TONE, pyramid, ribbon, slab, type CityTone } from './ground-builder';

type Point = readonly [number, number, number];

const ASPHALT = new Color('#43454e');
const DASH = new Color('#e8e4d0');
const CONCRETE = new Color('#b4b6bd');
const CONCRETE_DARK = new Color('#6c6f78');
const ORANGE = new Color('#c9381f'); // International Orange
const ORANGE_DARK = new Color('#8f2a20');
const CABLE = new Color('#d6523f');
const STONE_PALE = new Color('#cdbf9e'); // Portland stone, warm sand
const STONE_GREY = new Color('#a89f86');
const SLATE = new Color('#46505c');
const BLUE = new Color('#3f9fb8'); // the turquoise the bridge is painted
const BLUE_LIGHT = new Color('#e4eef0'); // its white
const WINDOW = new Color('#2b2e35');
const SANDSTONE = [new Color('#d8c7a3'), new Color('#cdbb95'), new Color('#dccdab')] as const;
const SANDSTONE_RING = new Color('#ece0c4');
const SHADOW = new Color('#8c836d');
const MOSS_ROOF = new Color('#56664f');
const COBBLE = [new Color('#8d867a'), new Color('#7f786d')] as const;
const DARK_STONE = [new Color('#9a948d'), new Color('#8c8680'), new Color('#a39d95')] as const;
const DARK_RING = new Color('#b4aea4');
const DARK_ROOF = new Color('#34413f');
const WOOD = new Color('#6b4a32');
const WOOD_DARK = new Color('#47301f');
const WOOD_LIGHT = new Color('#8a6342');
const PLANK = [new Color('#7a5638'), new Color('#6c4c33')] as const;
const SHINGLE = new Color('#3b322d');
const WATER_LEVEL = 0.0075;
const LAMP_POST = new Color('#2b2f36');
const LAMP_GLOW = new Color('#ffe6a8');
const THICK = 0.03;
const PARAPET = 0.045;

/** The kind of material (a procedural surface) of what is emitted next. */
const surface = (c: Ctx, kind: number): void => {
  c.b.kind = kind;
};
const boards = (c: Ctx): number => (c.br.axis === 'x' ? MAT.boardsX : MAT.boardsZ);
const shingles = (c: Ctx): number => (c.br.axis === 'x' ? MAT.shinglesX : MAT.shinglesZ);

/** Which pieces are left out of the merged mesh because a recipe stands in for them. */
export interface BridgeSkip {
  readonly lamps?: boolean;
  readonly towers?: boolean;
  readonly deck?: boolean;
}

interface Ctx {
  readonly b: Builder;
  readonly br: Bridge;
  readonly len: number;
  /** Proportions against the town (`bridgeSpecOf`). */
  readonly spec: BridgeSpec;
  /** Pieces the template draws itself as recipes (`bridgePieces`): not built into the merged mesh. */
  readonly skip: BridgeSkip;
  /** Half width of the roadway. */
  readonly w: number;
  at(u: number, off: number, y: number): Point;
  /** An axis-aligned block: along-street range, across-street range, heights. */
  box(u0: number, u1: number, o0: number, o1: number, y0: number, y1: number, c: Color): void;
  deck(u: number): number;
}

function context(b: Builder, br: Bridge, streetHalf: number, spec: BridgeSpec, skip: BridgeSkip): Ctx {
  const len = br.to - br.from;
  const w = streetHalf + 0.02;
  const alongX = br.axis === 'x';
  return {
    b,
    br,
    len,
    spec,
    skip,
    w,
    at: (u, off, y) => (alongX ? [u, y, br.at + off] : [br.at + off, y, u]),
    box: (u0, u1, o0, o1, y0, y1, c) => {
      const cu = (u0 + u1) / 2;
      const co = br.at + (o0 + o1) / 2;
      const hu = Math.abs(u1 - u0) / 2;
      const ho = Math.abs(o1 - o0) / 2;
      if (alongX) slab(b, cu, co, hu, ho, y0, y1, c);
      else slab(b, co, cu, ho, hu, y0, y1, c);
    },
    deck: (u) => bridgeDeckRaw(br, u),
  };
}

/** 0, n-1, 1, n-2 …: pieces are laid from both banks toward the middle. */
/**
 * Scales the pieces built since vertex `first` about a pivot (along the street `u`, across `off` from the street axis,
 * height `y`): the towers are modelled once, then stood up to the proportions of the real bridge.
 */
function enlarge(c: Ctx, first: number, u: number, off: number, y: number, ka: number, kc: number, kv: number): void {
  const pos = c.b.positions;
  const ia = c.br.axis === 'x' ? 0 : 2;
  const ic = c.br.axis === 'x' ? 2 : 0;
  const pc = c.br.at + off;
  for (let i = first; i < pos.length / 3; i += 1) {
    pos[i * 3 + ia] = u + (pos[i * 3 + ia]! - u) * ka;
    pos[i * 3 + ic] = pc + (pos[i * 3 + ic]! - pc) * kc;
    pos[i * 3 + 1] = y + (pos[i * 3 + 1]! - y) * kv;
  }
}

function converging(n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < Math.ceil(n / 2); i += 1) {
    out.push(i);
    if (n - 1 - i !== i) out.push(n - 1 - i);
  }
  return out;
}

function abutments(c: Ctx, color: Color): void {
  for (const u of [c.br.from, c.br.to]) {
    const dir = u === c.br.from ? 1 : -1;
    c.box(u + dir * 0.0, u + dir * 0.06, -c.w - 0.01, c.w + 0.01, 0, BRIDGE_END_Y + 0.012, color);
  }
}

/** The roadway and the slab under it, step by step; optional fascia colour and a rail kind. */
function slabDeck(c: Ctx, opts: { top: Color | readonly [Color, Color]; fascia: Color; soffit: Color; rail: 'parapet' | 'none'; railColor?: Color; centreLine?: boolean; thick?: number; road?: number; face?: number }): void {
  const road = opts.road ?? MAT.asphalt;
  const face = opts.face ?? MAT.plain;
  const steps = Math.max(10, Math.min(120, Math.ceil(c.len / 0.06)));
  const t = opts.thick ?? THICK;
  for (const k of converging(steps)) {
    const u0 = c.br.from + (c.len * k) / steps;
    const u1 = c.br.from + (c.len * (k + 1)) / steps;
    const y0 = c.deck(u0);
    const y1 = c.deck(u1);
    const top = Array.isArray(opts.top) ? (opts.top as readonly [Color, Color])[k % 2]! : (opts.top as Color);
    surface(c, road);
    c.b.quad([c.at(u0, -c.w, y0), c.at(u1, -c.w, y1), c.at(u1, c.w, y1), c.at(u0, c.w, y0)], top);
    surface(c, face);
    c.b.quad([c.at(u0, -c.w, y0 - t), c.at(u1, -c.w, y1 - t), c.at(u1, c.w, y1 - t), c.at(u0, c.w, y0 - t)], opts.soffit);
    if (opts.centreLine && k % 3 === 0 && k + 1 < steps) c.b.quad([c.at(u0, -0.008, y0 + 0.002), c.at(u1, -0.008, y1 + 0.002), c.at(u1, 0.008, y1 + 0.002), c.at(u0, 0.008, y0 + 0.002)], DASH);
    for (const side of [-1, 1]) {
      const off = side * c.w;
      c.b.quad([c.at(u0, off, y0 - t), c.at(u1, off, y1 - t), c.at(u1, off, y1), c.at(u0, off, y0)], opts.fascia);
      surface(c, opts.railColor ? MAT.steel : face);
      if (opts.rail === 'parapet') c.b.quad([c.at(u0, off, y0), c.at(u1, off, y1), c.at(u1, off, y1 + PARAPET), c.at(u0, off, y0 + PARAPET)], opts.railColor ?? CONCRETE);
    }
  }
}

/** A tower the road passes through: two legs, a lintel over the road and a chamber above, with arrow slits. */
function gateTower(c: Ctx, u: number, stones: readonly Color[], roof: Color, height: number, halfAlong = 0.04): void {
  surface(c, MAT.stone);
  const y0 = c.deck(u) - 0.03;
  const first = c.b.positions.length / 3;
  const outer = c.w + 0.045;
  for (const side of [-1, 1]) c.box(u - halfAlong, u + halfAlong, side * (c.w - 0.012) - (side > 0 ? 0 : 0.057), side * (c.w - 0.012) + (side > 0 ? 0.057 : 0), y0, y0 + height, stones[0]!); // a leg
  c.box(u - halfAlong, u + halfAlong, -c.w, c.w, y0 + 0.14, y0 + height, stones[1]!); // the lintel and the chamber above the road
  c.box(u - halfAlong - 0.006, u + halfAlong + 0.006, -outer - 0.006, outer + 0.006, y0 + height, y0 + height + 0.014, stones[2]!); // the machicolation course
  for (let i = -3; i <= 3; i += 1) for (const du of [-1, 1]) c.box(u + du * (halfAlong + 0.006) - 0.007, u + du * (halfAlong + 0.006) + 0.007, i * 0.028 - 0.008, i * 0.028 + 0.008, y0 + height + 0.014, y0 + height + 0.03, stones[0]!); // merlons
  const [cx, cz] = c.at(u, 0, 0).filter((_, i) => i !== 1) as [number, number];
  const hx = c.br.axis === 'x' ? halfAlong + 0.01 : outer + 0.01;
  const hz = c.br.axis === 'x' ? outer + 0.01 : halfAlong + 0.01;
  surface(c, shingles(c));
  pyramid(c.b, cx, cz, hx, hz, y0 + height + 0.014, y0 + height + 0.13, roof);
  surface(c, MAT.stone);
  for (const side of [-1, 1]) for (const du of [-1, 1]) {
    c.b.quad([c.at(u + du * (halfAlong + 0.001) + du * 0.0, side * (c.w + 0.02) - 0.004, y0 + height * 0.55), c.at(u + du * (halfAlong + 0.001), side * (c.w + 0.02) + 0.004, y0 + height * 0.55), c.at(u + du * (halfAlong + 0.001), side * (c.w + 0.02) + 0.004, y0 + height * 0.55 + 0.04), c.at(u + du * (halfAlong + 0.001), side * (c.w + 0.02) - 0.004, y0 + height * 0.55 + 0.04)], WINDOW); // slits
  }
  for (const du of [-1, 1]) c.b.quad([c.at(u + du * (halfAlong + 0.001), -0.012, y0 + 0.16), c.at(u + du * (halfAlong + 0.001), 0.012, y0 + 0.16), c.at(u + du * (halfAlong + 0.001), 0.012, y0 + 0.2), c.at(u + du * (halfAlong + 0.001), -0.012, y0 + 0.2)], WINDOW); // the window of the chamber
  enlarge(c, first, u, 0, y0, c.spec.gateAlong, 1, c.spec.gateUp); // sized against the houses of the town
}

/** Masonry bridge: semi-elliptical (stone) or pointed (gothic) arches, piers with cutwaters, a stone parapet, gate towers for gothic. */
function masonry(c: Ctx, gothic: boolean): void {
  const stones = gothic ? DARK_STONE : SANDSTONE;
  const ring = gothic ? DARK_RING : SANDSTONE_RING;
  const roof = gothic ? DARK_ROOF : MOSS_ROOF;
  const n = Math.max(2, Math.min(5, Math.round(c.len / 0.4)));
  const u0 = c.br.from + 0.04;
  const u1 = c.br.to - 0.04;
  const pw = 0.06;
  const pier = (k: number): number => u0 + ((u1 - u0) * k) / n;
  surface(c, MAT.stone);
  abutments(c, stones[1]!);
  for (let k = 1; k < n; k += 1) {
    const p = pier(k);
    const top = c.deck(p);
    c.box(p - pw / 2, p + pw / 2, -c.w, c.w, 0.003, top - 0.005, stones[k % 3]!);
    for (const side of [-1, 1]) {
      const off = side * c.w;
      const tip = side * (c.w + 0.05);
      c.b.quad([c.at(p - pw / 2, off, 0.003), c.at(p, tip, 0.003), c.at(p, tip, 0.03), c.at(p - pw / 2, off, 0.05)], stones[(k + 1) % 3]!);
      c.b.quad([c.at(p + pw / 2, off, 0.003), c.at(p, tip, 0.003), c.at(p, tip, 0.03), c.at(p + pw / 2, off, 0.05)], stones[(k + 2) % 3]!);
      c.b.quad([c.at(p - pw / 2, off, 0.05), c.at(p, tip, 0.03), c.at(p + pw / 2, off, 0.05), c.at(p, off, 0.052)], stones[k % 3]!);
    }
  }
  const spans = Array.from({ length: n }, (_, k) => k);
  for (const k of converging(n).map((i) => spans[i]!)) {
    const a = pier(k) + (k === 0 ? 0 : pw / 2);
    const bEnd = pier(k + 1) - (k === n - 1 ? 0 : pw / 2);
    const cu = (a + bEnd) / 2;
    const r = (bEnd - a) / 2;
    const crown = c.deck(cu) - THICK;
    const h = Math.max(0.02, crown - WATER_LEVEL);
    const intrados = (u: number): number => {
      const x = Math.min(1, Math.abs((u - cu) / r));
      return WATER_LEVEL + h * (gothic ? Math.max(0, 1 - Math.pow(x, 1.4)) : Math.sqrt(Math.max(0, 1 - x * x)));
    };
    const m = 8;
    for (let i = 0; i < m; i += 1) {
      const ua = a + ((bEnd - a) * i) / m;
      const ub = a + ((bEnd - a) * (i + 1)) / m;
      const ya = intrados(ua);
      const yb = intrados(ub);
      const da = c.deck(ua);
      const db = c.deck(ub);
      c.b.quad([c.at(ua, -c.w, ya), c.at(ub, -c.w, yb), c.at(ub, c.w, yb), c.at(ua, c.w, ya)], SHADOW); // intrados
      for (const side of [-1, 1]) {
        const off = side * c.w;
        c.b.quad([c.at(ua, off, ya), c.at(ub, off, yb), c.at(ub, off, db), c.at(ua, off, da)], stones[(k + i) % 3]!); // spandrel wall
        c.b.quad([c.at(ua, off * 1.012, ya), c.at(ub, off * 1.012, yb), c.at(ub, off * 1.012, yb + 0.014), c.at(ua, off * 1.012, ya + 0.014)], ring); // the arch ring
      }
    }
  }
  // the roadway: cobbles, then the parapet with its coping (battlements for gothic)
  const steps = Math.max(10, Math.ceil(c.len / 0.06));
  for (const k of converging(steps)) {
    const ua = c.br.from + (c.len * k) / steps;
    const ub = c.br.from + (c.len * (k + 1)) / steps;
    const ya = c.deck(ua);
    const yb = c.deck(ub);
    surface(c, MAT.cobble);
    c.b.quad([c.at(ua, -c.w, ya), c.at(ub, -c.w, yb), c.at(ub, c.w, yb), c.at(ua, c.w, ya)], COBBLE[k % 2]!);
    surface(c, MAT.stone);
    for (const side of [-1, 1]) {
      const o = side * c.w;
      c.b.quad([c.at(ua, o * 1.012, ya), c.at(ub, o * 1.012, yb), c.at(ub, o * 1.012, yb + PARAPET), c.at(ua, o * 1.012, ya + PARAPET)], stones[k % 3]!);
      c.b.quad([c.at(ua, o * 0.93, ya), c.at(ub, o * 0.93, yb), c.at(ub, o * 0.93, yb + PARAPET), c.at(ua, o * 0.93, ya + PARAPET)], stones[(k + 1) % 3]!);
      c.b.quad([c.at(ua, o * 1.012, ya + PARAPET), c.at(ub, o * 1.012, yb + PARAPET), c.at(ub, o * 0.93, yb + PARAPET), c.at(ua, o * 0.93, ya + PARAPET)], ring); // coping
      if (gothic && k % 2 === 0) c.box((ua + ub) / 2 - 0.012, (ua + ub) / 2 + 0.012, o * 0.95 - 0.006, o * 0.95 + 0.006, ya + PARAPET, ya + PARAPET + 0.026, stones[k % 3]!); // merlons
    }
  }
  if (gothic) {
    gateTower(c, c.br.from + 0.075, stones, roof, 0.26);
    gateTower(c, c.br.to - 0.075, stones, roof, 0.26);
    if (n >= 3) gateTower(c, pier(Math.floor(n / 2)), stones, roof, 0.3);
  } else {
    for (const u of [c.br.from + 0.02, c.br.to - 0.02]) for (const side of [-1, 1]) c.box(u - 0.016, u + 0.016, side * (c.w + 0.004) - 0.016, side * (c.w + 0.004) + 0.016, c.deck(u), c.deck(u) + PARAPET + 0.025, ring); // end posts
  }
}

/** Covered timber bridge: stone abutments, trestles, planked deck, board walls with a window band, shingled roof, open portals. */
function timber(c: Ctx): void {
  surface(c, MAT.stone);
  abutments(c, STONE_GREY);
  surface(c, boards(c));
  for (const f of [1 / 3, 2 / 3]) {
    const u = c.br.from + c.len * f;
    for (const side of [-1, 1]) {
      c.box(u - 0.009, u + 0.009, side * (c.w - 0.03) - 0.009, side * (c.w - 0.03) + 0.009, 0.003, c.deck(u) - 0.03, WOOD_DARK); // trestle posts
      ribbon(c.b, c.at(u - 0.05, side * (c.w - 0.03), 0.004), c.at(u, side * (c.w - 0.03), c.deck(u) - 0.05), 0.007, WOOD); // braces
      ribbon(c.b, c.at(u + 0.05, side * (c.w - 0.03), 0.004), c.at(u, side * (c.w - 0.03), c.deck(u) - 0.05), 0.007, WOOD);
    }
    c.box(u - 0.012, u + 0.012, -c.w, c.w, c.deck(u) - 0.04, c.deck(u) - 0.028, WOOD); // the cross beam
  }
  slabDeck(c, { top: PLANK, fascia: WOOD_DARK, soffit: WOOD_DARK, rail: 'none', thick: 0.026, road: boards(c), face: boards(c) });
  const bays = Math.max(6, Math.round(c.len / 0.11));
  const wall = 0.115;
  const eave = c.w + 0.03;
  for (const k of converging(bays)) {
    const ua = c.br.from + (c.len * k) / bays;
    const ub = c.br.from + (c.len * (k + 1)) / bays;
    const ya = c.deck(ua);
    const yb = c.deck(ub);
    const mid = (ua + ub) / 2;
    for (const side of [-1, 1]) {
      const o = side * (c.w + 0.006);
      c.b.quad([c.at(ua, o, ya), c.at(ub, o, yb), c.at(ub, o, yb + 0.04), c.at(ua, o, ya + 0.04)], WOOD); // lower boards
      c.b.quad([c.at(ua, o, ya + 0.088), c.at(ub, o, yb + 0.088), c.at(ub, o, yb + wall), c.at(ua, o, ya + wall)], WOOD); // upper boards
      c.box(ua - 0.007, ua + 0.007, o - 0.006, o + 0.006, ya + 0.04, ya + 0.088, WOOD_DARK); // window post
      c.box(mid - 0.026, mid + 0.026, o - 0.004 + side * 0.006, o + 0.004 + side * 0.006, ya + 0.026, ya + 0.04, WOOD_LIGHT); // flower box under the window
    }
    for (const side of [-1, 1]) {
      const ra = c.at(ua, side * eave, ya + wall - 0.004);
      const rb = c.at(ub, side * eave, yb + wall - 0.004);
      const ta = c.at(ua, 0, ya + wall + 0.05);
      const tb = c.at(ub, 0, yb + wall + 0.05);
      surface(c, shingles(c));
      c.b.quad([ra, rb, tb, ta], k % 2 === 0 ? SHINGLE : WOOD_DARK); // the roof
      surface(c, boards(c));
    }
    ribbon(c.b, c.at(ua, 0, ya + wall + 0.05), c.at(ub, 0, yb + wall + 0.05), 0.008, WOOD_LIGHT); // ridge cap
  }
  for (const u of [c.br.from + 0.004, c.br.to - 0.004]) { // the open portals
    const y = c.deck(u);
    for (const side of [-1, 1]) c.box(u - 0.009, u + 0.009, side * (c.w + 0.006) - 0.012, side * (c.w + 0.006) + 0.012, y, y + wall, WOOD_LIGHT);
    c.box(u - 0.009, u + 0.009, -c.w - 0.018, c.w + 0.018, y + 0.088, y + wall, WOOD_LIGHT); // header
    const l = c.at(u, -eave, y + wall);
    const r = c.at(u, eave, y + wall);
    const peak = c.at(u, 0, y + wall + 0.05);
    c.b.quad([l, r, peak, peak], WOOD); // the gable (a triangle)
  }
}

/** The Golden Gate: tapered orange towers with portal struts and X bracing, parabolic cables, suspenders, stiffening truss. */
function suspension(c: Ctx): void {
  const uA = c.br.from + c.len * 0.2;
  const uB = c.br.to - c.len * 0.2;
  const top = 0.34;
  // Real proportions (Golden Gate: towers 160 m over the deck, 1280 m between them, cables sagging 1/9 of the span): the towers are stood up and thickened.
  const TOWER_UP = c.spec.pylonUp;
  const TOWER_WIDE = c.spec.pylonWide;
  const TRUSS = c.spec.truss; // the stiffening truss under the deck is as deep as a real one (7.6 m under a 27 m roadway)
  surface(c, MAT.stone);
  abutments(c, CONCRETE_DARK);
  surface(c, MAT.steel);
  for (const u of [uA, uB]) c.box(u - 0.04, u + 0.04, -c.w - 0.04, c.w + 0.04, 0.003, c.deck(u) - 0.02, CONCRETE_DARK); // tower piers in the water
  const leg = (u: number, side: number, f0: number, f1: number, half: number): void => {
    const y = c.deck(u);
    c.box(u - half, u + half, side * (c.w + 0.02) - half, side * (c.w + 0.02) + half, y + top * f0, y + top * f1, ORANGE);
  };
  for (const u of c.skip.towers ? [] : [uA, uB]) {
    const first = c.b.positions.length / 3;
    for (const side of [-1, 1]) {
      leg(u, side, -0.06, 0.3, 0.026);
      leg(u, side, 0.3, 0.62, 0.022);
      leg(u, side, 0.62, 1, 0.017);
    }
    const levels = [0.18, 0.4, 0.62, 0.84, 0.99];
    levels.forEach((f, i) => {
      const y = c.deck(u) + top * f;
      c.box(u - 0.014, u + 0.014, -c.w - 0.02, c.w + 0.02, y - 0.008, y + 0.008, ORANGE_DARK); // portal strut
      if (i + 1 < levels.length) {
        const y2 = c.deck(u) + top * levels[i + 1]!;
        for (const du of [-0.016, 0.016]) { // X bracing between two struts
          ribbon(c.b, c.at(u + du, -c.w - 0.02, y), c.at(u + du, c.w + 0.02, y2), 0.006, ORANGE_DARK);
          ribbon(c.b, c.at(u + du, c.w + 0.02, y), c.at(u + du, -c.w - 0.02, y2), 0.006, ORANGE_DARK);
        }
      }
    });
    for (const side of [-1, 1]) c.box(u - 0.022, u + 0.022, side * (c.w + 0.02) - 0.022, side * (c.w + 0.02) + 0.022, c.deck(u) + top, c.deck(u) + top + 0.012, ORANGE_DARK); // cap that carries the cable
    enlarge(c, first, u, 0, c.deck(u), TOWER_WIDE, 1, TOWER_UP);
  }
  // deck with its stiffening truss: a girder under each edge with zigzag diagonals
  slabDeck(c, { top: ASPHALT, fascia: ORANGE_DARK, soffit: CONCRETE_DARK, rail: 'parapet', railColor: ORANGE, centreLine: true, road: MAT.asphalt, face: MAT.steel });
  surface(c, MAT.steel);
  const bays = Math.min(100, Math.ceil(c.len / 0.25));
  for (const k of converging(bays)) {
    const ua = c.br.from + (c.len * k) / bays;
    const ub = c.br.from + (c.len * (k + 1)) / bays;
    for (const side of [-1, 1]) {
      const o = side * c.w;
      const ya = c.deck(ua) - THICK;
      const yb = c.deck(ub) - THICK;
      ribbon(c.b, c.at(ua, o, ya - TRUSS), c.at(ub, o, yb), 0.012, ORANGE_DARK);
      ribbon(c.b, c.at(ub, o, yb - TRUSS), c.at(ua, o, ya), 0.012, ORANGE_DARK);
      ribbon(c.b, c.at(ua, o, ya - TRUSS), c.at(ub, o, yb - TRUSS), 0.016, ORANGE); // the lower chord
      ribbon(c.b, c.at(ua, o, ya), c.at(ub, o, yb), 0.016, ORANGE); // the upper chord
    }
  }
  // the main cables: parabolas between the tower tops, shallow ones to the banks, suspenders every few centimetres
  const sag = 0.34;
  for (const side of [-1, 1]) {
    const off = side * (c.w + 0.02);
    const topA = c.deck(uA) + (top + 0.012) * TOWER_UP;
    const topB = c.deck(uB) + (top + 0.012) * TOWER_UP;
    let prev: Point | null = null;
    const steps = 30;
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      const u = uA + (uB - uA) * f;
      const y = topA + (topB - topA) * f - sag * 4 * f * (1 - f);
      const p = c.at(u, off, y);
      if (prev) ribbon(c.b, prev, p, 0.009, CABLE);
      if (i > 0 && i < steps) ribbon(c.b, c.at(u, off, c.deck(u) + PARAPET), c.at(u, off, y), 0.004, CABLE);
      prev = p;
    }
    for (const [uTower, uBank, yTop] of [[uA, c.br.from, topA], [uB, c.br.to, topB]] as const) {
      let q: Point = c.at(uTower, off, yTop);
      const n = 10;
      for (let i = 1; i <= n; i += 1) {
        const f = i / n;
        const u = uTower + (uBank - uTower) * f;
        const y = yTop + (c.deck(uBank) + 0.05 - yTop) * f - 0.02 * 4 * f * (1 - f);
        const p = c.at(u, off, y);
        ribbon(c.b, q, p, 0.009, CABLE);
        if (i < n && i % 2 === 0) ribbon(c.b, c.at(u, off, c.deck(u) + PARAPET), c.at(u, off, y), 0.004, CABLE);
        q = p;
      }
    }
  }
}

/** Tower Bridge: stone towers with turrets and Gothic windows, a blue high-level walkway, blue chains, a bascule seam. */
function towerBridge(c: Ctx): void {
  const uA = c.br.from + c.len * 0.3;
  const uB = c.br.to - c.len * 0.3;
  const top = 0.28;
  // Real proportions (Tower Bridge: towers 65 m tall and about 20 m wide, 61 m between them): massive towers, close together.
  const KA = c.spec.towerAlong;
  const KC = c.spec.towerAcross;
  const KV = c.spec.towerUp;
  surface(c, MAT.stone);
  abutments(c, STONE_GREY);
  for (const u of [uA, uB]) c.box(u - 0.07 * KA, u + 0.07 * KA, -c.w - 0.2, c.w + 0.2, 0.003, c.deck(u) - 0.02, STONE_GREY); // the piers
  slabDeck(c, { top: ASPHALT, fascia: STONE_GREY, soffit: CONCRETE_DARK, rail: 'parapet', railColor: BLUE_LIGHT, centreLine: true, road: MAT.asphalt, face: MAT.stone });
  surface(c, MAT.stone);
  const mid = (c.br.from + c.br.to) / 2;
  const ym = c.deck(mid) + 0.003;
  c.b.quad([c.at(mid - 0.012, -c.w, ym), c.at(mid + 0.012, -c.w, ym), c.at(mid + 0.012, c.w, ym), c.at(mid - 0.012, c.w, ym)], WINDOW); // where the two leaves meet
  for (const u of [uA, uB]) {
    const y = c.deck(u);
    for (const side of [-1, 1]) {
      const o = side * (c.w + 0.015);
      const first = c.b.positions.length / 3;
      c.box(u - 0.055, u + 0.055, o - 0.04, o + 0.04, y - 0.02, y + top, STONE_PALE); // a leg of the tower, the road passes between the two
      c.box(u - 0.062, u + 0.062, o - 0.047, o + 0.047, y + top * 0.5, y + top * 0.53, STONE_GREY); // a stone course
      c.box(u - 0.062, u + 0.062, o - 0.047, o + 0.047, y + top, y + top + 0.012, STONE_GREY); // the parapet
      for (const [du, doff] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const [tx, tz] = c.at(u + du * 0.05, o + doff * 0.036, 0).filter((_, i) => i !== 1) as [number, number];
        c.box(u + du * 0.05 - 0.009, u + du * 0.05 + 0.009, o + doff * 0.036 - 0.009, o + doff * 0.036 + 0.009, y + top, y + top + 0.06, STONE_PALE); // corner turret
        pyramid(c.b, tx, tz, 0.013, 0.013, y + top + 0.06, y + top + 0.115, SLATE);
      }
      const [px, pz] = c.at(u, o, 0).filter((_, i) => i !== 1) as [number, number];
      pyramid(c.b, px, pz, c.br.axis === 'x' ? 0.05 : 0.036, c.br.axis === 'x' ? 0.036 : 0.05, y + top + 0.012, y + top + 0.17, SLATE); // the steep roof
      for (const du of [-1, 1]) for (const row of [0.2, 0.36, 0.7, 0.83]) { // Gothic windows
        c.b.quad([c.at(u + du * 0.0551, o - 0.011, y + top * row), c.at(u + du * 0.0551, o + 0.011, y + top * row), c.at(u + du * 0.0551, o + 0.011, y + top * row + 0.034), c.at(u + du * 0.0551, o - 0.011, y + top * row + 0.034)], WINDOW);
      }
      enlarge(c, first, u, o - side * 0.047, y, KA, KC, KV); // stand the tower up from its inner foot, outward
    }
    c.box(u - 0.055 * KA, u + 0.055 * KA, -c.w - 0.015, c.w + 0.015, y + top * KV * 0.4, y + top * KV * 0.46, STONE_GREY); // the lintel across the road
  }
  surface(c, MAT.steel);
  const walk = c.deck(uA) + top * KV * 0.9;
  c.box(uA, uB, -c.w + 0.005, c.w - 0.005, walk, walk + 0.012, BLUE); // the high-level walkway
  for (const side of [-1, 1]) {
    const o = side * (c.w - 0.005);
    ribbon(c.b, c.at(uA, o, walk + 0.04), c.at(uB, o, walk + 0.04), 0.006, BLUE_LIGHT);
    const bays = 10;
    for (let i = 0; i < bays; i += 1) {
      const ua = uA + ((uB - uA) * i) / bays;
      const ub = uA + ((uB - uA) * (i + 1)) / bays;
      ribbon(c.b, c.at(ua, o, walk + 0.012), c.at(ub, o, walk + 0.04), 0.004, BLUE); // lattice
      ribbon(c.b, c.at(ub, o, walk + 0.012), c.at(ua, o, walk + 0.04), 0.004, BLUE);
    }
  }
  // blue suspension chains: a hanging curve from each tower top toward its bank, with hangers
  for (const side of [-1, 1]) {
    const o = side * (c.w + 0.015);
    for (const [uTower, uBank] of [[uA, c.br.from + 0.02], [uB, c.br.to - 0.02]] as const) {
      const yTop = c.deck(uTower) + top * KV;
      let q: Point = c.at(uTower, o, yTop);
      const n = 10;
      for (let i = 1; i <= n; i += 1) {
        const f = i / n;
        const u = uTower + (uBank - uTower) * f;
        const y = yTop + (c.deck(uBank) + 0.07 - yTop) * f - 0.05 * 4 * f * (1 - f);
        const p = c.at(u, o, y);
        ribbon(c.b, q, p, 0.01, BLUE);
        if (i < n) ribbon(c.b, c.at(u, o, c.deck(u) + PARAPET), c.at(u, o, y), 0.004, BLUE_LIGHT);
        q = p;
      }
    }
  }
}

/** Where the street lamps of a bridge stand: both edges of the roadway, the arm pointing to the road. */
function lampSpots(c: Ctx): Array<{ u: number; o: number; side: number; y: number }> {
  const n = Math.max(2, Math.round(c.len / 0.3));
  const out: Array<{ u: number; o: number; side: number; y: number }> = [];
  for (let i = 0; i <= n; i += 1) {
    const u = c.br.from + 0.05 + ((c.len - 0.1) * i) / n;
    for (const side of [-1, 1]) out.push({ u, o: side * (c.w - 0.014), side, y: c.deck(u) });
  }
  return out;
}

/** Street lamps along both edges of the roadway: a post, an arm and a warm lantern. */
function lamps(c: Ctx): void {
  surface(c, MAT.steel);
  for (const { u, o, side, y } of lampSpots(c)) {
    c.box(u - 0.003, u + 0.003, o - 0.003, o + 0.003, y, y + 0.1, LAMP_POST);
    c.box(u - 0.003, u + 0.003, o - side * 0.014, o, y + 0.095, y + 0.1, LAMP_POST);
    c.box(u - 0.008, u + 0.008, o - side * 0.022 - 0.008, o - side * 0.022 + 0.008, y + 0.085, y + 0.097, LAMP_GLOW);
  }
}

/** One instance of a bridge piece drawn from a recipe (a unit footprint on the ground, height 1): where, how it turns, how big. */
export interface BridgePiece {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Turn about the vertical axis so the piece's x runs along the bridge (plus a half turn for the far side). */
  readonly yaw: number;
  /** Slope of the deck under the piece. */
  readonly pitch: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

export interface BridgePieces {
  readonly lamps: BridgePiece[];
  readonly towers: BridgePiece[];
  readonly deck: BridgePiece[];
}

/** Positions of the pieces as drawn: taller and wider than modelled, like the merged mesh (`BRIDGE_VSCALE`, `BRIDGE_WSCALE`). */
function piece(c: Ctx, u: number, off: number, y: number, along: number, up: number, across: number, extra: { pitch?: number; turn?: number } = {}): BridgePiece {
  const [x, , z] = c.at(u, off * BRIDGE_WSCALE, 0);
  return {
    x,
    y: BRIDGE_END_Y + (y - BRIDGE_END_Y) * BRIDGE_VSCALE,
    z,
    yaw: (c.br.axis === 'x' ? 0 : -Math.PI / 2) + (extra.turn ?? 0),
    pitch: extra.pitch ?? 0,
    sx: along,
    sy: up * BRIDGE_VSCALE,
    sz: across * BRIDGE_WSCALE,
  };
}

/**
 * The instances a template's own recipes (`bridge_lamp`, `bridge_tower`, `bridge_deck`) are drawn at, bridge by bridge in the
 * order they are built. Lamps stand on every bridge but the timber one, towers on suspension bridges, deck segments on plain ones.
 */
export function bridgePieces(city: City): BridgePieces {
  const out: BridgePieces = { lamps: [], towers: [], deck: [] };
  for (const bridge of orderedBridges(city)) {
    const c = context(new Builder(DAY_TONE), bridge, bridge.axis === 'x' ? city.streetHalf : city.avenueHalf, city.bridgeSpec, {});
    if (bridge.style !== 'timber') {
      for (const { u, o, side, y } of lampSpots(c)) out.lamps.push(piece(c, u, o, y, 0.016, 0.1, 0.03, { turn: side > 0 ? Math.PI : 0 }));
    }
    if (bridge.style === 'suspension') {
      const top = 0.34;
      const up = c.spec.pylonUp;
      for (const u of [bridge.from + c.len * 0.2, bridge.to - c.len * 0.2]) {
        const y = c.deck(u);
        out.towers.push(piece(c, u, 0, y - 0.06 * top * up, 0.056 * c.spec.pylonWide, (1.06 * top + 0.012) * up, 2 * (c.w + 0.02 + 0.026)));
      }
    }
    if (!['suspension', 'tower', 'stone', 'gothic', 'timber'].includes(bridge.style)) {
      const steps = Math.max(10, Math.min(120, Math.ceil(c.len / 0.06)));
      for (const k of converging(steps)) {
        const u0 = c.br.from + (c.len * k) / steps;
        const u1 = c.br.from + (c.len * (k + 1)) / steps;
        const y0 = c.deck(u0);
        const y1 = c.deck(u1);
        const run = Math.hypot(u1 - u0, (y1 - y0) * BRIDGE_VSCALE);
        out.deck.push({ ...piece(c, (u0 + u1) / 2, 0, (y0 + y1) / 2 - THICK, run, THICK + PARAPET, 2 * c.w), pitch: Math.atan2((y1 - y0) * BRIDGE_VSCALE, u1 - u0) });
      }
    }
  }
  return out;
}

function orderedBridges(city: City): Bridge[] {
  const mid = (p: Bridge): number => Math.hypot(p.axis === 'x' ? (p.from + p.to) / 2 : p.at, p.axis === 'x' ? p.at : (p.from + p.to) / 2);
  return [...city.bridges].filter((br) => !br.closed).sort((p, q) => mid(p) - mid(q));
}

/** All bridges of a city in one geometry, in the order they are built: the first bridge's pieces come before the second's. */
export function buildBridgeGeometry(city: City, tone: CityTone = DAY_TONE, skip: BridgeSkip = {}): BufferGeometry {
  const b = new Builder(tone);
  const ordered = orderedBridges(city);
  for (const bridge of ordered) {
    const c = context(b, bridge, bridge.axis === 'x' ? city.streetHalf : city.avenueHalf, city.bridgeSpec, skip);
    const first = b.positions.length / 3;
    switch (bridge.style) {
      case 'suspension':
        suspension(c);
        break;
      case 'tower':
        towerBridge(c);
        break;
      case 'stone':
        masonry(c, false);
        break;
      case 'gothic':
        masonry(c, true);
        break;
      case 'timber':
        timber(c);
        break;
      default:
        surface(c, MAT.plain);
        abutments(c, CONCRETE_DARK);
        if (!skip.deck) slabDeck(c, { top: ASPHALT, fascia: CONCRETE_DARK, soffit: CONCRETE_DARK, rail: 'parapet', centreLine: true });
    }
    if (bridge.style !== 'timber' && !skip.lamps) lamps(c);
    // drawn taller and wider than modelled, about the ends of the deck and the street axis
    for (let i = first; i < b.positions.length / 3; i += 1) {
      b.positions[i * 3 + 1] = BRIDGE_END_Y + (b.positions[i * 3 + 1]! - BRIDGE_END_Y) * BRIDGE_VSCALE;
      const k = bridge.axis === 'x' ? i * 3 + 2 : i * 3;
      b.positions[k] = bridge.at + (b.positions[k]! - bridge.at) * BRIDGE_WSCALE;
    }
  }
  return b.geometry();
}

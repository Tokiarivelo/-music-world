/**
 * Landmark bridges of a city: the red suspension bridge (Golden Gate: two tall orange towers with cross braces, main
 * cables hung between and back to the banks, vertical hangers) and the twin-tower bascule bridge (Tower Bridge: two
 * stone towers with pointed turrets, a blue high-level walkway, blue side chains, a seam where the leaves meet).
 * They draw on top of the deck that `city-geometry.ts` already lays (its height follows `bridgeDeckY`).
 */
import { Color } from 'three';
import { bridgeDeckY, STREET_HALF, type Bridge } from '@/engine/city';
import { Builder, pyramid, ribbon, slab } from './ground-builder';

const ORANGE = new Color('#c0392b');
const ORANGE_DARK = new Color('#8f2a20');
const CABLE = new Color('#d6523f');
const STONE = new Color('#cfc7b4');
const STONE_DARK = new Color('#9d9582');
const ROOF = new Color('#46505c');
const STEEL_BLUE = new Color('#3a6ea5');
const STEEL_LIGHT = new Color('#6f9bd1');
const SEAM = new Color('#2b2e35');

type Point = readonly [number, number, number];

/** A point of the bridge: along-street `u`, across-street `off`, height `y`, in plate coordinates. */
function pointer(bridge: Bridge): (u: number, off: number, y: number) => Point {
  return (u, off, y) => (bridge.axis === 'x' ? [u, y, bridge.at + off] : [bridge.at + off, y, u]);
}

/** The base plan of a tower at `u`: half sizes along and across the street, in plate x / z. */
function towerBox(bridge: Bridge, u: number, off: number, halfAlong: number, halfAcross: number): [number, number, number, number] {
  return bridge.axis === 'x' ? [u, bridge.at + off, halfAlong, halfAcross] : [bridge.at + off, u, halfAcross, halfAlong];
}

export function suspensionDecor(b: Builder, bridge: Bridge): void {
  const len = bridge.to - bridge.from;
  const at = pointer(bridge);
  const w = STREET_HALF + 0.05;
  const uA = bridge.from + len * 0.2;
  const uB = bridge.to - len * 0.2;
  const top = 0.3; // tower height above the deck
  for (const u of [uA, uB]) {
    const deck = bridgeDeckY(bridge, u);
    for (const side of [-1, 1]) {
      const [cx, cz, hx, hz] = towerBox(bridge, u, side * w, 0.022, 0.022);
      slab(b, cx, cz, hx, hz, deck - 0.02, deck + top, ORANGE);
      const [tx, tz, thx, thz] = towerBox(bridge, u, side * w, 0.03, 0.03);
      slab(b, tx, tz, thx, thz, deck + top, deck + top + 0.012, ORANGE_DARK); // cap
    }
    for (const k of [0.35, 0.65, 0.95]) {
      const y = deck + top * k;
      const [cx, cz, hx, hz] = towerBox(bridge, u, 0, 0.014, w - 0.012);
      slab(b, cx, cz, hx, hz, y, y + 0.014, ORANGE_DARK); // cross brace between the two legs
    }
  }
  const sag = 0.17; // the main cable dips this far below the tower tops, mid-span
  for (const side of [-1, 1]) {
    const off = side * w;
    const topA = bridgeDeckY(bridge, uA) + top + 0.012;
    const topB = bridgeDeckY(bridge, uB) + top + 0.012;
    let prev: Point | null = null;
    const steps = 26;
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      const u = uA + (uB - uA) * f;
      const y = topA + (topB - topA) * f - sag * Math.sin(Math.PI * f);
      const p = at(u, off, y);
      if (prev) ribbon(b, prev, p, 0.009, CABLE);
      // hangers: a thin vertical rope from the cable down to the deck, every few steps
      if (i % 2 === 0 && i > 0 && i < steps) ribbon(b, at(u, off, bridgeDeckY(bridge, u) + 0.05), at(u, off, y), 0.004, CABLE);
      prev = p;
    }
    // back stays: the cable runs on from each tower top down to the bank
    ribbon(b, at(uA, off, topA), at(bridge.from, off, bridgeDeckY(bridge, bridge.from) + 0.05), 0.009, CABLE);
    ribbon(b, at(uB, off, topB), at(bridge.to, off, bridgeDeckY(bridge, bridge.to) + 0.05), 0.009, CABLE);
  }
}

export function towerBridgeDecor(b: Builder, bridge: Bridge): void {
  const len = bridge.to - bridge.from;
  const at = pointer(bridge);
  const w = STREET_HALF + 0.05;
  const uA = bridge.from + len * 0.24;
  const uB = bridge.to - len * 0.24;
  const top = 0.28;
  for (const u of [uA, uB]) {
    const deck = bridgeDeckY(bridge, u);
    for (const side of [-1, 1]) {
      const off = side * (w + 0.015);
      const [cx, cz, hx, hz] = towerBox(bridge, u, off, 0.055, 0.04);
      slab(b, cx, cz, hx, hz, deck - 0.02, deck + top, STONE); // a leg of the tower, the road passes between the two
      const [bx, bz, bhx, bhz] = towerBox(bridge, u, off, 0.062, 0.047);
      slab(b, bx, bz, bhx, bhz, deck + top * 0.55, deck + top * 0.58, STONE_DARK); // a stone course
      const [rx, rz, rhx, rhz] = towerBox(bridge, u, off, 0.07, 0.055);
      pyramid(b, rx, rz, rhx, rhz, deck + top, deck + top + 0.12, ROOF); // pointed roof
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const [tx, tz] = towerBox(bridge, u, off + sz * 0.045, 0.055 * sx * 0.82, 0.01);
        const px = bridge.axis === 'x' ? tx : tx;
        pyramid(b, px, tz, 0.014, 0.014, deck + top, deck + top + 0.06, ROOF); // corner turrets
      }
    }
    const [lx, lz, lhx, lhz] = towerBox(bridge, u, 0, 0.055, w + 0.015);
    slab(b, lx, lz, lhx, lhz, deck + top * 0.78, deck + top * 0.93, STONE_DARK); // lintel across the road, high above it
  }
  // the high-level walkway between the towers, blue steel with two rails
  const walkY = bridgeDeckY(bridge, uA) + top * 0.9;
  const [wx, wz, whx, whz] = towerBox(bridge, (uA + uB) / 2, 0, (uB - uA) / 2, w - 0.01);
  slab(b, wx, wz, whx, whz, walkY, walkY + 0.014, STEEL_BLUE);
  for (const side of [-1, 1]) ribbon(b, at(uA, side * (w - 0.01), walkY + 0.03), at(uB, side * (w - 0.01), walkY + 0.03), 0.006, STEEL_LIGHT);
  // blue suspension chains from the tower tops down to the banks, and a hanging chain between the towers
  for (const side of [-1, 1]) {
    const off = side * (w + 0.015);
    const topA = bridgeDeckY(bridge, uA) + top;
    const topB = bridgeDeckY(bridge, uB) + top;
    ribbon(b, at(uA, off, topA), at(bridge.from, off, bridgeDeckY(bridge, bridge.from) + 0.03), 0.01, STEEL_BLUE);
    ribbon(b, at(uB, off, topB), at(bridge.to, off, bridgeDeckY(bridge, bridge.to) + 0.03), 0.01, STEEL_BLUE);
  }
  // the seam where the two bascule leaves meet, mid-span
  const mid = (bridge.from + bridge.to) / 2;
  const y = bridgeDeckY(bridge, mid) + 0.003;
  b.quad([at(mid - 0.012, -w, y), at(mid + 0.012, -w, y), at(mid + 0.012, w, y), at(mid - 0.012, w, y)], SEAM);
}

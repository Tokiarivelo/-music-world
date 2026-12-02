/**
 * Height of the ground a walker stands on, in plate units: 0 on the plate, the deck of a bridge on a bridge.
 * Pure. The walk camera lifts the eye by this height (scaled to metres by the host) so the walker climbs the
 * humpback of a bridge instead of sinking into its deck.
 */
import { BRIDGE_WSCALE, bridgeDeckY, type Bridge, type City } from './city';

/** Half width of the deck as drawn: the street half width plus the kerb, widened by `BRIDGE_WSCALE`. */
export function bridgeHalfWidth(streetHalf: number): number {
  return (streetHalf + 0.02) * BRIDGE_WSCALE;
}

/** Deck height under (x, z), or `null` when the point is not on this bridge. */
export function bridgeGroundAt(bridge: Bridge, streetHalf: number, x: number, z: number): number | null {
  if (bridge.closed) return null;
  const u = bridge.axis === 'x' ? x : z; // along the bridge
  const v = bridge.axis === 'x' ? z : x; // across it
  if (u < bridge.from || u > bridge.to) return null;
  if (Math.abs(v - bridge.at) > bridgeHalfWidth(streetHalf)) return null;
  return bridgeDeckY(bridge, u);
}

/** Highest walkable surface under (x, z) of the city (0 off every bridge). */
export function groundHeightAt(city: Pick<City, 'bridges' | 'streetHalf' | 'avenueHalf'>, x: number, z: number): number {
  let y = 0;
  for (const b of city.bridges) {
    const half = b.axis === 'x' ? city.streetHalf : city.avenueHalf;
    const h = bridgeGroundAt(b, half, x, z);
    if (h !== null && h > y) y = h;
  }
  return y;
}

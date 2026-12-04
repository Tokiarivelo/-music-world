/**
 * Height of the ground a walker stands on, in plate units: 0 on the plate, the deck of a bridge on a bridge.
 * Pure. The walk camera lifts the eye by this height (scaled to metres by the host) so the walker climbs the
 * humpback of a bridge instead of sinking into its deck.
 */
import { BRIDGE_WSCALE, bridgeDeckY, keepPlinthHeight, type Bridge, type City } from './city';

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

/**
 * Highest walkable surface under (x, z) of the city (0 off every bridge). `built` is how much of the bridges the music
 * has laid (`bridgeBuilt`, 0 to 1, default all): they are laid one after another, so the k-th of N open bridges can be
 * walked once `built` reaches (k + 1) / N; before that its deck is not there and the eye stays at ground level.
 */
export function groundHeightAt(city: Pick<City, 'bridges' | 'streetHalf' | 'avenueHalf'> & { readonly keep?: number }, x: number, z: number, built = 1): number {
  let y = keepPlinthHeight(city.keep ?? 0, Math.hypot(x, z)); // the stepped plinth of a keep is walked on, not through
  const open = city.bridges.filter((b) => !b.closed);
  for (const b of city.bridges) {
    if (!b.closed && built < (open.indexOf(b) + 1) / open.length - 1e-9) continue;
    const half = b.axis === 'x' ? city.streetHalf : city.avenueHalf;
    const h = bridgeGroundAt(b, half, x, z);
    if (h !== null && h > y) y = h;
  }
  return y;
}

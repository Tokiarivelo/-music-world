/**
 * The bridges are built by the music, one after another, like the buildings: from a twelfth of the song's notes to
 * three quarters of them, every note that lands lays another piece (abutments and piers first, then the deck from both
 * banks toward the middle, then the towers, cables and rails). Pure in the note times and the time, so a seek or a
 * pause shows the same bridges.
 */

/** Share of the song's notes before the first piece is laid, and after which every bridge is finished. */
export const BRIDGE_START_SHARE = 0.08;
export const BRIDGE_END_SHARE = 0.75;
/** Seconds a note takes to lay its piece. */
export const BRIDGE_EASE_SEC = 0.4;

/** How much of all the bridges is built at `t` (0 to 1), given the landing times of the notes. No notes: all built. */
export function bridgeBuilt(noteTimes: readonly number[], t: number): number {
  const n = noteTimes.length;
  if (n === 0) return 1;
  const times = [...noteTimes].sort((a, b) => a - b);
  const first = Math.floor(n * BRIDGE_START_SHARE);
  const last = Math.max(first + 1, Math.floor(n * BRIDGE_END_SHARE));
  // the number of notes landed by t (binary search)
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return 0;
  const u = Math.min(1, Math.max(0, (t - times[lo - 1]!) / BRIDGE_EASE_SEC));
  const laid = lo - 1 + u * u * (3 - 2 * u);
  return Math.min(1, Math.max(0, (laid - first) / (last - first)));
}

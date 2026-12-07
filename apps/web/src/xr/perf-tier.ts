/**
 * Device tier: how many town objects (detailed authored models) one kind may draw at once. A headset or a small
 * machine crashes when too many heavy models are instanced, so the cap follows the device; the lots nearest the
 * centre are kept (the pool is ranked from the centre outwards).
 */
export const TOWN_CAP_LOW = 300;
export const TOWN_CAP_HIGH = 1500;

interface DeviceHints {
  readonly userAgent?: string;
  readonly hardwareConcurrency?: number;
  readonly deviceMemory?: number;
}

/** Cap of drawn instances for one town kind on this device (`hints` default to the browser's). */
export function townInstanceCap(hints: DeviceHints = typeof navigator === 'undefined' ? {} : (navigator as DeviceHints)): number {
  const headset = /OculusBrowser|Quest/i.test(hints.userAgent ?? '');
  const small = (hints.hardwareConcurrency ?? 8) <= 4 || (hints.deviceMemory ?? 8) <= 4;
  return headset || small ? TOWN_CAP_LOW : TOWN_CAP_HIGH;
}

/** True on a headset or a small machine (4 cores or fewer, 4 GB or less): fewer heavy objects, no kept-alive world. Not used for resolution (`quality-tier.ts`). */
export function isLowEndDevice(hints: DeviceHints = typeof navigator === 'undefined' ? {} : (navigator as DeviceHints)): boolean {
  return townInstanceCap(hints) === TOWN_CAP_LOW;
}

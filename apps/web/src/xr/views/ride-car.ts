/**
 * Which street car the ride view is driving (R7.3), shared between the host (which knows the route) and the structure
 * view (which draws the traffic): the instance at the ridden car's place is not drawn, the open roadster
 * `ride-cockpit.ts` stands in its place. The host gives the route's pose function, so the structure view asks it for
 * its own frame time and the two always agree (a fixed point would be one frame late).
 */
type PoseAt = (t: number) => { readonly x: number; readonly z: number } | null;
let ridden: PoseAt | null = null;
let version = 0;

/** Changes whenever the ridden car changes, so a paused view redraws (its traffic is otherwise only drawn when time moves). */
export function riddenCarVersion(): number {
  return version;
}
/** Plate units: a traffic car whose centre is this close to the ridden one is the ridden one. */
const SAME_CAR = 1e-3;

export function setRiddenCar(at: PoseAt | null): void {
  if (at !== ridden) version += 1;
  ridden = at;
}

export function isRiddenCar(x: number, z: number, t: number): boolean {
  const p = ridden?.(t);
  return !!p && Math.abs(x - p.x) < SAME_CAR && Math.abs(z - p.z) < SAME_CAR;
}

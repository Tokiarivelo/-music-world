/** Drag-and-drop of an object onto the 3D world (map creator, template editor). */

/** `dataTransfer` type carrying `{"kind": string}`. */
export const OBJECT_DRAG_TYPE = "application/x-mw-object";

/** An object dropped on the world: its kind and its place, in metres from the centre of the plate (`layout.placed`). */
export interface ObjectDrop {
  kind: string;
  x: number;
  z: number;
}

/** Limit of `PlacedObject.x` and `.z`, in metres from the centre of the plate. */
export const PLACED_LIMIT_M = 64;

function clampPlaced(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(PLACED_LIMIT_M, Math.max(-PLACED_LIMIT_M, v));
}

/** The kind carried by a drop payload; null for anything that is not JSON with a non-empty string `kind`. */
export function parseObjectPayload(raw: string): string | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const kind = (value as { kind?: unknown }).kind;
    return typeof kind === "string" && kind.length > 0 ? kind : null;
  } catch {
    return null;
  }
}

/** The drop for a payload and a plan point (plate metres), clamped to the placement limits; null for a bad payload. */
export function objectDropOf(raw: string, plan: { x: number; z: number }): ObjectDrop | null {
  const kind = parseObjectPayload(raw);
  return kind === null ? null : { kind, x: clampPlaced(plan.x), z: clampPlaced(plan.z) };
}

import { PLATE_INSET } from '@/engine/constants';

/** A normalized template zone drawn on the plate (-1 left/far .. 1 right/near, as `Zone` of the template). */
export interface ZoneHighlight {
  readonly xMin: number;
  readonly xMax: number;
  readonly zMin: number;
  readonly zMax: number;
  /** CSS colour of the rectangle. */
  readonly color: string;
}

/** The rectangle of a zone on the plate, in plan units (metres from the centre): centre and size, colour kept. */
export interface PlateRect {
  readonly cx: number;
  readonly cz: number;
  readonly w: number;
  readonly d: number;
  readonly color: string;
}

function unit(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0;
}

/**
 * Where a zone really is on the plate: the same scale the notes use to land (`zonesFor`: half the world width times
 * `PLATE_INSET`), bounds ordered and clamped to the plate. An inverted rectangle keeps its extent, not an empty one.
 */
export function zoneToPlateRect(zone: ZoneHighlight, worldSizeM: number): PlateRect {
  const half = (Math.max(0, worldSizeM) / 2) * PLATE_INSET;
  const x0 = Math.min(unit(zone.xMin), unit(zone.xMax)) * half;
  const x1 = Math.max(unit(zone.xMin), unit(zone.xMax)) * half;
  const z0 = Math.min(unit(zone.zMin), unit(zone.zMax)) * half;
  const z1 = Math.max(unit(zone.zMin), unit(zone.zMax)) * half;
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, color: zone.color };
}

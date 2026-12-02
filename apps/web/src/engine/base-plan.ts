/**
 * Base plans: named shapes of the ground a town stands on (`.kiro/specs/14-base-plans`). The base is always a disc inside
 * a river ring and a ring of mountains; a plan decides how many streets it has, how much of the disc is built, how
 * dense each band is, how the houses turn, the shape of the river, and whether walls, farmland or a keep belong to it.
 * Pure data: `buildCity` reads it, nothing here touches the scene. The `ring` plan is the town base as it always was.
 */
import type { Template } from '@/templates/generated';
import type { LandNorm } from './city';

export const PLAN_IDS = ['ring', 'hamlet', 'districts', 'citadel', 'bastion', 'island'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export type PlanDistrict = 'core' | 'mid' | 'edge';

/** A band of the built disc, from the previous band's `upTo` to its own (shares of the built radius). */
export interface PlanBand {
  readonly upTo: number;
  /** Chance that a cell of the band holds a building. */
  readonly built: number;
  /** Which variant table the band draws from: tall and busy (`core`) down to low and plain (`edge`). */
  readonly district: PlanDistrict;
}

/** A wall round the town: `at` is a share of the built radius; it follows the river's shape (same lobes, scaled). */
export interface PlanWall {
  readonly at: number;
  readonly height: number;
  readonly thick: number;
  /** Distance between two towers along the wall, plate units. */
  readonly tower: number;
}

export interface BasePlan {
  readonly id: PlanId;
  /** Keep every k-th street line (the central one always). */
  readonly keepEvery: number;
  /** Target width of a lot in a block (plate units); 0 = the town default of two lots a side. */
  readonly lotWidth: number;
  /** Share of the river-bank radius that is built; the ring between it and the river is farmland. */
  readonly town: number;
  readonly river?: { readonly lobes: number; readonly amp: number };
  readonly land?: Partial<LandNorm>;
  /** Placement per band; without it the town keeps its three districts by distance. */
  readonly bands?: readonly PlanBand[];
  /** `grid`: a lot faces its street; `radial`: it faces the centre (the keep), in rings. */
  readonly orient: 'grid' | 'radial';
  readonly walls: readonly PlanWall[];
  /** Radius of the plinth of the keep (plate units); 0 = none. */
  readonly keep: number;
}

const NONE: readonly PlanWall[] = [];

export const BASE_PLANS: Readonly<Record<PlanId, BasePlan>> = {
  ring: { id: 'ring', keepEvery: 1, lotWidth: 0, town: 1, orient: 'grid', walls: NONE, keep: 0 },
  // A farm village on a river bend: a few lanes, wide gaps, fields all round.
  hamlet: {
    id: 'hamlet',
    keepEvery: 5,
    lotWidth: 1.15,
    town: 0.5,
    river: { lobes: 2, amp: 0.9 },
    bands: [{ upTo: 0.4, built: 0.5, district: 'mid' }, { upTo: 1, built: 0.2, district: 'edge' }],
    orient: 'grid',
    walls: NONE,
    keep: 0,
  },
  // Districts closed by two walls (inner town, outer ring of houses, farms outside), a gate where a street crosses.
  districts: {
    id: 'districts',
    keepEvery: 4,
    lotWidth: 0.95,
    town: 0.95,
    river: { lobes: 3, amp: 0.3 },
    bands: [{ upTo: 0.5, built: 0.85, district: 'core' }, { upTo: 0.95, built: 0.38, district: 'mid' }, { upTo: 1, built: 0.1, district: 'edge' }],
    orient: 'grid',
    walls: [{ at: 0.5, height: 0.34, thick: 0.1, tower: 2.4 }, { at: 0.95, height: 0.5, thick: 0.14, tower: 3 }],
    keep: 0,
  },
  // A walled capital: three rings, a keep on a plinth at the centre, houses in rings facing it.
  citadel: {
    id: 'citadel',
    keepEvery: 3,
    lotWidth: 0.9,
    town: 0.88,
    river: { lobes: 2, amp: 0.25 },
    bands: [{ upTo: 0.34, built: 0.9, district: 'core' }, { upTo: 0.66, built: 0.7, district: 'mid' }, { upTo: 1, built: 0.36, district: 'edge' }],
    orient: 'radial',
    // Walls several times the height of a house, as the three walls of Paradis (Maria, Rose, Sina): the outer one is the tallest.
    walls: [{ at: 0.34, height: 1.4, thick: 0.22, tower: 3.6 }, { at: 0.66, height: 1.9, thick: 0.28, tower: 4.2 }, { at: 0.97, height: 2.5, thick: 0.36, tower: 5 }],
    keep: 1.1,
  },
  // A star fort: five points on the moat and on the wall, houses fan out from the centre.
  bastion: {
    id: 'bastion',
    keepEvery: 4,
    lotWidth: 0.95,
    town: 0.8,
    river: { lobes: 5, amp: 1.7 },
    bands: [{ upTo: 0.4, built: 0.85, district: 'core' }, { upTo: 0.8, built: 0.5, district: 'mid' }, { upTo: 1, built: 0.2, district: 'edge' }],
    orient: 'radial',
    walls: [{ at: 0.97, height: 0.46, thick: 0.15, tower: 2.2 }],
    keep: 0.7,
  },
  // A town on an island: a wide lake round it, bridges on the main streets, the dense part near the shore.
  island: {
    id: 'island',
    keepEvery: 3,
    lotWidth: 0.9,
    town: 0.78,
    river: { lobes: 3, amp: 0.5 },
    land: { river: 3, riverOuter: 1.35 },
    bands: [{ upTo: 0.45, built: 0.8, district: 'core' }, { upTo: 1, built: 0.55, district: 'mid' }],
    orient: 'grid',
    walls: NONE,
    keep: 0,
  },
};

export const isPlanId = (id: unknown): id is PlanId => typeof id === 'string' && (PLAN_IDS as readonly string[]).includes(id);

/** The plan of an id; anything unknown (or none) is the plain `ring` base. */
export function planOf(id: string | null | undefined): BasePlan {
  return isPlanId(id) ? BASE_PLANS[id] : BASE_PLANS.ring;
}

/**
 * The template with another ground plan: `null` keeps the template's own plan (its default), `ring` is the plain base.
 * The two choices (the world, then the plan its objects stand on) are independent; this is where they meet.
 */
export function withPlan(template: Template, plan: PlanId | null): Template {
  if (plan === null) return template;
  const g = template.generators;
  return { ...template, generators: { bridge: g?.bridge ?? null, land: g?.land ?? null, roads: g?.roads ?? null, rail: g?.rail ?? null, plan: plan === 'ring' ? null : plan } };
}

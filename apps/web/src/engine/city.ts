/**
 * City plan (I39): a complete town laid over the whole plate, as pure data from `(seed, plate size)`. Streets form a
 * grid; the ring boulevards of `roads.ts` cross it; lakes sit in some blocks, with bridges where a street crosses one;
 * every block is cut into lots (houses, shops, apartments, towers, skyscrapers by district) and gardens (trees and
 * bushes), parks fill a few blocks; traffic lights stand at the street crossings.
 *
 * The city is built by the music: lots and gardens are ranked from the centre outwards (with a ragged edge), and the
 * k-th note of a class takes the lot at its share of the ranking, so the town spreads over the whole plate as the song
 * goes on. `cityFront` gives the radius reached at a time; streets, lakes and lights appear inside it.
 */
import { BENTHIC_THEME } from './benthic';
import { PLATE_INSET } from './constants';
import { planOf, type BasePlan, type PlanId } from './base-plan';
import { TOWN_CELLS, TOWN_MAX_FOOTPRINT, TOWN_RECIPE_SCALE, groundedKindsOf, templateHasTown, templateIsCity, townClassOf } from './town';
import { hashSeed, mulberry32, uniform } from './prng';
import { buildPaths, nearestPath, pathCrossings, type RoadPath } from './road-paths';
import { transitFreeLots } from './transit';
import { buildRoads, nearestRoad, ROAD_HALF_WIDTH, type RoadNetwork } from './roads';
import type { ShapeKind, WorldTemplate } from './types';

export const STREET_HALF = 0.15;
export const SIDEWALK = 0.1;
/** Target distance between two streets (plate metres); the real pitch divides the plate into whole blocks. */
export const BLOCK_PITCH = 2.1;
/** Wider block pitch for towns and villages, giving generous lots where rustic houses sit cleanly off the street. */
export const TOWN_BLOCK_PITCH = 2.1;
const CELLS = 4; // lots per block side
/**
 * The street scale of a template (`docs/reference/urban-norms.md`): 1 plate unit = 10 m. Without a norm a town keeps the small
 * streets of `STREET_HALF` / `SIDEWALK`; a template with one gets real streets, sidewalks and lots, and every consumer
 * (traffic, metro, bridges, lamps, zebra crossings) reads them from the city (`City.streetHalf`, `City.sidewalk`).
 */
export interface LandNorm {
  readonly river: number;
  readonly mountainR: number;
  readonly mountainH: number;
  readonly mountainPush?: number;
  /** Outer edge of the river as a share of the half size: it widens outward up to the mountains. */
  readonly riverOuter?: number;
}

/** Street scale a template can tune on its own (`generators.roads`), over its norm or the town defaults. */
export interface RoadNorm {
  readonly pitch: number;
  readonly streetHalf: number;
  readonly sidewalk: number;
}

/** Metro track: distance of each rail from the centre line and distance between two sleepers (plate units). */
export interface RailSpec {
  readonly gauge: number;
  readonly tieSpacing: number;
}
export const DEFAULT_RAIL: RailSpec = { gauge: 0.03, tieSpacing: 0.045 };

export interface UrbanNorm {
  /** Distance between two street axes. */
  readonly pitch: number;
  /** Half width of the asphalt. */
  readonly streetHalf: number;
  /** Width of a sidewalk. */
  readonly sidewalk: number;
  /** Scale of the vehicles, trees and bushes (1 = the small town size): a car is 4.5 m at 2.6. */
  readonly props: number;
  /** Avenues (the streets along z, at fixed x): their spacing and half width. Cross streets (along x) keep `pitch` and `streetHalf`, so the blocks are rectangles. */
  /** Scale of the land round the town against the small-town default: the river's width, the mountains' radius and height. */
  readonly land?: LandNorm;
  /** Tune the bridge proportions of this template (`BridgeSpec`). */
  readonly bridge?: Partial<BridgeSpec>;
  readonly avenue?: { readonly pitch: number; readonly streetHalf: number };
  /** Scale of the metro (cars, viaduct, stations) and of the cable car height. */
  readonly transit: number;
}
/** Manhattan: 18 m cross streets, 4 m sidewalks, 2 lots of about 28 m a block side (the Empire State Building is 129 x 57 m). */
export const URBAN_NORM: Readonly<Record<string, UrbanNorm>> = { 'new-york-skyline': { pitch: 7.6, streetHalf: 0.9, sidewalk: 0.4, props: 2.6, transit: 2.4, avenue: { pitch: 17, streetHalf: 1.4 }, land: { river: 5.5, mountainR: 2, mountainH: 5, mountainPush: 1.25, riverOuter: 1.28 } } };
const URBAN_CELLS = 2;
/** Target width of a lot of a city with an urban norm (plate units, 26 m). */
const URBAN_LOT = 2.6;
/** Radius around the middle of a town park kept free of garden pieces (the monument stands there). */
const TOWN_PARK_CLEAR = 0.55;
/** Share of the cells of a district that hold a building. */
/** Share of the unbuilt lots of the outer ring that keep a garden (the parks are always planted). */
const GARDEN_SHARE = 0.3;
const BUILT_SHARE: Readonly<Record<'core' | 'mid' | 'edge', number>> = { core: 0.9, mid: 0.75, edge: 0.55 };
/**
 * Templates whose city is zoned like a real one: a downtown of towers, commercial avenues of stores, banks, hotels and
 * shopping centres (a mall takes a whole block with its car park), residential districts with yards, and many parks.
 * Far fewer buildings than the plain grid, and each zone draws from its own set of models, so no model repeats everywhere.
 */
export const ZONED_CITIES: ReadonlySet<string> = new Set(['living-city']);
/** Building variant of the shopping centre (a whole block); variants 9 and up have no procedural shape, only a model. */
export const MALL_VARIANT = 18;
export type CityZone = 'downtown' | 'commercial' | 'residential';
/** Share of the cells of a zone that hold a building (the plain grid builds 70 % / 40 % / 20 %). */
const ZONE_BUILT: Readonly<Record<CityZone, number>> = { downtown: 0.9, commercial: 0.75, residential: 0.55 };
/** Share of the blocks of a zone that are parks. */
const ZONE_PARK: Readonly<Record<CityZone, number>> = { downtown: 0, commercial: 0.1, residential: 0.27 };
/** Share of the commercial blocks that hold a shopping centre. */
const MALL_SHARE = 0.3;
/** Share of the unbuilt residential cells that keep a yard with a tree or a bush. */
const YARD_SHARE = 0.15;
/** Share of the cells of a zoned park that hold a tree (the rest is lawn). */
const ZONED_PARK_TREES = 0.35;
/** Share of the residential blocks of a zoned city with street furniture (adverts, signs) on their sidewalks. */
const RESIDENTIAL_ADS = 0.2;
/** Radius of downtown and of the commercial ring round it, as a share of the plan reach. */
const DOWNTOWN_FAR = 0.11;
const COMMERCIAL_FAR = 0.16;
/**
 * Variants of each zone, cumulative: downtown towers and offices; stores, banks, hotels and a garage on the commercial
 * avenues; houses and walk-ups in the residential districts (indices into `LIVING_CITY_MODELS`, `model-catalog.ts`).
 */
const ZONE_VARIANTS: Readonly<Record<CityZone, readonly [number, number][]>> = {
  downtown: [[0, 0.13], [4, 0.25], [7, 0.36], [8, 0.45], [11, 0.56], [14, 0.66], [6, 0.74], [16, 0.82], [9, 0.9], [20, 0.96], [3, 1]],
  commercial: [[17, 0.24], [3, 0.4], [9, 0.48], [16, 0.55], [15, 0.62], [2, 0.7], [19, 0.78], [20, 0.86], [12, 0.93], [10, 1]],
  residential: [[1, 0.17], [5, 0.34], [13, 0.47], [12, 0.58], [19, 0.67], [2, 0.75], [20, 0.82], [17, 0.9], [10, 0.94], [3, 1]],
};

/** Houses, shops and so on, in the order of `BUILDING_VARIANT_*`. */
export const BUILDING_VARIANTS = ['tower', 'house', 'apartment', 'shop', 'skyscraper', 'villa', 'warehouse', 'twin', 'pagoda'] as const;
export type BuildingVariant = (typeof BUILDING_VARIANTS)[number];
/** Recipe name that replaces a building variant in a city (the editor makes it; `structure-view.ts` draws it). */
export const buildingRecipeName = (variant: BuildingVariant): string => `building_${variant}`;

/** The variant a recipe name replaces, or `null` when it is not one of the nine. */
export function buildingVariantOfRecipe(name: string): BuildingVariant | null {
  return BUILDING_VARIANTS.find((v) => buildingRecipeName(v) === name) ?? null;
}

/** Recipes that restyle the rest of the city's shapes: construction scaffold, tower crane, traffic-light pole. */
export const SITE_SCAFFOLD_RECIPE = 'site_scaffold';
export const SITE_CRANE_RECIPE = 'site_crane';
export const SIGNAL_POLE_RECIPE = 'signal_pole';
/** Recipes that restyle the metro train and the cable car cabin (`transit-view.ts` draws them in place of its own shapes). */
export const TRAIN_RECIPE = 'train';
export const CABIN_RECIPE = 'cabin';
/** Recipe placed along every metro line in place of the box sleepers (one instanced draw call, `transit-view.ts`). */
export const RAIL_TIE_RECIPE = 'rail_tie';
/** Recipes the bridges place as instances in place of their own lamp, suspension tower and plain deck segment (`city-view.ts`). */
export const BRIDGE_LAMP_RECIPE = 'bridge_lamp';
export const BRIDGE_TOWER_RECIPE = 'bridge_tower';
export const BRIDGE_DECK_RECIPE = 'bridge_deck';

/** True for a recipe that replaces a shape the city draws itself (these are not objects the notes spawn). */
export function isEngineRecipeName(name: string): boolean {
  return buildingVariantOfRecipe(name) !== null || name === SITE_SCAFFOLD_RECIPE || name === SITE_CRANE_RECIPE || name === SIGNAL_POLE_RECIPE || name === TRAIN_RECIPE || name === CABIN_RECIPE || name === RAIL_TIE_RECIPE || name === BRIDGE_LAMP_RECIPE || name === BRIDGE_TOWER_RECIPE || name === BRIDGE_DECK_RECIPE;
}

/** Footprint (plate metres) and height factor (× the note height) of each variant. */
export const BUILDING_VARIANT_FOOTPRINT: readonly number[] = [0.32, 0.38, 0.4, 0.4, 0.34, 0.42, 0.44, 0.4, 0.36];
export const BUILDING_VARIANT_HEIGHT: readonly number[] = [1, 0.4, 0.7, 0.35, 1.5, 0.45, 0.25, 1.2, 0.8];
/** A building takes at least this long to be built, however short the note (seconds). */
export const CONSTRUCTION_SEC = 3;

export type District = 'core' | 'mid' | 'edge';

export interface Lot {
  readonly x: number;
  readonly z: number;
  /** Rotation about the vertical axis: 0 = long side along x. */
  readonly yaw: number;
  readonly district: District;
  readonly variant: number;
  /** Ranking key (distance from the centre with a ragged edge): low = built first. */
  readonly key: number;
  /** The whole plot of the house (house, yard and fence line), in plate metres. */
  readonly plot?: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number };
  /** The side of the plot that faces a street, where the gate stands: 0 = -x, 1 = +x, 2 = -z, 3 = +z. */
  readonly gate?: 0 | 1 | 2 | 3;
}

export interface Garden {
  readonly x: number;
  readonly z: number;
  readonly key: number;
}

/** A spot on a sidewalk for street furniture (billboards, signs): it faces the road it stands beside. */
export interface Roadside {
  readonly x: number;
  readonly z: number;
  /** Yaw that turns the front (+z) of the object toward the road. */
  readonly yaw: number;
  readonly key: number;
}

export interface Street {
  readonly axis: 'x' | 'z'; // 'x': runs along x, at `at` on z
  readonly at: number;
}

export interface Block {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly park: boolean;
  /** The block of the zoo (a whole block, so no street crosses it). */
  readonly zoo?: boolean;
  /** Zone of the block in a zoned city (`ZONED_CITIES`). */
  readonly zone?: CityZone;
}

/** The zoo: the interior of one whole block (inside its sidewalks), with its entrance on the side that faces the town centre. */
export interface ZooEstate {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  /** The side of the estate with the entrance gate: 0 = -x, 1 = +x, 2 = -z, 3 = +z. */
  readonly gate: 0 | 1 | 2 | 3;
}

export interface Lake {
  readonly cx: number;
  readonly cz: number;
  readonly rx: number;
  readonly rz: number;
  readonly rot: number;
}

/**
 * The river runs round the town like a moat: a ring of radius `radius` (it wobbles a little with the angle) and half
 * width `halfWidth`, with a beach on both banks. Streets that leave the town cross it on a bridge, the others stop at
 * the beach. Pure in the seed.
 */
export interface River {
  readonly radius: number;
  readonly halfWidth: number;
  readonly amp: number;
  readonly lobes: number;
  readonly phase: number;
}

/** Width of the beach on each bank of the river (plate metres). */
export const BEACH_WIDTH = 1.5;

/** Radius of the centre line of the river at the angle of `(x, z)`. */
export function riverRadius(river: River, x: number, z: number): number {
  return river.radius + river.amp * Math.sin(river.lobes * Math.atan2(z, x) + river.phase);
}

/** Position relative to the river: 0 on its centre line, 1 at the bank (with `margin` added to the half width); > 1 is land. */
export function riverLevel(river: River, x: number, z: number, margin = 0): number {
  return Math.abs(Math.hypot(x, z) - riverRadius(river, x, z)) / (river.halfWidth + margin);
}

export interface Bridge {
  readonly axis: 'x' | 'z';
  readonly at: number;
  readonly from: number;
  readonly to: number;
  /** How it is built (see `BridgeStyle`). */
  readonly style: BridgeStyle;
  /** Not a bridge but a cut: the street stops here (at the beach) and nothing is built. */
  readonly closed?: boolean;
}

/**
 * A plain concrete arch, the red suspension bridge (Golden Gate), the twin-tower bascule bridge (Tower Bridge), a
 * multi-arch masonry bridge, the same with fortified gate towers (Pont Valentre) or a timber covered bridge.
 */
export type BridgeStyle = 'arch' | 'suspension' | 'tower' | 'stone' | 'gothic' | 'timber';

/** Which bridges a world builds: those of a modern city, a village, a haunted hollow, a fairy realm. */
export type BridgeTheme = 'city' | 'stone' | 'gothic' | 'timber';

/** The bridge theme of a template: a literal city has landmarks; towns follow their template. */
export function bridgeThemeOf(template: Pick<WorldTemplate, 'id' | 'mappings'>): BridgeTheme {
  if (templateIsCity(template)) return 'city';
  if (template.id === 'haunted-hollow') return 'gothic';
  if (template.id === 'enchanted-realm') return 'timber';
  return 'stone';
}

export interface TrafficLight {
  readonly x: number;
  readonly z: number;
  /** Which street it governs: 0 = along x, 1 = along z. */
  readonly axis: 0 | 1;
  /** Yaw of the head: it looks toward the middle of its crossing. */
  readonly facing: number;
  readonly key: number;
  /** Seconds the signal of its crossing is shifted by, so the crossings do not all change at once. */
  readonly phase: number;
}

export const LAMP_KERB = STREET_HALF + 0.035;
export const LAMPS_PER_SEGMENT = 2;
/** Free space kept between the edge of a road path and the centre of what stands beside it (plate units): half the widest footprint of the class (`TOWN_MAX_FOOTPRINT`) and a margin. */
export const LOT_ROAD_CLEAR = 0.34;
export const GARDEN_ROAD_CLEAR = 0.42;
export const MONUMENT_ROAD_CLEAR = 0.48;
export const ROADSIDE_ROAD_CLEAR = 0.3;
/** Lamps hang 0.045 outside their own road; anything nearer than this to a road path is on it. */
const LAMP_ROAD_CLEAR = 0.02;

export interface LampSpot {
  readonly x: number;
  readonly z: number;
  readonly key: number;
}

/** Where the lamps stand: on the kerb at 1/3 and 2/3 of every block side, alternating sides. Pure in the city. */
export function lampSpots(city: Pick<City, 'streets' | 'half'> & { readonly paths?: readonly RoadPath[]; readonly limit?: number; readonly streetHalf?: number; readonly avenueHalf?: number }): LampSpot[] {
  const kerbX = (city.streetHalf ?? STREET_HALF) + 0.035; // a street along x
  const kerbZ = (city.avenueHalf ?? city.streetHalf ?? STREET_HALF) + 0.035; // an avenue, along z
  const { xs, zs } = streetGrid(city);
  const spots: LampSpot[] = [];
  const add = (x: number, z: number): void => {
    const key = Math.hypot(x, z);
    if (city.paths && city.paths.length > 0 && nearestPath(city.paths, x, z).edge < LAMP_ROAD_CLEAR) return; // a lamp of one road never stands on the asphalt of another
    if (key < Math.min(city.half * 0.98, city.limit ?? Infinity)) spots.push({ x, z, key });
  };
  // Lamps along every street along x (at z), between consecutive avenues, and along every avenue (at x), between consecutive streets.
  for (const at of zs) {
    xs.slice(0, -1).forEach((a, i) => {
      const b = xs[i + 1]!;
      const n = LAMPS_PER_SEGMENT * Math.max(1, Math.round((b - a) / ((zs[1] ?? 0) - (zs[0] ?? 0) || b - a))); // a long block side holds more lamps
      for (let k = 0; k < n; k += 1) {
        add(a + ((b - a) * (k + 1)) / (n + 1), at + ((i + k) % 2 === 0 ? 1 : -1) * kerbX);
      }
    });
  }
  for (const at of xs) {
    zs.slice(0, -1).forEach((a, i) => {
      const b = zs[i + 1]!;
      for (let k = 0; k < LAMPS_PER_SEGMENT; k += 1) {
        add(at - ((i + k) % 2 === 0 ? 1 : -1) * kerbZ, a + ((b - a) * (k + 1)) / (LAMPS_PER_SEGMENT + 1));
      }
    });
  }
  // Free roads: a lamp every ~1.1 plate metres along each road, on alternating kerbs.
  for (const p of city.paths ?? []) {
    let run = 0;
    let next = 0.55;
    let side = 1;
    for (let i = 1; i < p.pts.length; i += 1) {
      const [ax, az] = p.pts[i - 1]!;
      const [bx, bz] = p.pts[i]!;
      const len = Math.hypot(bx - ax, bz - az);
      if (len === 0) continue;
      while (run + len >= next) {
        const f = (next - run) / len;
        const off = (p.half + 0.045) * side;
        add(ax + (bx - ax) * f - ((bz - az) / len) * off, az + (bz - az) * f + ((bx - ax) / len) * off);
        side = -side;
        next += p.kind === 'lane' ? 1.6 : 1.1;
      }
      run += len;
    }
  }
  return spots;
}

/** Positions of the avenues (`xs`, streets along z) and of the cross streets (`zs`, streets along x), sorted. */
export function streetGrid(city: Pick<City, 'streets'>): { xs: number[]; zs: number[] } {
  const pick = (axis: 'x' | 'z'): number[] => [...new Set(city.streets.filter((s) => s.axis === axis).map((s) => s.at))].sort((a, b) => a - b);
  return { xs: pick('z'), zs: pick('x') };
}

export interface City {
  readonly half: number;
  readonly streets: readonly Street[];
  /** Half width of the asphalt and width of the sidewalks of this city (`UrbanNorm`, or the small defaults). */
  readonly streetHalf: number;
  /** Half width of the avenues (the streets along z); equals `streetHalf` when the city has none. */
  readonly avenueHalf: number;
  readonly sidewalk: number;
  /** Scale of the river, mountains radius and mountains height (`UrbanNorm.land`, 1 each by default). */
  readonly land: { readonly river: number; readonly mountainR: number; readonly mountainH: number; readonly mountainPush?: number; readonly riverOuter?: number };
  /** Scale of vehicles and trees (`UrbanNorm.props`, 1 by default). */
  readonly propScale: number;
  /** Scale of the metro and the cable car (`UrbanNorm.transit`, 1 by default). */
  readonly transitScale: number;
  /** Gauge and sleeper spacing of the metro track (`generators.rail`). */
  readonly rail: RailSpec;
  readonly blocks: readonly Block[];
  /** The zoo estate (the interior of one whole block), or null. */
  readonly zoo: ZooEstate | null;
  /** The funfair estate (the interior of one whole block of a city with an urban norm), or null. */
  readonly funfair: ZooEstate | null;
  readonly lakes: readonly Lake[];
  readonly bridges: readonly Bridge[];
  /** The river that surrounds the town (none on a plate that has boulevards). */
  readonly river: River | null;
  /** Radius of the town: nothing is built beyond it (the beach and the river lie outside). */
  readonly limit: number;
  readonly lots: readonly Lot[]; // sorted by key
  readonly gardens: readonly Garden[]; // sorted by key
  /** Spots of the big things (needles, hills) in the parks, sorted by key. */
  readonly monuments: readonly Garden[];
  /** Sidewalk spots of the street furniture, sorted by key. */
  readonly roadside: readonly Roadside[];
  readonly lights: readonly TrafficLight[];
  /** Radius of the furthest thing, plate metres. */
  readonly maxRadius: number;
  /** Proportions of the landmark bridges (`bridgeSpecOf`). */
  readonly bridgeSpec: BridgeSpec;
  /** Outer extent of what is drawn (the river and its beach reach beyond the plate): the reveal front goes on to it. */
  readonly reach: number;
  /** The base plan this city was cut from (`base-plan.ts`). */
  readonly plan: PlanId;
  /** Radius of the built disc (`limit` x the plan's town share); farmland lies between it and the river. */
  readonly built: number;
  /** Walls of the plan, outermost last; a gate stands wherever a street crosses one. */
  readonly walls: readonly CityWall[];
  /** Radius of the plinth of the keep at the centre; 0 = none. */
  readonly keep: number;
  /** Roads off the grid: rings, spokes, lanes, a spiral (`engine/road-paths.ts`); none for the plain ring. */
  readonly paths: readonly RoadPath[];
  /** True when the plan draws no grid streets or blocks: `streets` is empty and the free `paths` are the roads. */
  readonly free: boolean;
  /** Zoned like a real city (`ZONED_CITIES`): each piece of street furniture stands alone, it does not fill a run of spots. */
  readonly zoned?: boolean;
}

/** A wall ring: radius `radius` at the angle zero, wobbling with the same lobes as the river so a star moat has a star wall. */
export interface CityWall {
  readonly radius: number;
  readonly amp: number;
  readonly lobes: number;
  readonly phase: number;
  readonly height: number;
  readonly thick: number;
  readonly tower: number;
}

/** Radius of the centre line of a wall at the angle `a`. */
export function wallRadius(wall: CityWall, a: number): number {
  return wall.radius + wall.amp * Math.sin(wall.lobes * a + wall.phase);
}

/** Is `(x, z)` on the asphalt of a street (plus `margin`)? A wall leaves a gate there. */
export function onStreet(city: Pick<City, 'streets' | 'streetHalf' | 'avenueHalf'> & { readonly paths?: readonly RoadPath[] }, x: number, z: number, margin = 0): boolean {
  if (city.paths && city.paths.length > 0 && nearestPath(city.paths, x, z).edge < margin) return true;
  return city.streets.some((s) => (s.axis === 'x' ? Math.abs(z - s.at) < city.streetHalf + margin : Math.abs(x - s.at) < city.avenueHalf + margin));
}

/** Steps of the keep plinth: share of the keep radius and height (plate units). The ground mesh and the walker's eye read the same table. */
export const KEEP_PLINTH_STEPS: ReadonlyArray<readonly [number, number]> = [[1, 0.02], [0.82, 0.035], [0.62, 0.05]];

/** Height of the keep plinth at distance `r` from the centre (0 outside it, or when the plan has no keep). */
export function keepPlinthHeight(keep: number, r: number): number {
  let y = 0;
  if (keep > 0) for (const [share, h] of KEEP_PLINTH_STEPS) if (r <= keep * share && h > y) y = h;
  return y;
}

/**
 * Where the walk starts, as a z (plate units) on the x = 0 axis: the road point nearest to `z0`, so the walker never
 * appears inside a house, a fountain or a wall. `null` when no road crosses the axis near `z0` (the caller keeps `z0`).
 */
export function walkStartZ(city: Pick<City, 'streets' | 'streetHalf' | 'avenueHalf'> & { readonly paths?: readonly RoadPath[] }, z0: number): number | null {
  const STEP = 0.02;
  const REACH = 4;
  const INSIDE = -0.06; // this far inside the asphalt
  for (let d = 0; d <= REACH; d += STEP) {
    if (onStreet(city, 0, z0 + d, INSIDE)) return z0 + d;
    if (d > 0 && onStreet(city, 0, z0 - d, INSIDE)) return z0 - d;
  }
  return null;
}

const SETTLE_STEP = 0.06;
const SETTLE_DIRECTIONS = 16;
const SETTLE_ITERATIONS = 60;

/**
 * The nearest spot beside the streets of the town (grid streets and the ring roads, spokes and lanes of a plan) for an
 * object of half-width `radius`: a point already clear is returned as is. A pure walk (fixed directions, fixed step), so
 * the same place for the same inputs. The shared "is on road" test is `onStreet(city, x, z, radius)`.
 */
export function settleOffStreets(city: Pick<City, 'streets' | 'streetHalf' | 'avenueHalf'> & { readonly paths?: readonly RoadPath[] }, x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let it = 0; it < SETTLE_ITERATIONS && onStreet(city, px, pz, radius); it += 1) {
    let best = -1;
    let bx = px;
    let bz = pz;
    for (let k = 0; k < SETTLE_DIRECTIONS; k += 1) {
      const a = (k / SETTLE_DIRECTIONS) * Math.PI * 2;
      const qx = px + Math.cos(a) * SETTLE_STEP;
      const qz = pz + Math.sin(a) * SETTLE_STEP;
      const c = clearanceFrom(city, qx, qz);
      if (c > best + 1e-9) {
        best = c;
        bx = qx;
        bz = qz;
      }
    }
    px = bx;
    pz = bz;
  }
  return { x: px, z: pz };
}

/** Distance from `(x, z)` to the nearest street edge (negative on the asphalt). */
function clearanceFrom(city: Pick<City, 'streets' | 'streetHalf' | 'avenueHalf'> & { readonly paths?: readonly RoadPath[] }, x: number, z: number): number {
  let best = city.paths && city.paths.length > 0 ? nearestPath(city.paths, x, z).edge : Infinity;
  for (const s of city.streets) best = Math.min(best, s.axis === 'x' ? Math.abs(z - s.at) - city.streetHalf : Math.abs(x - s.at) - city.avenueHalf);
  return best;
}

/** Does the template stand on the town base: notes make buildings (Neon Nocturne, Living City) or a recipe is a building (village, manor, realm). */
export function templateHasCity(template: WorldTemplate): boolean {
  return templateHasTown(template);
}

/** A city fills a compact world this many times wider than the template's plate: no empty rim round the built land. */
export const CITY_SPAN = 2.4;
/** A city with its own urban norm (New York: Manhattan blocks, avenues, a funfair estate) is laid out for a wider world. */
export const URBAN_CITY_SPAN = 6;
/** A farm hamlet has few lanes and wide gaps (`keepEvery`): it needs more ground than a built-up town to hold its houses. */
export const HAMLET_CITY_SPAN = 3;
/** Largest world of a city, in plate metres. */
export const CITY_MAX_SIZE = 84;

/** A reef or a realm (I41): objects grow in patches, so the world is wider than the plate too, less than a city. */
export const GROUNDED_SPAN = 2;
export const GROUNDED_MAX_SIZE = 48;

/** Does the template grow objects on the ground in patches (seabed life, castles, enchanted forests)? */
function hasGroundedLife(template: WorldTemplate): boolean {
  const kinds = [
    ...(template.mappings ?? []).map((m) => m.spawn),
    ...(template.scenery ?? []).map((s) => s.kind),
    ...(template.recipes ?? []).map((r) => `recipe:${r.name}`),
  ];
  return kinds.some((k) => k in BENTHIC_THEME);
}

/** How many times wider than its plate the world of a template is (1, `CITY_SPAN` for a city, `GROUNDED_SPAN` for a reef or realm). */
export function worldSpan(template: WorldTemplate): number {
  // Capped: the plan has thousands of spots per 10 000 square units, so a template with a big plate is not widened as much.
  if (templateHasCity(template)) return Math.max(1, Math.min(template.id in URBAN_NORM ? URBAN_CITY_SPAN : template.generators?.plan === 'hamlet' ? HAMLET_CITY_SPAN : CITY_SPAN, CITY_MAX_SIZE / Math.max(1, template.terrain.size)));
  // A reef, a realm, or any open world (sky, space, air): objects stand in patches over a wider world than the plate.
  if (hasGroundedLife(template) || groundedKindsOf(template).length > 0) return Math.max(1, Math.min(GROUNDED_SPAN, GROUNDED_MAX_SIZE / Math.max(1, template.terrain.size)));
  return 1;
}

/** Side of the area the music fills, in plate metres: everything is placed, drawn and walked inside it. */
export function worldSize(template: WorldTemplate): number {
  return template.terrain.size * worldSpan(template);
}

/**
 * How the landmark bridges are proportioned against the town they stand in (reused by every template; `bridgeSpecOf`).
 * The values are multipliers of the bridge as modelled for the small streets of a town (1 = that model).
 */
export interface BridgeSpec {
  /** Tower Bridge towers: along the bridge, across it and in height. */
  readonly towerAlong: number;
  readonly towerAcross: number;
  readonly towerUp: number;
  /** Suspension bridge towers: height and thickness along the bridge, depth of the stiffening truss (modelled metres, 0.032 in a town). */
  readonly pylonUp: number;
  readonly pylonWide: number;
  readonly truss: number;
  /** Gate towers of masonry bridges (gothic): along the bridge and in height, so a tower stays small against the houses. */
  readonly gateAlong: number;
  readonly gateUp: number;
}

/**
 * Bridge proportions from the size of the streets, which follow the size of the buildings: a town (streets of 0.15) keeps
 * the plain model; a city with real streets (0.9 and up) gets massive towers and a deep truss, growing smoothly with the
 * street scale so any template, with or without an urban norm, stays in proportion with its houses and towers.
 * `override` lets a template tune any value.
 */
export function bridgeSpecOf(streetHalf: number, override: Partial<BridgeSpec> = {}): BridgeSpec {
  const f = Math.min(1, Math.max(0, (streetHalf / STREET_HALF - 1) / 5)); // 0 on a town street, 1 on a Manhattan one
  return {
    towerAlong: 1 + 4 * f,
    towerAcross: 1 + 2 * f,
    towerUp: 1 + 2 * f,
    pylonUp: 1 + 1.6 * f,
    pylonWide: 1 + 0.9 * f,
    truss: 0.032 + 0.15 * f,
    gateAlong: 0.7 + 0.3 * f,
    gateUp: 0.55 + 0.45 * f,
    ...override,
  };
}

/** Height of the ends of a bridge above the street, and how much its deck rises at the middle: a bridge is an arch (plate metres). */
export const BRIDGE_END_Y = 0.012;
export const BRIDGE_RISE = 0.075;

/**
 * Bridges are modelled at street scale and then drawn this much taller and wider (about the ends of the deck), so
 * they stand against the towers and houses of the town; the height of a deck for traffic and walkers includes it.
 */
export const BRIDGE_VSCALE = 2.2;
export const BRIDGE_WSCALE = 2.1;

/** Height of the deck of a bridge at `u` along its street, as drawn (with `BRIDGE_VSCALE`). Pure. */
export function bridgeDeckY(bridge: Pick<Bridge, 'from' | 'to'> & { readonly style?: BridgeStyle }, u: number): number {
  return BRIDGE_END_Y + (bridgeDeckRaw(bridge, u) - BRIDGE_END_Y) * BRIDGE_VSCALE;
}

/** The deck height before `BRIDGE_VSCALE`: a half sine from end to end, per style. Pure. */
export function bridgeDeckRaw(bridge: Pick<Bridge, 'from' | 'to'> & { readonly style?: BridgeStyle }, u: number): number {
  const s = Math.min(1, Math.max(0, (u - bridge.from) / Math.max(1e-6, bridge.to - bridge.from)));
  const hump = Math.sin(Math.PI * s);
  switch (bridge.style) {
    case 'tower':
      return BRIDGE_END_Y + 0.045 * Math.min(1, hump * 4); // level between the towers, ramps at the ends
    case 'suspension':
      return BRIDGE_END_Y + 0.03 * hump; // a long, shallow rise
    case 'stone':
      return BRIDGE_END_Y + 0.085 * hump; // the humpback of a masonry bridge
    case 'gothic':
      return BRIDGE_END_Y + 0.07 * hump;
    case 'timber':
      return BRIDGE_END_Y + 0.025 * hump;
    default:
      return BRIDGE_END_Y + BRIDGE_RISE * hump;
  }
}

/** A bridge at least this long (plate metres) of a modern city becomes a landmark, alternating the Golden Gate and the Tower Bridge. */
export const LANDMARK_BRIDGE_MIN = 1.1;
function styleBridges(bridges: Bridge[], theme: BridgeTheme): Bridge[] {
  const centre = (b: Bridge): number => Math.hypot(b.axis === 'x' ? (b.from + b.to) / 2 : b.at, b.axis === 'x' ? b.at : (b.from + b.to) / 2);
  const order = bridges.map((b, i) => ({ i, d: centre(b) })).filter((e) => !bridges[e.i]!.closed).sort((p, q) => p.d - q.d || p.i - q.i);
  const style = new Map<number, BridgeStyle>();
  order.forEach((e, rank) => {
    const len = bridges[e.i]!.to - bridges[e.i]!.from;
    // a modern city has two landmarks (the Golden Gate nearest the centre, then Tower Bridge), concrete arches elsewhere
    if (theme === 'city') style.set(e.i, len >= LANDMARK_BRIDGE_MIN ? (rank % 2 === 0 ? 'suspension' : 'tower') : 'arch'); // the roads out of the city: the two landmarks, alternately
    else if (theme === 'gothic') style.set(e.i, len >= 0.9 && rank % 3 !== 2 ? 'gothic' : 'stone');
    else if (theme === 'timber') style.set(e.i, rank % 3 === 1 ? 'stone' : 'timber');
    else style.set(e.i, rank % 3 === 2 ? 'timber' : 'stone');
  });
  return bridges.map((b, i) => ({ ...b, style: style.get(i) ?? 'arch' }));
}

/** The river ring: a gentle wobble, wide in a city, with the town inside it and the mountains outside. */
function buildRiver(seed: number, half: number, theme: BridgeTheme, width = 1, outer?: number, shape?: { readonly lobes: number; readonly amp: number }): River {
  const rng = mulberry32(hashSeed(seed, 'river'));
  const halfWidth = (theme === 'city' ? 1.2 : 1.0) * width;
  if (outer) {
    // The inner bank stays where `width` puts it; the river widens outward until `outer` (a share of the half size), near the mountains.
    const inner = half * 0.84 - halfWidth;
    const wide = Math.max(halfWidth, (outer * half - inner) / 2);
    return { radius: inner + wide, halfWidth: wide, amp: shape?.amp ?? uniform(rng, 0.15, 0.4), lobes: shape?.lobes ?? 2 + Math.floor(rng() * 3), phase: rng() * Math.PI * 2 };
  }
  const amp = uniform(rng, 0.15, 0.4);
  const lobes = 2 + Math.floor(rng() * 3);
  return { radius: half * 0.84, halfWidth, amp: shape?.amp ?? amp, lobes: shape?.lobes ?? lobes, phase: rng() * Math.PI * 2 };
}

/** Does the template have a zoo (a recipe named `zoo_gate`)? */
export const templateHasZoo = (template: Pick<WorldTemplate, 'recipes'>): boolean => template.recipes.some((r) => r.name === 'zoo_gate');

/** The land values a template sets itself (`generators.land`, null = the engine default). */
export function landOverrideOf(template: Pick<WorldTemplate, 'generators'>): Partial<LandNorm> {
  return definedOnly(template.generators?.land ?? {}) as Partial<LandNorm>;
}

/** The city of a world: streets in a grid with traffic lights at the crossings (the traffic follows them, `traffic.ts`). */
export function cityOf(template: WorldTemplate, seed: number): City {
  const norm = URBAN_NORM[template.id];
  const zoned = !norm && templateIsCity(template) && !template.generators?.plan && ZONED_CITIES.has(template.id);
  const city = buildCity(seed, worldSize(template), false, norm ? URBAN_CELLS : templateIsCity(template) ? CELLS : TOWN_CELLS, templateHasZoo(template), bridgeThemeOf(template), norm, landOverrideOf(template), roadOverrideOf(template), norm ? undefined : (template.generators?.plan ?? undefined), zoned); // the street grid is the only road network of a city
  const own = template.generators?.bridge;
  const rail = definedOnly(template.generators?.rail ?? {});
  const hasBridge = !!own && Object.keys(definedOnly(own)).length > 0;
  if (!hasBridge && Object.keys(rail).length === 0) return city;
  // The cached city is shared: the template's own proportions and track go on a copy (the views read `bridgeSpec` and `rail` when they draw).
  return {
    ...city,
    bridgeSpec: hasBridge ? bridgeSpecOf(city.streetHalf, { ...norm?.bridge, ...definedOnly(own) } as Partial<BridgeSpec>) : city.bridgeSpec,
    rail: { ...DEFAULT_RAIL, ...rail },
  };
}

/** The street values a template sets itself (`generators.roads`, null = the engine default). */
export function roadOverrideOf(template: Pick<WorldTemplate, 'generators'>): Partial<RoadNorm> {
  return definedOnly(template.generators?.roads ?? {}) as Partial<RoadNorm>;
}

const definedOnly = (o: Readonly<Record<string, number | null | undefined>>): Record<string, number> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as Record<string, number>;

/** Big things that stand in the parks: equalizer needles, hills, crystals. */
const MONUMENT_KINDS: ReadonlySet<string> = new Set(['spike', 'terrain_ridge', 'crystal', 'cluster']);

export function isCityKind(kind: ShapeKind): 'building' | 'garden' | 'monument' | 'roadside' | null {
  if (kind === 'building') return 'building';
  const town = townClassOf(kind);
  if (town) return town;
  if (MONUMENT_KINDS.has(kind)) return 'monument';
  return kind === 'tree' || kind === 'conifer' || kind === 'bush' ? 'garden' : null;
}

/** Position `(x, z)` relative to a lake as 0 (centre) … 1 (shore); > 1 is dry land. */
export function lakeLevel(lake: Lake, x: number, z: number, margin = 0): number {
  const c = Math.cos(lake.rot);
  const s = Math.sin(lake.rot);
  const dx = x - lake.cx;
  const dz = z - lake.cz;
  const u = (dx * c + dz * s) / (lake.rx + margin);
  const v = (-dx * s + dz * c) / (lake.rz + margin);
  return Math.hypot(u, v);
}

export function inLake(city: Pick<City, 'lakes'> & { readonly river?: River | null }, x: number, z: number, margin = 0): boolean {
  return city.lakes.some((l) => lakeLevel(l, x, z, margin) < 1) || (city.river ? riverLevel(city.river, x, z, margin) < 1 : false);
}

const cache = new Map<string, City>();

export function buildCity(seed: number, size: number, rings = true, cells = CELLS, withZoo = false, theme: BridgeTheme = 'city', norm?: UrbanNorm, landOverride?: Partial<LandNorm>, roadOverride?: Partial<RoadNorm>, planId?: PlanId, zoned = false): City {
  const plan: BasePlan = planOf(planId);
  const planned = plan.id !== 'ring';
  const landBase: LandNorm | undefined = planned && plan.land ? { river: 1, mountainR: 1, mountainH: 1, ...norm?.land, ...plan.land } : norm?.land;
  const landNorm: LandNorm | undefined = landOverride && Object.keys(landOverride).length ? { ...(landBase ?? { river: 1, mountainR: 1, mountainH: 1 }), ...landOverride } : landBase;
  const key = `${seed}:${size}:${rings}:${cells}:${withZoo}:${theme}:${norm ? `${norm.pitch}/${norm.streetHalf}/${norm.sidewalk}/${norm.avenue?.pitch ?? ''}/${norm.avenue?.streetHalf ?? ''}/${norm.land?.river ?? ''}/${norm.land?.riverOuter ?? ''}/${JSON.stringify(norm.bridge ?? {})}` : ''}:${JSON.stringify(landOverride ?? {})}:${JSON.stringify(roadOverride ?? {})}:${planned ? plan.id : ''}:${zoned ? 'zoned' : ''}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const half = (size / 2) * PLATE_INSET;
  const rng = mulberry32(hashSeed(seed, 'city'));
  const roads: RoadNetwork | null = rings ? buildRoads(seed, size) : null;
  const roadDist = (x: number, z: number): number => (roads ? nearestRoad(roads, x, z).dist : Infinity);
  // A template with its own urban norm (`URBAN_BLOCK_PITCH`) cuts big, equal lots like a city; without one, two cells per side means a town.
  const townMode = cells === TOWN_CELLS && !norm;
  const blockPitch = roadOverride?.pitch ?? norm?.pitch ?? (townMode ? TOWN_BLOCK_PITCH : BLOCK_PITCH);
  const streetHalf = roadOverride?.streetHalf ?? norm?.streetHalf ?? STREET_HALF;
  const sidewalkW = roadOverride?.sidewalk ?? norm?.sidewalk ?? SIDEWALK;
  const cellsPerSide = Math.max(2, Math.round((2 * half) / blockPitch));
  const avenueHalf = norm?.avenue?.streetHalf ?? streetHalf;
  const edge = half - streetHalf - 0.04;
  const pitch = (2 * edge) / cellsPerSide;
  // A plan keeps only every k-th street (the one nearest the centre stays): fewer, longer streets and bigger blocks.
  const thin = (all: number[]): number[] => {
    if (plan.keepEvery <= 1) return all;
    const mid = all.reduce((best, v, i) => (Math.abs(v) < Math.abs(all[best]!) ? i : best), 0);
    return all.filter((_, i) => (i - mid) % plan.keepEvery === 0);
  };
  const lines = thin(Array.from({ length: cellsPerSide + 1 }, (_, i) => -edge + i * pitch)); // the cross streets (along x), at these z
  // The avenues (along z) are fewer and wider: blocks are rectangles, long along x.
  const avenueCells0 = norm?.avenue ? Math.max(2, Math.round((2 * half) / norm.avenue.pitch)) : cellsPerSide;
  const edgeX = half - avenueHalf - 0.04;
  const linesX = norm?.avenue ? thin(Array.from({ length: avenueCells0 + 1 }, (_, i) => -edgeX + (i * 2 * edgeX) / avenueCells0)) : lines; // at these x
  const avenueCells = linesX.length - 1;
  const rowCells = lines.length - 1;
  const streets: Street[] = [...lines.map((at) => ({ axis: 'x' as const, at })), ...linesX.map((at) => ({ axis: 'z' as const, at }))];

  // The river ring (a town or a city, not a boulevard plate); the town lies inside it, beach included.
  const river = rings ? null : buildRiver(seed, half, theme, landNorm?.river, landNorm?.riverOuter, planned ? plan.river : undefined);
  const limit = river ? river.radius - river.amp - river.halfWidth - BEACH_WIDTH : half;
  // The built disc of the plan; the rest, up to the river, is farmland.
  const built = planned && river ? limit * plan.town : limit;
  const walls: CityWall[] = !planned || !river ? [] : plan.walls.map((w) => ({ radius: w.at * built, amp: w.at * river.amp, lobes: river.lobes, phase: river.phase, height: w.height, thick: w.thick, tower: w.tower }));
  const keep = planned ? plan.keep : 0;
  const paths: RoadPath[] = planned ? buildPaths(plan.paths, built, keep, seed) : [];
  const free = planned && !!plan.free;
  const clearOfPaths = (x: number, z: number, radius: number): boolean => paths.length === 0 || nearestPath(paths, x, z).edge >= radius;
  const nearWall = (x: number, z: number): boolean => {
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    return walls.some((w) => Math.abs(r - wallRadius(w, a)) < w.thick + 0.32);
  };
  // Lakes: in dry spots clear of the boulevards, away from the very centre (none inside a ringed town: it has its river).
  const lakes: Lake[] = [];
  const wanted = river ? 0 : 2 + Math.floor(rng() * 2);
  for (let attempt = 0; attempt < 120 && lakes.length < wanted; attempt += 1) {
    const rx = uniform(rng, 0.8, 1.35);
    const rz = rx * uniform(rng, 0.55, 0.85);
    const cx = uniform(rng, -half + rx + 0.5, half - rx - 0.5);
    const cz = uniform(rng, -half + rx + 0.5, half - rx - 0.5);
    if (Math.hypot(cx, cz) < half * 0.3) continue;
    if (Math.hypot(cx, cz) > half * 0.92) continue; // the world is a disc: a lake stays inside its rim
    const lake: Lake = { cx, cz, rx, rz, rot: uniform(rng, -0.6, 0.6) };
    const clear = roadDist(cx, cz) > ROAD_HALF_WIDTH + rx + 0.3;
    const apart = lakes.every((o) => Math.hypot(o.cx - cx, o.cz - cz) > o.rx + rx + 0.8);
    if (clear && apart) lakes.push(lake);
  }
  const wet = (x: number, z: number, margin: number): boolean => inLake({ lakes, river }, x, z, margin);

  // Bridges where a street crosses water. With a river ring only the two central streets (four roads out of the town)
  // get one; every other street is cut at the beach.
  const bridges: Bridge[] = [];
  const nearest0 = (values: readonly number[]): number => [...values].sort((p, q) => Math.abs(p) - Math.abs(q))[0]!;
  const reachU = river ? Math.max(half, river.radius + river.amp + river.halfWidth + BEACH_WIDTH + 0.5) : half; // a street runs on until it is across the river, even beyond the plate
  const exitAt = { x: nearest0(lines), z: nearest0(linesX) }; // the street of each axis nearest the centre
  for (const street of streets) {
    const at = (u: number): [number, number] => (street.axis === 'x' ? [u, street.at] : [street.at, u]);
    if (river && street.at !== exitAt[street.axis]) {
      for (const dir of [-1, 1]) {
        for (let u = 0; Math.abs(u) <= half; u += dir * 0.04) {
          const [x, z] = at(u);
          if (Math.hypot(x, z) >= limit - 0.02) {
            bridges.push({ axis: street.axis, at: street.at, from: dir < 0 ? -half - 0.1 : u, to: dir < 0 ? u : half + 0.1, style: 'arch', closed: true });
            break;
          }
        }
      }
      continue;
    }
    let from: number | null = null;
    const step = 0.04;
    for (let u = -reachU; u <= reachU + step; u += step) {
      const [x, z] = at(u);
      const water = wet(x, z, (street.axis === 'x' ? streetHalf : avenueHalf) + 0.08); // the asphalt is 2 * STREET_HALF wide: a street that only grazes the water is bridged too, never laid over it
      if (water && from === null) from = u;
      if ((!water || u > reachU) && from !== null) {
        bridges.push({ axis: street.axis, at: street.at, from: from - 0.1, to: u + 0.1, style: 'arch' });
        from = null;
      }
    }
  }

  const blocks: Block[] = [];
  const lots: Lot[] = [];
  const gardens: Garden[] = [];
  const reach = Math.hypot(half, half);
  const blockRng = mulberry32(hashSeed(seed, 'city-blocks'));
  // The zoo takes a whole block (four lots in one): the one near a third of the way out, clear of lakes and roads.
  let zooAt: [number, number] | null = null;
  if (withZoo && rowCells >= 3) {
    let best = Infinity;
    for (let i = 0; i < avenueCells; i += 1) {
      for (let j = 0; j < rowCells; j += 1) {
        const bx0 = linesX[i]!;
        const bx1 = linesX[i + 1]!;
        const bz0 = lines[j]!;
        const bz1 = lines[j + 1]!;
        const cx = (bx0 + bx1) / 2;
        const cz = (bz0 + bz1) / 2;
        const far = Math.hypot(cx, cz) / Math.hypot(half, half);
        const corners: Array<[number, number]> = [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1], [cx, cz]];
        if (far < 0.18 || far > 0.6 || Math.hypot(bx1, bz1) > half || Math.hypot(bx0, bz0) > half || Math.hypot(bx1, bz0) > half || Math.hypot(bx0, bz1) > half) continue;
        if (corners.some(([x, z]) => wet(x, z, 0.5) || roadDist(x, z) < ROAD_HALF_WIDTH + 0.3)) continue;
        const score = Math.abs(far - 0.34) + (i * 7 + j * 3) * 1e-6;
        if (score < best) {
          best = score;
          zooAt = [i, j];
        }
      }
    }
  }
  // The funfair (cities with an urban norm only) takes another whole block, about half way out and away from the zoo.
  let funAt: [number, number] | null = null;
  if (norm && rowCells >= 3) {
    let best = Infinity;
    for (let i = 0; i < avenueCells; i += 1) {
      for (let j = 0; j < rowCells; j += 1) {
        if (zooAt && zooAt[0] === i && zooAt[1] === j) continue;
        const bx0 = linesX[i]!;
        const bx1 = linesX[i + 1]!;
        const bz0 = lines[j]!;
        const bz1 = lines[j + 1]!;
        const cx = (bx0 + bx1) / 2;
        const cz = (bz0 + bz1) / 2;
        const far = Math.hypot(cx, cz) / Math.hypot(half, half);
        const corners: Array<[number, number]> = [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1], [cx, cz]];
        if (far < 0.25 || far > 0.65 || Math.hypot(bx1, bz1) > half || Math.hypot(bx0, bz0) > half || Math.hypot(bx1, bz0) > half || Math.hypot(bx0, bz1) > half) continue;
        if (corners.some(([x, z]) => wet(x, z, 0.5) || roadDist(x, z) < ROAD_HALF_WIDTH + 0.3)) continue;
        const away = zooAt ? Math.hypot(cx - (linesX[zooAt[0]]! + linesX[zooAt[0] + 1]!) / 2, cz - (lines[zooAt[1]]! + lines[zooAt[1] + 1]!) / 2) : 0;
        const score = Math.abs(far - 0.45) - away * 0.02 + (i * 5 + j * 11) * 1e-6;
        if (score < best) {
          best = score;
          funAt = [i, j];
        }
      }
    }
  }
  let funfair: ZooEstate | null = null;
  let zoo: ZooEstate | null = null;
  const innerX = free ? 0.04 : avenueHalf + sidewalkW; // from an avenue to the lots (a free plan has no avenue: the old grid lines leave no gap)
  const innerZ = free ? 0.04 : streetHalf + sidewalkW;
  for (let i = 0; i < avenueCells; i += 1) {
    for (let j = 0; j < rowCells; j += 1) {
      const x0 = linesX[i]!;
      const x1 = linesX[i + 1]!;
      const z0 = lines[j]!;
      const z1 = lines[j + 1]!;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (river && Math.hypot(mx, mz) > river.radius - river.amp - river.halfWidth) continue; // beyond the river there is no town
      const far = Math.hypot(mx, mz) / reach;
      const isZoo = zooAt !== null && zooAt[0] === i && zooAt[1] === j;
      const isFun = funAt !== null && funAt[0] === i && funAt[1] === j;
      // A zoned city: downtown in the middle, stores along the two main streets and in a ring round downtown, homes beyond.
      const onMain = Math.abs(z0 - exitAt.x) < 1e-6 || Math.abs(z1 - exitAt.x) < 1e-6 || Math.abs(x0 - exitAt.z) < 1e-6 || Math.abs(x1 - exitAt.z) < 1e-6;
      const zone: CityZone = far < DOWNTOWN_FAR ? 'downtown' : onMain || far < COMMERCIAL_FAR ? 'commercial' : 'residential';
      const park = !isZoo && !isFun && far > 0.12 && blockRng() < (zoned ? ZONE_PARK[zone] : 0.16);
      if (isZoo || isFun) blockRng(); // the sequence of the other blocks stays what it was
      blocks.push({ x0, x1, z0, z1, park, ...(isZoo || isFun ? { zoo: true } : {}), ...(zoned ? { zone } : {}) });
      if (isFun) {
        const gate = Math.abs(mx) >= Math.abs(mz) ? (mx > 0 ? 0 : 1) : mz > 0 ? 2 : 3;
        funfair = { x0: x0 + innerX, x1: x1 - innerX, z0: z0 + innerZ, z1: z1 - innerZ, gate };
        continue;
      }
      if (isZoo) {
        const gate = Math.abs(mx) >= Math.abs(mz) ? (mx > 0 ? 0 : 1) : mz > 0 ? 2 : 3; // toward the town centre
        zoo = { x0: x0 + innerX, x1: x1 - innerX, z0: z0 + innerZ, z1: z1 - innerZ, gate };
        continue;
      }
      // A shopping centre takes the whole block, its car park included, and faces the town centre.
      if (zoned && !park && zone === 'commercial' && far > DOWNTOWN_FAR + 0.02 && mulberry32(hashSeed(seed, `mall:${i}:${j}`))() < MALL_SHARE) {
        const px0 = x0 + innerX;
        const px1 = x1 - innerX;
        const pz0 = z0 + innerZ;
        const pz1 = z1 - innerZ;
        const corners: Array<[number, number]> = [[px0, pz0], [px1, pz0], [px0, pz1], [px1, pz1]];
        if (corners.every(([x, z]) => Math.hypot(x, z) <= built && !wet(x, z, 0.2) && roadDist(x, z) > ROAD_HALF_WIDTH + 0.28)) {
          const alongZ = Math.abs(mz) >= Math.abs(mx);
          const yaw = alongZ ? (mz > 0 ? Math.PI : 0) : mx > 0 ? -Math.PI / 2 : Math.PI / 2; // the front (+z of the model) toward the centre
          const gate = alongZ ? (mz > 0 ? 2 : 3) : mx > 0 ? 0 : 1;
          const key = Math.hypot(mx, mz) * (0.8 + 0.4 * mulberry32(hashSeed(seed, `mall-key:${i}:${j}`))());
          lots.push({ x: mx, z: mz, yaw, district: 'mid', variant: MALL_VARIANT, key, plot: { x0: px0, x1: px1, z0: pz0, z1: pz1 }, gate });
          continue;
        }
      }
      const variants = new Map<string, number>();
      // Plots are not all the same: a block in a town is cut where the block's own seed says, so the plots are wider or narrower.
      const split = mulberry32(hashSeed(seed, `split:${i}:${j}`));
      const cut = (span: number, inner: number): number[] => {
        const total = span - 2 * inner;
        if (!townMode && !norm) return Array.from({ length: cells }, () => total / cells);
        const f = norm ? 0.34 + 0.32 * split() : 0.44 + 0.12 * split(); // a city block is cut where its own seed says: wide and narrow lots, never a chessboard
        const count = norm ? Math.max(2, Math.round(total / URBAN_LOT)) : planned && plan.lotWidth > 0 ? Math.max(2, Math.round(total / plan.lotWidth)) : 2; // a long block side of a city holds more lots
        if (count === 2) return [total * f, total * (1 - f)];
        const weights = Array.from({ length: count }, () => 0.6 + 0.8 * split());
        const sum = weights.reduce((u, v) => u + v, 0);
        return weights.map((w) => (total * w) / sum);
      };
      const cw = cut(x1 - x0, innerX);
      const cd = cut(z1 - z0, innerZ);
      const offX = cw.map((_, n) => cw.slice(0, n).reduce((u, v) => u + v, 0));
      const offZ = cd.map((_, n) => cd.slice(0, n).reduce((u, v) => u + v, 0));
      const cellsX = cw.length;
      const cellsZ = cd.length;
      for (let a = 0; a < cellsX; a += 1) {
        for (let b = 0; b < cellsZ; b += 1) {
          const w = cw[a]!;
          const d = cd[b]!;
          const x = x0 + innerX + offX[a]! + w / 2;
          const z = z0 + innerZ + offZ[b]! + d / 2;
          if (Math.hypot(x, z) > built) continue; // the world is a disc, not a square: no lot in the corners (nor beyond the river)
          if (wet(x, z, 0.35)) continue;
          if (keep > 0 && Math.hypot(x, z) < keep + 0.3) continue; // the plinth of the keep
          if (walls.length > 0 && nearWall(x, z)) continue; // a wall is not built over
          if (!clearOfPaths(x, z, LOT_ROAD_CLEAR)) continue; // nor over a road: the widest house (`TOWN_MAX_FOOTPRINT`) stays beside it
          if (roadDist(x, z) < ROAD_HALF_WIDTH + 0.08 + 0.2) continue;
          const r = Math.hypot(x, z) / reach;
          const band = planned && plan.bands ? (plan.bands.find((b) => Math.hypot(x, z) / built <= b.upTo) ?? plan.bands[plan.bands.length - 1]!) : null;
          const district: District = band ? band.district : r < 0.26 ? 'core' : r < 0.58 ? 'mid' : 'edge';
          const cellRng = mulberry32(hashSeed(seed, `cell:${i}:${j}:${a}:${b}`));
          const ragged = r * reach * (0.55 + 0.9 * cellRng()); // a wide ragged edge: the music builds towers all over the disc, denser in the middle
          // Not every cell is built: dense in the core, scattered at the edge; the rest is garden or open yard.
          const isBuilt = !park && cellRng() < (zoned ? ZONE_BUILT[zone] : band ? band.built : BUILT_SHARE[district]);
          // Trees stand in the parks and in the gardens of outlying houses only: never between the towers of the core or the middle ring.
          const yardDraw = park || isBuilt ? 1 : cellRng(); // same draws as before, so the lots keep their places
          // A zoned park is mostly lawn and paths: trees stand in about a third of it, one per spot.
          const lawn = zoned && park && cellRng() > ZONED_PARK_TREES;
          if (lawn) continue;
          const garden = park || (!isBuilt && (zoned ? zone === 'residential' && yardDraw < YARD_SHARE : district === 'edge' && yardDraw < GARDEN_SHARE));
          if (!isBuilt && !garden) continue;
          if (garden) {
            const spots = park && !zoned ? 2 : 1;
            for (let k = 0; k < spots; k += 1) {
              const gx = x + (k - (spots - 1) / 2) * w * 0.5 + (cellRng() - 0.5) * w * 0.2;
              const gz = z + (cellRng() - 0.5) * d * 0.2;
              if (park && townMode && Math.hypot(gx - mx, gz - mz) < TOWN_PARK_CLEAR) continue; // the middle of a town park is the monument's
              if (!clearOfPaths(gx, gz, GARDEN_ROAD_CLEAR)) continue; // a tree, a stall or a well never stands on a road
              gardens.push({ x: gx, z: gz, key: ragged + k * 0.01 });
            }
            continue;
          }
          const facesX = a === 0 || a === cellsX - 1;
          const facesZ = b === 0 || b === cellsZ - 1;
          const faceX = facesX && (!facesZ || cellRng() < 0.5);
          // No two neighbours alike: the variant is drawn again (a few times) when a lot beside it already has it.
          const draw = (): number => (zoned ? zoneVariant(zone, cellRng()) : pickVariant(district, cellRng(), !!norm));
          let variant = draw();
          for (let tries = 0; tries < 6 && (variants.get(`${i}:${j}:${a - 1}:${b}`) === variant || variants.get(`${i}:${j}:${a}:${b - 1}`) === variant); tries += 1) {
            variant = draw();
          }
          variants.set(`${i}:${j}:${a}:${b}`, variant);
          // A lot is not dead centre: it slides inside its cell (never toward the street) and turns a little, so houses do not line up.
          const slide = (edgeLow: boolean, edgeHigh: boolean, size: number): number => {
            const d = (cellRng() - 0.5) * 0.12 * size;
            return edgeLow ? Math.abs(d) : edgeHigh ? -Math.abs(d) : d;
          };
          const jx = slide(a === 0, a === cellsX - 1, w);
          const jz = slide(b === 0, b === cellsZ - 1, d);
          if (!clearOfPaths(x + jx, z + jz, LOT_ROAD_CLEAR)) continue; // the slide may carry the house toward a road
          const flip = cellRng() < 0.5 ? Math.PI : 0;
          const radial = planned && plan.orient === 'radial';
          // A radial plan turns every house toward the centre (the keep), so the houses stand in rings; a grid plan turns them toward their street.
          const alongPath = planned && plan.orient === 'path';
          const yaw = alongPath ? nearestPath(paths, x + jx, z + jz).angle + flip + (cellRng() - 0.5) * 0.2 : radial ? Math.atan2(-(x + jx), -(z + jz)) + (cellRng() - 0.5) * 0.18 : (faceX ? Math.PI / 2 : 0) + flip + (cellRng() - 0.5) * 0.12;
          const px0 = x0 + innerX + offX[a]!;
          const pz0 = z0 + innerZ + offZ[b]!;
          const gate = a === 0 ? 0 : a === cellsX - 1 ? 1 : b === 0 ? 2 : 3;
          lots.push(radial || alongPath || free ? { x: x + jx, z: z + jz, yaw, district, variant, key: ragged } : { x: x + jx, z: z + jz, yaw, district, variant, key: ragged, plot: { x0: px0, x1: px0 + w, z0: pz0, z1: pz0 + d }, gate });
        }
      }
    }
  }
  lots.sort((p, q) => p.key - q.key);
  gardens.sort((p, q) => p.key - q.key);
  const monuments: Garden[] = [];
  blocks.forEach((block, n) => {
    if (!block.park) return;
    const mx = (block.x0 + block.x1) / 2;
    const mz = (block.z0 + block.z1) / 2;
    if (wet(mx, mz, 0.6) || roadDist(mx, mz) < ROAD_HALF_WIDTH + 0.5) return;
    const spread = (block.x1 - block.x0) * 0.2;
    // A town park holds one monument (one fountain), in the middle; a city park has four spots for its needles and crystals.
    const spots: ReadonlyArray<readonly [number, number]> = townMode ? [[0, 0]] : [[-1, -1], [1, 1], [-1, 1], [1, -1]];
    for (const [dx, dz] of spots) {
      if (!clearOfPaths(mx + dx * spread, mz + dz * spread, MONUMENT_ROAD_CLEAR)) continue; // a fountain never stands on a road
      monuments.push({ x: mx + dx * spread, z: mz + dz * spread, key: Math.hypot(mx, mz) + n * 1e-4 });
    }
  });
  if (keep > 0) monuments.push({ x: 0, z: 0, key: -1 }); // the keep stands first, in the middle
  monuments.sort((p, q) => p.key - q.key);

  const lights: TrafficLight[] = [];
  const offX = avenueHalf + sidewalkW * 0.5;
  const offZ = streetHalf + sidewalkW * 0.5;
  for (const sx of linesX) {
    for (const sz of lines) {
      if (free) break; // a free plan has no grid streets: the signals are at the ring × spoke crossings below
      if (wet(sx, sz, 0.3) || Math.hypot(sx, sz) > limit) continue;
      if (roadDist(sx, sz) < ROAD_HALF_WIDTH + 0.2) continue;
      const phase = signalPhase(sx, sz);
      for (const cx of [-1, 1] as const) {
        for (const cz of [-1, 1] as const) {
          const x = sx + cx * offX;
          const z = sz + cz * offZ;
          if (Math.hypot(x, z) > limit) continue;
          // The pole stands at the right of the road, past the stop line: the corners with cx * cz < 0 face the x streets.
          lights.push({ x, z, axis: cx * cz < 0 ? 0 : 1, facing: Math.atan2(-cx, -cz), key: Math.hypot(x, z), phase });
        }
      }
    }
  }

  // Free plans: a signal at every ring × spoke crossing (the only crossings with traffic), four poles on a frame turned to the ring.
  if (free) {
    for (const c of pathCrossings(paths)) {
      if (wet(c.x, c.z, 0.3) || Math.hypot(c.x, c.z) > limit) continue;
      const ringHalf = paths[c.ring]!.half;
      const phase = signalPhase(c.x, c.z);
      const offT = (paths[c.spoke]!.half + sidewalkW * 0.5) / Math.max(0.5, c.sin); // along the ring, clear of the spoke
      const offN = ringHalf + sidewalkW * 0.5; // across the ring
      const nx = -c.tz; // right of the ring's heading (x right, z down), as the lane is
      const nz = c.tx;
      for (const a of [-1, 1] as const) {
        for (const b of [-1, 1] as const) {
          const x = c.x + a * offT * c.tx + b * offN * nx;
          const z = c.z + a * offT * c.tz + b * offN * nz;
          lights.push({ x, z, axis: a * b < 0 ? 0 : 1, facing: Math.atan2(c.x - x, c.z - z), key: Math.hypot(x, z), phase });
        }
      }
    }
  }
  // Street furniture: placed on the sidewalk, well clear of crossings, traffic lights and street lamps.
  const roadside: Roadside[] = [];
  const lamps = lampSpots({ streets: free ? [] : streets, half, limit, streetHalf, avenueHalf, paths });
  const sideZ = streetHalf + sidewalkW * 0.78;
  const sideX = avenueHalf + sidewalkW * 0.78;
  for (const [n, block] of blocks.entries()) {
    // A zoned city keeps its adverts where people shop: one spot a side downtown and on the commercial avenues, a few
    // residential blocks, none in the parks.
    if (zoned && (block.park || (block.zone === 'residential' && mulberry32(hashSeed(seed, `ads:${n}`))() > RESIDENTIAL_ADS))) continue;
    for (const t of zoned ? ([0.5] as const) : ([0.25, 0.5, 0.75] as const)) {
      const sides: Array<[number, number, number]> = [
        [block.x0 + sideX, block.z0 + (block.z1 - block.z0) * t, -Math.PI / 2],
        [block.x1 - sideX, block.z0 + (block.z1 - block.z0) * t, Math.PI / 2],
        [block.x0 + (block.x1 - block.x0) * t, block.z0 + sideZ, Math.PI],
        [block.x0 + (block.x1 - block.x0) * t, block.z1 - sideZ, 0],
      ];
      for (const [x, z, yaw] of sides) {
        if (Math.hypot(x, z) > Math.min(half * 0.97, limit) || wet(x, z, 0.4)) continue;
        if (lights.some((l) => Math.hypot(l.x - x, l.z - z) < 0.35)) continue;
        if (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 0.30)) continue;
        if (!clearOfPaths(x, z, ROADSIDE_ROAD_CLEAR)) continue; // on the kerb of a grid street, never on a ring road or a spoke
        roadside.push({ x, z, yaw, key: Math.hypot(x, z) + (yaw + 4) * 1e-3 });
      }
    }
  }
  roadside.sort((p, q) => p.key - q.key);

  const city: City = { half, streets: free ? [] : streets, streetHalf, avenueHalf, sidewalk: sidewalkW, land: landNorm ?? { river: 1, mountainR: 1, mountainH: 1 }, propScale: norm?.props ?? 1, transitScale: norm?.transit ?? 1, rail: DEFAULT_RAIL, blocks, zoo, funfair, lakes, bridges: styleBridges(bridges, theme), river, limit, lots, gardens, monuments, roadside, lights, maxRadius: half, bridgeSpec: bridgeSpecOf(streetHalf, norm?.bridge), reach: river ? Math.max(half, river.radius + river.amp + river.halfWidth + BEACH_WIDTH + 1) : half, plan: plan.id, built, walls, keep, paths, free, ...(zoned ? { zoned } : {}) };
  cache.set(key, city);
  return city;
}

/** Variants of a city with its own urban norm: the nine of every city plus eight more (bank, church, glass slab, balcony block, tenement, stepped tower, garage, townhouse row). */
const URBAN_VARIANT_TABLE: Readonly<Record<District, readonly [number, number][]>> = {
  core: [[0, 0.12], [4, 0.22], [7, 0.32], [8, 0.42], [14, 0.54], [11, 0.66], [2, 0.72], [9, 0.78], [15, 0.84], [12, 0.92], [3, 1]],
  mid: [[2, 0.12], [12, 0.24], [13, 0.36], [5, 0.46], [3, 0.54], [9, 0.6], [15, 0.66], [11, 0.72], [6, 0.8], [10, 0.86], [16, 0.93], [1, 1]],
  edge: [[1, 0.2], [16, 0.42], [13, 0.56], [10, 0.64], [6, 0.74], [3, 0.84], [2, 0.92], [5, 1]],
};

function zoneVariant(zone: CityZone, u: number): number {
  return ZONE_VARIANTS[zone].find(([, upTo]) => u <= upTo)![0];
}

function pickVariant(district: District, u: number, urban = false): number {
  if (urban) return URBAN_VARIANT_TABLE[district].find(([, upTo]) => u <= upTo)![0];
  const table: Readonly<Record<District, readonly [number, number][]>> = {
    core: [[0, 0.22], [4, 0.4], [7, 0.58], [2, 0.74], [8, 0.86], [3, 1]],
    mid: [[2, 0.22], [3, 0.38], [0, 0.48], [7, 0.58], [8, 0.66], [6, 0.78], [5, 0.9], [1, 1]],
    edge: [[1, 0.35], [5, 0.58], [3, 0.7], [6, 0.82], [2, 1]],
  };
  return table[district].find(([, upTo]) => u <= upTo)![0];
}

/**
 * The spot of the k-th item of a class (`total` items in all) in a ranked pool: the ranking is spread over the items,
 * so the whole town is covered whatever the song; when there are more items than spots the spots are reused.
 */
export function rankedSpot<T>(pool: readonly T[], ordinal: number, total: number): T | null {
  if (pool.length === 0) return null;
  const n = pool.length;
  const index = total <= n ? Math.floor(((ordinal + 0.5) * n) / Math.max(1, total)) : ordinal % n;
  return pool[Math.min(n - 1, index)]!;
}

/** Radius of the part of the town that exists at time `t`: it leads the buildings a little and covers everything by the end. */
export function cityFront(city: Pick<City, 'maxRadius'>, t: number, durationSec: number): number {
  const p = Math.min(1, Math.max(0, t / Math.max(1, durationSec * 0.85)));
  return city.maxRadius * Math.min(1.05, 0.08 + 1.0 * Math.sqrt(p));
}

/** Signal of a crossing, as on a real road: green, then yellow, then red for one street while the other has its turn. */
export const SIGNAL_GREEN = 8;
export const SIGNAL_YELLOW = 2;
export const SIGNAL_CYCLE = 22; // two turns of 11 s: 8 green + 2 yellow + 1 all red

/** Phase of the crossing of two streets (seconds): the same for every light of the crossing. */
export function signalPhase(sx: number, sz: number): number {
  const v = Math.sin(Math.round(sx * 100) * 12.9898 + Math.round(sz * 100) * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * SIGNAL_CYCLE;
}

/** Colors of a traffic light at time `t` (seconds): 0 red, 1 yellow, 2 green. Axis 0 is the streets along x. */
export function signalColor(axis: 0 | 1, t: number, phase: number): 0 | 1 | 2 {
  const c = (((t + phase + (axis === 1 ? SIGNAL_CYCLE / 2 : 0)) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  return c < SIGNAL_GREEN ? 2 : c < SIGNAL_GREEN + SIGNAL_YELLOW ? 1 : 0;
}

/** Footprints (plate metres) in a city, where a car must be smaller than a house and fit its lane. */
/** Seconds over which the extra buildings of a note are built one after another. */
export const COMPANION_SPREAD_SEC = 2.4;

export const CITY_FOOTPRINT: Readonly<Record<string, number>> = { car: 0.17, bicycle: 0.1, tree: 0.3, conifer: 0.28, bush: 0.22 };

/** Position `t` in beats from the sorted beat times (extrapolated at the ends; seconds when there is no grid). */
export function beatPosition(beats: readonly number[], t: number): number {
  const n = beats.length;
  if (n < 2) return t * 2;
  let lo = 0;
  let hi = n - 1;
  if (t <= beats[0]!) return (t - beats[0]!) / (beats[1]! - beats[0]!);
  if (t >= beats[hi]!) return hi + (t - beats[hi]!) / (beats[hi]! - beats[hi - 1]!);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (beats[mid]! <= t) lo = mid;
    else hi = mid;
  }
  return lo + (t - beats[lo]!) / (beats[hi]! - beats[lo]!);
}

/** Footprint of a recipe on the town base (`town.ts`): the recipe's own width scaled down to a lot, a garden spot or a park. */
export function townFootprint(kind: ShapeKind, recipeFootprint: number): number | undefined {
  if (!kind.startsWith('recipe:')) return undefined;
  // Every recipe of a town shrinks by the same factor, so a ghost stays smaller than the house it haunts.
  return Math.min(TOWN_MAX_FOOTPRINT[townClassOf(kind) ?? 'free'], recipeFootprint * TOWN_RECIPE_SCALE);
}

/** The spots of a town class: lots for buildings, garden spots, park spots, sidewalk spots. */
export function poolOf(city: City, cls: 'building' | 'garden' | 'monument' | 'roadside'): readonly { readonly x: number; readonly z: number }[] {
  return cls === 'building' ? city.lots : cls === 'garden' ? city.gardens : cls === 'monument' ? city.monuments : city.roadside;
}

/** Share of the lots, monument and garden spots a town really uses: the rest stays open (a square, a lawn), so houses never stand wall to wall. */
const USED_SHARE: Readonly<Record<'building' | 'garden' | 'monument' | 'roadside', number>> = { building: 0.9, garden: 0.9, monument: 0.8, roadside: 1 };
const sparseCache = new WeakMap<object, unknown[]>();
/** The spots a town uses, in their original order: a fixed, well-spread share (no two spots in a row are both dropped). */
function sparse<T extends { readonly x: number; readonly z: number }>(pool: readonly T[], cls: keyof typeof USED_SHARE): readonly T[] {
  const share = USED_SHARE[cls];
  if (share >= 1) return pool;
  const cached = sparseCache.get(pool);
  if (cached) return cached as T[];
  const kept: T[] = [];
  let credit = 0.5;
  for (const spot of pool) {
    if ((spot as { variant?: number }).variant === MALL_VARIANT) {
      kept.push(spot); // a shopping centre is a landmark of its block: never left out
      continue;
    }
    credit += share;
    if (credit >= 1) {
      credit -= 1;
      kept.push(spot);
    }
  }
  sparseCache.set(pool, kept);
  return kept;
}


/** The spots a town really uses for a class (a share of `poolOf`): the notes, the companions and the sites all index this pool. */
export function townPool(city: City, cls: 'building' | 'garden' | 'monument' | 'roadside'): readonly { readonly x: number; readonly z: number }[] {
  return sparse(cls === 'building' ? transitFreeLots(city) : poolOf(city, cls), cls);
}


/** One piece of a plot fence: centre, rotation, length along its side, and whether it is the gate. */
export interface FenceSegment {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly length: number;
  readonly gate: boolean;
}

/** Length of one fence piece and of the gate (plate metres), and how far the fence line stands inside the plot edge. */
export const FENCE_PIECE = 0.38;
export const GATE_LENGTH = 0.3;
const FENCE_INSET = 0.03;
/** Most plots fenced in a town: a fence is a model, and a town has hundreds of lots. */
export const MAX_FENCED_PLOTS = 48;

/** The fence round a lot's whole plot (house, yard): four sides, the street side with a gate in the middle. Pure in the lot. */
export function lotFence(lot: Lot): FenceSegment[] {
  const p = lot.plot;
  if (!p) return [];
  const x0 = p.x0 + FENCE_INSET;
  const x1 = p.x1 - FENCE_INSET;
  const z0 = p.z0 + FENCE_INSET;
  const z1 = p.z1 - FENCE_INSET;
  const out: FenceSegment[] = [];
  const side = (ax: number, az: number, bx: number, bz: number, gate: boolean): void => {
    const alongX = az === bz;
    const len = alongX ? Math.abs(bx - ax) : Math.abs(bz - az);
    const yaw = alongX ? 0 : Math.PI / 2;
    const at = (t: number): [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t];
    const add = (from: number, to: number, isGate: boolean): void => {
      const [mx, mz] = at((from + to) / 2 / len);
      out.push({ x: mx, z: mz, yaw, length: to - from, gate: isGate });
    };
    if (gate) {
      const half = (len - GATE_LENGTH) / 2;
      add(0, half, false);
      add(half, half + GATE_LENGTH, true);
      add(half + GATE_LENGTH, len, false);
      return;
    }
    const n = Math.max(1, Math.round(len / FENCE_PIECE));
    for (let i = 0; i < n; i += 1) add((len * i) / n, (len * (i + 1)) / n, false);
  };
  const g = lot.gate;
  side(x0, z0, x0, z1, g === 0); // -x side
  side(x1, z0, x1, z1, g === 1); // +x side
  side(x0, z0, x1, z0, g === 2); // -z side
  side(x0, z1, x1, z1, g === 3); // +z side
  return out;
}

/** The indices (in the town's building pool) of the plots that are fenced: a fixed share, spread, at most `MAX_FENCED_PLOTS`. */
export function fencedLots(city: City): ReadonlySet<number> {
  const pool = townPool(city, 'building') as readonly Lot[];
  const out = new Set<number>();
  for (let i = 0; i < pool.length && out.size < MAX_FENCED_PLOTS; i += 1) {
    const h = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    if (pool[i]!.plot && h < 0.4) out.add(i);
  }
  return out;
}

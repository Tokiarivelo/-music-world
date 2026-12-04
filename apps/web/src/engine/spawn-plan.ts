/**
 * Spawn plan (requirements 1.1–1.5): computed once per (analysis, template, seed); everything per-frame is derived
 * from it by `worldStateAt`. The plan is plain data (JSON-comparable) and is never mutated after creation.
 */
import {
  DURATION_FULL_BEATS,
  EIGHTH_MIN_BEATS,
  EMISSIVE_BASE,
  EMISSIVE_VELOCITY_SCALE,
  KIND_HEIGHT,
  MIN_GROW_SEC,
  QUARTER_MIN_BEATS,
  RECIPE_HEIGHT,
  SCENERY_LANDED_AT,
  SCENERY_VELOCITY_MAX,
  SCENERY_VELOCITY_MIN,
  PIANO_HIGH_MIDI,
  PIANO_LOW_MIDI,
  STAFF_U_MAX,
  STAFF_U_MIN,
} from './constants';
import { DEFAULT_LAYOUT, pitchFraction, placeNote, zonesFor, type LayoutMode, type ZoneRect } from './layout';
import { mapNote, type MappedNote } from './mapping';
import { MOVING_KINDS } from './motion';
import { vehicleLanding } from './crowd';
import { buildRoads, clearOfRoads, templateHasRoads } from './roads';
import {
  BUILDING_VARIANT_HEIGHT,
  cityOf,
  worldSize,
  CONSTRUCTION_SEC,
  isCityKind,
  townPool,
  templateHasCity,
  ZONED_CITIES,
  settleOffStreets,
  townFootprint,
} from './city';
import { noteStream, uniform } from './prng';
import { TOWN_RECIPE_SCALE, gardenGrowOf, groundedKindsOf, templateIsCity } from './town';
import { layoutOf, reefKind, rotationOf, reefOf, reefSpot, themeOf, worldPlanKind } from './world-plan';
import { jitterHex, recipeScale, variantLook } from './recipe-scale';
import { applyEdits, linesOf, staffUOfSnapped, MAIN_LINE_ID, type LayoutEdits, type StaffLine } from './edits';
import { buildStaffPath, lineOffsetY, type StaffPath } from './staff';
import type { EngineAnalysis, GlyphKind, NoteEvent, PaletteRole, ShapeKind, Stem, Vec3, WorldTemplate } from './types';

export interface SpawnRecord {
  readonly index: number;
  readonly noteId: string;
  /** Instrument of the note (I5 layers); null for template scenery. */
  readonly stem: Stem | null;
  /** Voice line of the note (I9); `main` for the analysis staff and for scenery. */
  readonly line: string;
  /** Height of the note's line above the main staff, in metres (0 for `main`). */
  readonly lineY: number;
  /** The note's own color (`#rrggbb`) when the user set one, else null. */
  readonly colorHex: string | null;
  readonly kind: ShapeKind;
  /** Instance slot within its kind: `indexWithinKind % budget` (the oldest slot is reused, requirement 1.5). */
  readonly slot: number;
  readonly onset: number;
  readonly duration: number;
  readonly velocity: number;
  readonly midi: number;
  /** Vertical position on the staff (0 = bottom line, 1 = top line). */
  readonly staffU: number;
  readonly glyph: GlyphKind;
  /** Time the note lands (onset + fall duration), and how long its structure grows. */
  readonly landAt: number;
  readonly growSec: number;
  readonly target: Vec3;
  /** Rotation of a fixed object about the vertical axis (houses face their street), and its look (building variant). */
  readonly yaw: number;
  readonly variant: number;
  /**
   * City objects stand on spots of the city plan (`siteFrom` ≤ spot < `siteTo`, in the pool of their class). The first one
   * is `target` and the slot of the record; the others are built one after another around it, so the few hundred notes of
   * a song cover a whole town. Both are 0 outside a city.
   */
  readonly siteFrom: number;
  readonly siteTo: number;
  /** A rainbow note: whatever it touches blinks in rainbow colours (a seeded share of the notes). */
  readonly rainbow: boolean;
  readonly height: number;
  readonly emissive: number;
  /** Fixed palette role, or null for the default gradient (primary → accent → secondary) at `colorT`. */
  readonly colorRole: PaletteRole | null;
  /** Own color of the structure when its rule says `colorRole: "line"` (the line or note color), else null. */
  readonly structureHex: string | null;
  readonly colorT: number;
  readonly groupId: string | null;
}

/** All records of one kind, by onset; `landTimes` is sorted because the fall duration is constant. */
export interface KindTrack {
  readonly kind: ShapeKind;
  readonly recordIndices: readonly number[];
  readonly landTimes: readonly number[];
  /** Every record stands on its own spot of the city: slots are unique, so nothing is ever overwritten (and never dropped). */
  readonly sited?: boolean;
}

/** One chord: its notes' structures are linked by a light arc (requirement 1.3). */
export interface ChordGroup {
  readonly id: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
  /** When the last member has landed. */
  readonly landAt: number;
  readonly recordIndices: readonly number[];
}

export interface SpawnPlan {
  readonly seed: number;
  readonly durationSec: number;
  readonly records: readonly SpawnRecord[];
  readonly onsets: readonly number[];
  readonly tracks: readonly KindTrack[];
  readonly groups: readonly ChordGroup[];
  readonly kicks: readonly number[];
  readonly beats: readonly number[];
  readonly energy: { readonly times: readonly number[]; readonly values: readonly number[] };
  readonly staff: StaffPath;
  /** Voice lines in display order, with their height in metres (`main` first unless reordered). */
  readonly lines: readonly (StaffLine & { readonly offsetY: number })[];
  readonly budget: number;
  /** Records `[0, sceneryCount)` are template scenery (standing before the first note), the rest are notes. */
  readonly sceneryCount: number;
  readonly lookahead: number;
  readonly fallDuration: number;
  readonly template: WorldTemplate;
  /** Arrangement of the structures (viewer choice). */
  readonly layout: LayoutMode;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function staffUOf(midi: number): number {
  return clamp(staffUOfSnapped(midi), STAFF_U_MIN, STAFF_U_MAX);
}

/** Glyph by duration relative to the beat (requirement 3.4). */
export function glyphOf(durationSec: number, tempoBpm: number): GlyphKind {
  const beats = durationSec / (60 / Math.max(1, tempoBpm));
  if (beats >= QUARTER_MIN_BEATS) return 'quarter';
  if (beats >= EIGHTH_MIN_BEATS) return 'eighth';
  return 'sixteenth';
}

function heightFactor(note: NoteEvent, mapped: MappedNote, tempoBpm: number): number {
  switch (mapped.heightFrom) {
    case 'duration':
      return clamp(note.duration / ((60 / Math.max(1, tempoBpm)) * DURATION_FULL_BEATS), 0, 1);
    case 'pitch':
      return pitchFraction(note.midi, mapped.pitchRange);
    default:
      return clamp(note.velocity, 0, 1);
  }
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function byOnset(a: NoteEvent, b: NoteEvent): number {
  return a.time - b.time || a.midi - b.midi || compareIds(a.id, b.id);
}

function sortedUnique(values: readonly number[]): number[] {
  return [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);
}

function kindSize(kind: ShapeKind, template: WorldTemplate): { base: number; extra: number } {
  if (!kind.startsWith('recipe:')) return KIND_HEIGHT[kind] ?? RECIPE_HEIGHT;
  const { heightScale } = recipeScale(template, kind);
  return { base: RECIPE_HEIGHT.base * heightScale, extra: RECIPE_HEIGHT.extra * heightScale };
}

/**
 * Template scenery as records that landed long before t = 0: same placement rule as a note (seeded, inside the zones of
 * its kind) with a random pitch column, so a new seed rearranges the whole scene. Pure, deterministic per seed.
 */
/** Half footprint of a fixed object, to keep it clear of the roads (plate metres). */
/** Space left between an object and the edge of a street (plate units). */
const STREET_CLEAR_MARGIN = 0.04;
const FIXED_RADIUS: Readonly<Record<string, number>> = { terrain_ridge: 0.45, building: 0.25, tree: 0.28, conifer: 0.26, bush: 0.2, spike: 0.35, crystal: 0.15, cluster: 0.2 };

/** Where an object lands: the point, how it is turned, which building variant it is and a factor on its height. */
export interface Placed {
  readonly target: Vec3;
  readonly yaw: number;
  readonly variant: number;
  readonly heightMul: number;
  /** Minimum duration of the growth (a house is built over seconds, not over the length of a note). */
  readonly minGrowSec: number;
  readonly siteFrom: number;
  readonly siteTo: number;
}

type Placer = (kind: ShapeKind, at: () => Vec3) => Placed;

/** Where a fixed object really stands: its landing point pushed out of the roads, so a car never meets it (I38). */
function roadSettler(template: WorldTemplate, seed: number): (kind: ShapeKind, at: Vec3) => Vec3 {
  if (!templateHasRoads(template)) return (_kind, at) => at;
  const network = buildRoads(seed, worldSize(template));
  const half = worldSize(template) / 2;
  return (kind, at) => {
    if (MOVING_KINDS.has(kind)) return at;
    const radius = kind.startsWith('recipe:') ? recipeScale(template, kind).footprint / 2 : (FIXED_RADIUS[kind] ?? 0.25);
    const p = clearOfRoads(network, at.x, at.z, radius, half);
    return { x: p.x, y: at.y, z: p.z };
  };
}

/**
 * The placer of a plan. In a city template (I39) buildings, trees and bushes take the lots and gardens of the city plan,
 * ranked from the centre outwards so the music builds the town over the whole plate; everything else (and every other
 * template) keeps the zone placement. `totals` are the number of objects of each class, to spread them over the ranking.
 */
function placerFor(
  template: WorldTemplate,
  seed: number,
  totals: { building: number; garden: number; monument: number; roadside: number },
  themeTotals: ReadonlyMap<string, number> = new Map(),
): Placer {
  const settleRoads = roadSettler(template, seed);
  const town = templateHasCity(template);
  const townCity = town ? planCity(template, seed) : null;
  // In a town an object also stays off the streets of its plan (grid streets, ring roads, spokes, lanes), not only off the boulevards.
  const settle = (kind: ShapeKind, at: Vec3): Vec3 => {
    const p = settleRoads(kind, at);
    if (!townCity || MOVING_KINDS.has(kind)) return p;
    const radius = (kind.startsWith('recipe:') ? (townFootprint(kind, recipeScale(template, kind).footprint) ?? recipeScale(template, kind).footprint) / 2 : (FIXED_RADIUS[kind] ?? 0.25)) + STREET_CLEAR_MARGIN;
    const q = settleOffStreets(townCity, p.x, p.z, radius);
    return { x: q.x, y: p.y, z: q.z };
  };
  const plain = (kind: ShapeKind, at: () => Vec3): Placed => ({
    target: settle(kind, at()),
    yaw: 0,
    variant: 0,
    heightMul: town && kind.startsWith('recipe:') ? TOWN_RECIPE_SCALE : 1, // one scale for every recipe of a town: ghosts do not tower over houses
    minGrowSec: 0,
    siteFrom: 0,
    siteTo: 0,
  });
  if (['reef', 'realm'].includes(worldPlanKind(template))) {
    // Seabed life grows in the patches of the reef plan (kelp forests, coral gardens, sandy flats, the wreck), from the centre out.
    const reef = reefOf(template, seed);
    const seenTheme = new Map<string, number>();
    const directed = layoutOf(template) !== null; // a layout fills each patch with the kinds of its steps
    return (kind, at) => {
      const theme = themeOf(kind);
      if (!theme) return plain(kind, at);
      const group = directed ? kind : theme;
      const ordinal = seenTheme.get(group) ?? 0;
      seenTheme.set(group, ordinal + 1);
      const spot = reefSpot(reef, kind, ordinal, themeTotals.get(group) ?? 1, seed, `${kind}:${ordinal}`);
      return { ...plain(kind, () => spot ?? at()), yaw: spot ? (ordinal * 2.399963) % (Math.PI * 2) : 0 };
    };
  }
  if (!templateHasCity(template)) {
    // Any other world (sky, space, air): its objects stand in patches over the whole world, from the centre outwards.
    const open = groundedKindsOf(template);
    if (open.length === 0) return plain;
    const world = reefOf(template, seed);
    const seen = new Map<string, number>();
    return (kind, at) => {
      if (!open.includes(kind)) return plain(kind, at);
      const ordinal = seen.get(kind) ?? 0;
      seen.set(kind, ordinal + 1);
      const spot = reefSpot(world, kind, ordinal, themeTotals.get(kind) ?? 1, seed, `${kind}:${ordinal}`);
      return { ...plain(kind, () => spot ?? at()), yaw: spot ? (ordinal * 2.399963) % (Math.PI * 2) : 0 };
    };
  }
  const city = planCity(template, seed);
  const seen = { building: 0, garden: 0, monument: 0, roadside: 0 };
  return (kind, at) => {
    const cls = isCityKind(kind);
    if (cls === null) return plain(kind, at);
    const pool = townPool(city, cls);
    if (pool.length === 0) return plain(kind, at);
    const ordinal = seen[cls];
    seen[cls] += 1;
    const total = Math.max(1, totals[cls]);
    // Fewer objects than spots: each owns a share of the ranking (built one after another); more: spots are reused.
    const from = total < pool.length ? Math.floor((ordinal * pool.length) / total) : ordinal % pool.length;
    const alone = cls === 'roadside' && !!city.zoned; // a zoned city: one advert or sign per note, not a whole row of them
    const to = total < pool.length && !alone ? Math.max(from + 1, Math.floor(((ordinal + 1) * pool.length) / total)) : from + 1;
    const spot = pool[from]!;
    const lot = cls === 'building' ? (spot as (typeof city.lots)[number]) : null;
    const side = cls === 'roadside' ? (spot as (typeof city.roadside)[number]) : null;
    const authored = kind.startsWith('recipe:'); // a recipe of the template stands on the base at the size of the base
    return {
      target: { x: spot.x, y: 0, z: spot.z },
      yaw: lot ? lot.yaw : side ? side.yaw : authored ? (ordinal * 2.399963) % (Math.PI * 2) : 0,
      variant: lot && !authored ? lot.variant : 0,
      heightMul: authored ? TOWN_RECIPE_SCALE : lot ? (BUILDING_VARIANT_HEIGHT[lot.variant] ?? 1) : cls === 'garden' ? gardenGrowOf(template) : 1,
      minGrowSec: cls === 'building' && !authored ? CONSTRUCTION_SEC : 0,
      siteFrom: from,
      siteTo: to,
    };
  };
}

/** Kinds that the plan of a city decides (the notes do not): they are built where the plan says. */
const PLAN_KINDS: ReadonlySet<string> = new Set(['building', 'tree', 'conifer', 'bush', 'car', 'bicycle']);
/** What a falling note becomes where it lands on the plan: building on a lot, tree or bush in a garden, car on a road. */
const PLAN_MIX: readonly (readonly [ShapeKind, number])[] = [
  ['building', 0.3],
  ['tree', 0.2],
  ['conifer', 0.08],
  ['bush', 0.14],
  ['car', 0.25],
  ['bicycle', 0.03],
];
/** The city of a plan, built once per template and seed (the placer and the lot count both need it). */
const CITIES = new WeakMap<WorldTemplate, Map<number, ReturnType<typeof cityOf>>>();
function planCity(template: WorldTemplate, seed: number): ReturnType<typeof cityOf> {
  const bySeed = CITIES.get(template) ?? new Map<number, ReturnType<typeof cityOf>>();
  CITIES.set(template, bySeed);
  const cached = bySeed.get(seed) ?? cityOf(template, seed);
  bySeed.set(seed, cached);
  return cached;
}
/**
 * Adverts of a zoned city (`ZONED_CITIES`): a note that builds one of them builds any of them, drawn per note, so every
 * song gets screens, holograms, columns and billboards whatever the pitch of its notes (weights sum to 1).
 */
const AD_MIX: readonly (readonly [ShapeKind, number])[] = [
  ['recipe:led_screen', 0.34],
  ['recipe:hologram', 0.26],
  ['recipe:ad_column', 0.24],
  ['recipe:billboard', 0.16],
];

/** The adverts of `AD_MIX` this template has (a zoned city only; empty otherwise). */
function adMixOf(template: WorldTemplate): readonly (readonly [ShapeKind, number])[] {
  if (!ZONED_CITIES.has(template.id)) return [];
  const own = new Set(template.recipes.map((r) => `recipe:${r.name}`));
  return AD_MIX.filter(([kind]) => own.has(kind));
}

function adKind(mix: readonly (readonly [ShapeKind, number])[], seed: number, noteId: string, kind: ShapeKind): ShapeKind {
  if (mix.length === 0 || !mix.some(([k]) => k === kind)) return kind;
  const total = mix.reduce((n, [, w]) => n + w, 0);
  const u = noteStream(seed, `${noteId}:ad`)() * total;
  let acc = 0;
  for (const [k, w] of mix) {
    acc += w;
    if (u < acc) return k;
  }
  return mix[mix.length - 1]![0];
}

/** What a note becomes when every lot of a literal city already holds a building. */
const OVERFLOW_KINDS: readonly ShapeKind[] = ['tree', 'car', 'bush', 'car', 'conifer'];
/** Share of the notes that are rainbow notes. */
const RAINBOW_SHARE = 0.14;

/** Kinds the plan of this template places on its base: the built-ins of a city, the classed recipes of a town. */
function isPlanned(template: WorldTemplate, kind: ShapeKind): boolean {
  return templateIsCity(template) ? PLAN_KINDS.has(kind) : isCityKind(kind) !== null;
}

function plannedKind(template: WorldTemplate, seed: number, noteId: string, mapped: ShapeKind, index: number): ShapeKind {
  if (!isPlanned(template, mapped)) return mapped; // clouds, planes, needles, hills, ghosts and dragons keep their rule
  // The director's mix, in order, when it wrote one for this city (kinds the plan places only).
  const rotation = rotationOf(template)?.filter((k) => isPlanned(template, k));
  if (rotation && rotation.length > 0) return rotation[index % rotation.length]!;
  if (!templateIsCity(template)) return mapped; // a town keeps the choice of its own rules: pitch picks the building
  const u = noteStream(seed, `${noteId}:plan`)();
  let acc = 0;
  for (const [kind, weight] of PLAN_MIX) {
    acc += weight;
    if (u < acc) return kind;
  }
  return 'bush';
}

function sceneryRecords(
  template: WorldTemplate,
  seed: number,
  fallDuration: number,
  zonesOf: (kind: ShapeKind) => ZoneRect[],
  layout: LayoutMode,
  place: Placer,
): Omit<SpawnRecord, 'index' | 'slot'>[] {
  const records: Omit<SpawnRecord, 'index' | 'slot'>[] = [];
  let n = 0;
  for (const item of template.scenery) {
    if (templateIsCity(template) && PLAN_KINDS.has(item.kind)) continue; // a city starts empty: the notes build it
    for (let i = 0; i < item.count; i += 1, n += 1) {
      const id = `scenery:${n}:${item.kind}`;
      const rng = noteStream(seed, `${id}:attributes`);
      const midi = Math.floor(uniform(rng, PIANO_LOW_MIDI, PIANO_HIGH_MIDI));
      const velocity = uniform(rng, SCENERY_VELOCITY_MIN, SCENERY_VELOCITY_MAX);
      const size = kindSize(item.kind, template);
      const placed = place(item.kind, () => placeNote(seed, id, midi, null, zonesOf(item.kind), layout));
      records.push({
        noteId: id,
        stem: null,
        line: MAIN_LINE_ID,
        lineY: 0,
        colorHex: null,
        kind: item.kind,
        onset: SCENERY_LANDED_AT - fallDuration,
        duration: 0,
        velocity,
        midi,
        staffU: STAFF_U_MIN,
        glyph: 'quarter',
        landAt: SCENERY_LANDED_AT,
        growSec: Math.max(MIN_GROW_SEC, placed.minGrowSec),
        target: placed.target,
        yaw: placed.yaw,
        variant: placed.variant,
        siteFrom: placed.siteFrom,
        siteTo: placed.siteTo,
        rainbow: false,
        height: (size.base + size.extra * rng()) * placed.heightMul,
        emissive: EMISSIVE_BASE + EMISSIVE_VELOCITY_SCALE * velocity,
        colorRole: null,
        structureHex: null,
        colorT: rng(),
        groupId: null,
      });
    }
  }
  return records;
}

type PlacedObject = NonNullable<WorldTemplate['layout']>['placed'][number];

/** The note each music-built placed object (`appear: "notes"`) takes: spread evenly over the `noteCount` sorted onsets. */
export function placedNoteIndices(placedCount: number, noteCount: number): number[] {
  if (noteCount <= 0) return [];
  return Array.from({ length: placedCount }, (_, k) => Math.min(noteCount - 1, Math.round(((k + 1) * noteCount) / (placedCount + 1))));
}

/** A hand-placed object as a record; `note` (its host note) makes it fall and grow like the objects of notes. */
function placedRecord(template: WorldTemplate, fallDuration: number, o: PlacedObject, note: NoteEvent | null): Omit<SpawnRecord, 'index' | 'slot'> {
  const size = kindSize(o.kind, template);
  const look = variantLook(template, o.kind, o.variant);
  const unit = noteStream(template.layout?.seed ?? 0, `jitter:${o.id}`)() * 2 - 1;
  const velocity = note ? clamp(note.velocity, 0, 1) : 0.5;
  const midi = note ? note.midi : Math.floor((PIANO_LOW_MIDI + PIANO_HIGH_MIDI) / 2);
  return {
    noteId: `scenery:placed:${o.id}`,
    stem: null,
    line: MAIN_LINE_ID,
    lineY: 0,
    colorHex: o.color === null ? null : jitterHex(o.color, look.jitter, unit),
    kind: o.kind,
    onset: note ? note.time : SCENERY_LANDED_AT - fallDuration,
    duration: 0,
    velocity,
    midi,
    staffU: note ? staffUOf(note.midi) : STAFF_U_MIN,
    glyph: 'quarter',
    landAt: note ? note.time + fallDuration : SCENERY_LANDED_AT,
    growSec: note ? Math.max(MIN_GROW_SEC, note.duration) : MIN_GROW_SEC,
    target: { x: o.x, y: o.y, z: o.z },
    yaw: (o.yaw * Math.PI) / 180,
    variant: o.variant,
    siteFrom: 0,
    siteTo: 0,
    rainbow: false,
    height: (size.base + size.extra * 0.5) * o.scale * look.height,
    emissive: EMISSIVE_BASE + EMISSIVE_VELOCITY_SCALE * velocity,
    colorRole: null,
    structureHex: null,
    colorT: 0.5,
    groupId: null,
  } satisfies Omit<SpawnRecord, 'index' | 'slot'>;
}

/**
 * Objects a creator placed by hand (map creator). `appear: "start"` ones stand from the first frame, fully grown;
 * `appear: "notes"` ones are built by the music (see `placedNoteIndices`) and come back in `byNote`, keyed by the
 * index of the note whose onset they take. Without any note they stand from the start.
 */
function placedRecords(
  template: WorldTemplate,
  fallDuration: number,
  notes: readonly NoteEvent[],
): { start: Omit<SpawnRecord, 'index' | 'slot'>[]; byNote: Map<number, Omit<SpawnRecord, 'index' | 'slot'>[]> } {
  const placed = template.layout?.placed ?? [];
  const music = placed.filter((o) => o.appear === 'notes');
  const hosts = placedNoteIndices(music.length, notes.length);
  const byNote = new Map<number, Omit<SpawnRecord, 'index' | 'slot'>[]>();
  const hostOf = new Map(music.map((o, k) => [o.id, hosts[k]] as const));
  const start: Omit<SpawnRecord, 'index' | 'slot'>[] = [];
  for (const o of placed) {
    const host = hostOf.get(o.id);
    if (host === undefined) {
      start.push(placedRecord(template, fallDuration, o, null));
      continue;
    }
    const list = byNote.get(host) ?? [];
    list.push(placedRecord(template, fallDuration, o, notes[host]!));
    byNote.set(host, list);
  }
  return { start, byNote };
}

export function buildSpawnPlan(
  analysisIn: EngineAnalysis,
  template: WorldTemplate,
  seedIn: number,
  edits?: LayoutEdits,
  layout: LayoutMode = DEFAULT_LAYOUT,
): SpawnPlan {
  const seed = template.layout?.seed ?? seedIn; // a map made by hand keeps its own seed
  const edited = edits ? applyEdits(analysisIn, edits) : null;
  const analysis = edited ? edited.analysis : analysisIn;
  const staff = buildStaffPath(template);
  const lines = linesOf(edits ?? { version: 1, lines: [], notes: [], added: [] }).map((l) => ({
    ...l,
    offsetY: lineOffsetY(staff, l.id === MAIN_LINE_ID ? 0 : l.height),
  }));
  const offsetOf = new Map(lines.map((l) => [l.id, l.offsetY]));
  const lineColor = new Map(lines.flatMap((l) => (l.color ? [[l.id, l.color] as const] : [])));
  const { lookahead, fallDuration } = template.staff;
  const budget = template.budget.instancesPerKind;
  const notes = [...analysis.notes].sort(byOnset);
  const chordIds = new Set(analysis.chords.map((c) => c.id));
  const zoneCache = new Map<ShapeKind, ZoneRect[]>();
  const trackIndices = new Map<ShapeKind, number[]>();
  const zonesOf = (kind: ShapeKind): ZoneRect[] => {
    const cached = zoneCache.get(kind) ?? zonesFor(kind, template);
    zoneCache.set(kind, cached);
    return cached;
  };
  const totals = { building: 0, garden: 0, monument: 0, roadside: 0 };
  const count = (kind: ShapeKind, n: number): void => {
    const cls = isCityKind(kind);
    if (cls !== null) totals[cls] += n;
  };
  const cityMode = templateHasCity(template);
  const reefMode = ['reef', 'realm'].includes(worldPlanKind(template));
  const ads = adMixOf(template);
  const plainKindOf = (note: NoteEvent, mapped: ShapeKind, index: number): ShapeKind =>
    cityMode ? adKind(ads, seed, note.id, plannedKind(template, seed, note.id, mapped, index)) : reefMode ? reefKind(template, seed, note.id, mapped, index) : mapped;
  // A building is built once: a town (a literal city or a village) has a fixed number of lots, so the notes beyond them become something else
  // instead of pulling a finished building down to build it again on the same lot.
  const overflow = new Set<number>();
  if (cityMode) {
    const city = planCity(template, seed);
    const lots = city ? townPool(city, 'building').length : 0;
    if (lots > 0) {
      let built = 0;
      notes.forEach((note, i) => {
        if (plainKindOf(note, mapNote(note, template, edited?.lineOf.get(note.id) ?? MAIN_LINE_ID).kind, i) !== 'building') return;
        if (built < lots) built += 1;
        else overflow.add(i);
      });
    }
  }
  const kindOf = (note: NoteEvent, mapped: ShapeKind, index: number): ShapeKind => {
    const kind = plainKindOf(note, mapped, index);
    return kind === 'building' && overflow.has(index) ? OVERFLOW_KINDS[index % OVERFLOW_KINDS.length]! : kind;
  };
  const themeTotals = new Map<string, number>();
  const countTheme = (kind: ShapeKind, n: number): void => {
    const theme = themeOf(kind);
    if (!theme) return;
    themeTotals.set(theme, (themeTotals.get(theme) ?? 0) + n);
    themeTotals.set(kind, (themeTotals.get(kind) ?? 0) + n); // the director's layout fills patches kind by kind
  };
  const openMode = !cityMode && !reefMode && groundedKindsOf(template).length > 0;
  if (reefMode || openMode) for (const item of template.scenery) countTheme(item.kind, item.count);
  for (const item of template.scenery) if (!(templateIsCity(template) && PLAN_KINDS.has(item.kind))) count(item.kind, item.count);
  for (const [i, note] of notes.entries()) {
    const planned = kindOf(note, mapNote(note, template, edited?.lineOf.get(note.id) ?? MAIN_LINE_ID).kind, i);
    count(planned, 1);
    if (reefMode || openMode) countTheme(planned, 1);
  }
  const claimSlot = (kind: ShapeKind, index: number): number => {
    const indices = trackIndices.get(kind) ?? [];
    trackIndices.set(kind, indices);
    const slot = indices.length % budget;
    indices.push(index);
    return slot;
  };

  const place = placerFor(template, seed, totals, themeTotals);
  /** A city object takes the slot of its first spot (spots are unique, so are slots); the others the next free slot. */
  const slotOf = (r: { siteFrom: number; siteTo: number }, claimed: number): number => (r.siteTo > r.siteFrom ? r.siteFrom : claimed);
  const placed0 = placedRecords(template, fallDuration, notes);
  const scenery = [...sceneryRecords(template, seed, fallDuration, zonesOf, layout, place), ...placed0.start].map(
    (r, index): SpawnRecord => ({ ...r, index, slot: slotOf(r, claimSlot(r.kind, index)) }),
  );
  const first = scenery.length;

  let nextIndex = first;
  const noteRecords = notes.flatMap((note, i): SpawnRecord[] => {
    const index = nextIndex++;
    const line = edited?.lineOf.get(note.id) ?? MAIN_LINE_ID;
    const mapped0 = mapNote(note, template, line);
    const mapped: MappedNote = { ...mapped0, kind: kindOf(note, mapped0.kind, i) };
    const zones = zonesOf(mapped.kind);
    const size = kindSize(mapped.kind, template);
    const velocity = clamp(note.velocity, 0, 1);
    const placed = place(mapped.kind, () => placeNote(seed, note.id, note.midi, mapped.pitchRange, zones, layout));
    const slot = slotOf(placed, claimSlot(mapped.kind, index));
    const record: SpawnRecord = {
      index,
      noteId: note.id,
      stem: note.stem,
      line,
      lineY: offsetOf.get(line) ?? 0,
      colorHex: edited?.colorOf.get(note.id) ?? lineColor.get(line) ?? null,
      kind: mapped.kind,
      slot,
      onset: note.time,
      duration: note.duration,
      velocity,
      midi: note.midi,
      staffU: staffUOf(note.midi),
      glyph: glyphOf(note.duration, analysis.tempoBpm),
      landAt: note.time + fallDuration,
      growSec: Math.max(MIN_GROW_SEC, note.duration, placed.minGrowSec),
      target: placed.target,
      yaw: placed.yaw,
      variant: placed.variant,
      siteFrom: placed.siteFrom,
      siteTo: placed.siteTo,
      rainbow: noteStream(seed, `${note.id}:rainbow`)() < RAINBOW_SHARE,
      height: (size.base + size.extra * heightFactor(note, mapped, analysis.tempoBpm)) * placed.heightMul,
      emissive: EMISSIVE_BASE + EMISSIVE_VELOCITY_SCALE * velocity,
      colorRole: mapped.colorRole === 'line' ? null : mapped.colorRole,
      structureHex: mapped.colorRole === 'line' ? (edited?.colorOf.get(note.id) ?? lineColor.get(line) ?? null) : null,
      colorT: pitchFraction(note.midi, mapped.pitchRange),
      groupId: note.chordId !== null && chordIds.has(note.chordId) ? note.chordId : null,
    };
    // Objects the music builds follow their note, so the onsets stay sorted and every kind lands in order.
    const built = (placed0.byNote.get(i) ?? []).map((r): SpawnRecord => {
      const at = nextIndex++;
      return { ...r, index: at, slot: slotOf(r, claimSlot(r.kind, at)) };
    });
    return [record, ...built];
  });
  const records = [...scenery, ...noteRecords];

  const tracks = [...trackIndices.entries()].map(([kind, recordIndices]) => ({
    kind,
    recordIndices,
    landTimes: recordIndices.map((i) => records[i]!.landAt),
    sited: recordIndices.every((i) => records[i]!.siteTo > records[i]!.siteFrom),
  }));

  const membersByChord = new Map<string, number[]>();
  for (const r of records) {
    if (r.groupId === null) continue;
    const list = membersByChord.get(r.groupId) ?? [];
    list.push(r.index);
    membersByChord.set(r.groupId, list);
  }
  const groups = [...analysis.chords]
    .sort((a, b) => a.time - b.time || compareIds(a.id, b.id))
    .flatMap((chord): ChordGroup[] => {
      const members = membersByChord.get(chord.id) ?? [];
      if (members.length === 0) return [];
      return [
        {
          id: chord.id,
          label: chord.label,
          start: chord.time,
          end: chord.time + chord.duration,
          landAt: Math.max(...members.map((i) => records[i]!.landAt)),
          recordIndices: members,
        },
      ];
    });

  const drumOnsets = notes.filter((n) => n.stem === 'drums').map((n) => n.time);
  const energy = [...analysis.energy].sort((a, b) => a.time - b.time);
  const plan: SpawnPlan = {
    seed,
    durationSec: analysis.durationSec,
    records,
    onsets: records.map((r) => r.onset),
    tracks,
    groups,
    // Kicks: drum-stem onsets when the analysis has drums, otherwise the beat grid.
    kicks: sortedUnique(drumOnsets.length > 0 ? drumOnsets : analysis.beats),
    beats: sortedUnique(analysis.beats),
    energy: { times: energy.map((e) => e.time), values: energy.map((e) => e.value) },
    staff,
    lines,
    budget,
    sceneryCount: first,
    lookahead,
    fallDuration,
    template,
    layout,
  };
  // A vehicle lands on its road and drives off from there: its target is where its lane is when it lands.
  const landed = [...records];
  let moved = false;
  for (const track of tracks) {
    if (track.kind !== 'car' && track.kind !== 'bicycle') continue;
    track.recordIndices.forEach((recordIndex, k) => {
      const r = landed[recordIndex]!;
      const spot = vehicleLanding(plan, track.kind, k, r.landAt);
      if (!spot) return;
      landed[recordIndex] = { ...r, target: { x: spot.x, y: 0, z: spot.z } };
      moved = true;
    });
  }
  return moved ? { ...plan, records: landed } : plan;
}

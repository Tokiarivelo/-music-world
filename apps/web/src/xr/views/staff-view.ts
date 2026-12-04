/**
 * StaffSystem and NoteSystem views (03-world-engine-core task 4.2; 04-default-template requirements 3 and 4): five
 * glowing lines along the staff path with a soft additive halo, a Bravura G clef at both ends, and Bravura note glyphs
 * (quarter, eighth, sixteenth) that slide to the playhead then fall, each with a halo quad. One InstancedMesh per
 * glyph kind plus one for all halos; glow comes from unlit additive materials (no post-processing).
 */
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Quaternion,
  type Texture,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isRecordShown } from '@/engine/layers';
import type { SpawnPlan } from '@/engine/spawn-plan';
import { hashSeed } from '@/engine/prng';
import { auroraDescentPosition, rainbowHex, skyPath, skyPosition } from '@/engine/sky';
import { staffNotePosition, staffPoint, type StaffPath } from '@/engine/staff';
import { staffUOf as staffUOfMidi } from '@/engine/spawn-plan';
import type { GlyphKind } from '@/engine/types';
import type { WorldState } from '@/engine/world-state';
import { editStore } from '../edit-store';
import { LAYER_COLORS } from '@/engine/layers';
import type { Stem } from '@/engine/types';
import { layerStore } from '../layer-store';
import {
  CLEF_SCALE,
  GLYPH_CAPACITY_MAX,
  GLYPH_HALO_OPACITY,
  GLYPH_SCALE,
  STAFF_HALO_OPACITY,
  STAFF_HALO_RADIUS,
  STAFF_TUBE_RADIUS,
  STAFF_TUBE_SEGMENTS,
} from '../constants';
import { objectScale, scaleStore } from '../scale';
import { templateKeepsPlate } from '@/engine/town';
import { RingStaff } from './ring-staff';
import { skyStore } from '../sky-store';
import { AURORA_TOPS, auroraColor } from './aurora-colors';
import { createAuroraCurtain, type AuroraCurtain } from './aurora-curtain';
import { bravuraGeometry, noteGlyphGeometry } from '../glyphs/glyph-geometry';
import { radialAlphaTexture, sparkAlphaTexture } from '../glyphs/halo-texture';
import { shownNotes } from '../shown-notes-store';
import type { WorldView } from './world-view';

export const GLYPH_KINDS: readonly GlyphKind[] = ['quarter', 'eighth', 'sixteenth'];
const CLEF_U = 0.012;
/** Extra halo slots for the editor marks (selected notes, hover, ghost). */
const MARK_CAPACITY = 64;
/** The G clef's origin sits on the G line: the second line from the bottom. */
const CLEF_LINE = 1;
/** Tight colored neon aura around a glyph, in staff spaces. */
const HALO_SIZE = { w: 1.6, h: 2.5, x: 0.25, y: 1.0 } as const;
const GLOW_SHELL_SCALE = 1.16;
/** Orbiting sparks around a note of the aurora. */
const SPARKS_PER_NOTE = 4;

function v(p: { x: number; y: number; z: number }): Vector3 {
  return new Vector3(p.x, p.y, p.z);
}

/** Heading (rotation about y) that aligns local +x with the staff tangent at u. */
export function staffHeading(path: StaffPath, u: number): number {
  const a = staffPoint(path, Math.max(0, u - 0.001));
  const b = staffPoint(path, Math.min(1, u + 0.001));
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}

function lineCurve(path: StaffPath, line: number, yOffset = 0): QuadraticBezierCurve3 {
  const dy = line * path.lineGap + yOffset;
  const lift = (p: { x: number; y: number; z: number }) => v(p).setY(p.y + dy);
  return new QuadraticBezierCurve3(lift(path.start), lift(path.control), lift(path.end));
}

/** Bravura G clef standing on the staff at u (requirement 3.2). */
function clefGeometry(path: StaffPath, u: number, yOffset = 0): BufferGeometry {
  const size = path.lineGap * CLEF_SCALE;
  const geometry = bravuraGeometry('gClef').toNonIndexed().scale(size, size, size);
  geometry.translate(0, CLEF_LINE * path.lineGap + yOffset, 0);
  const p = staffPoint(path, u);
  return geometry.rotateY(staffHeading(path, u)).translate(p.x, p.y, p.z);
}

function stripUv(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
}

/** The five lines and both clefs merged into one mesh (one draw call). */
export function buildStaffGeometry(
  path: StaffPath,
  withClefs: boolean,
  radius = STAFF_TUBE_RADIUS,
  yOffset = 0,
): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let line = 0; line < 5; line++) {
    parts.push(stripUv(new TubeGeometry(lineCurve(path, line, yOffset), STAFF_TUBE_SEGMENTS, radius, 5, false).toNonIndexed()));
  }
  if (withClefs) parts.push(stripUv(clefGeometry(path, CLEF_U, yOffset)), stripUv(clefGeometry(path, 1 - CLEF_U - 0.02, yOffset)));
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('staff geometry could not be merged');
  return merged;
}

/** Bravura note glyph in staff spaces, notehead centred on the origin (requirement 4.1). */
export function buildGlyphGeometry(kind: GlyphKind): BufferGeometry {
  return noteGlyphGeometry(kind);
}

/** A note's glyph color: its own (or its line's) color, else the color of its layer; scenery has none. */
function hexOf(r: { colorHex: string | null; stem: Stem | null }): string | null {
  return r.colorHex ?? (r.stem ? LAYER_COLORS[r.stem] : null);
}

/** Height of each line ribbon of the northern-lights mode, in line gaps. */
const LINE_CURTAIN_GAPS = 1.7; // short ribbons: five distinct lines of light, not one blob
const AURORA_HALO = new Color('#3fd8ff');
const NEON_HSL = { h: 0, s: 0, l: 0 };

export class StaffView implements WorldView {
  readonly object = new Group();
  private readonly glyphMeshes = new Map<GlyphKind, InstancedMesh>();
  private readonly glowMeshes = new Map<GlyphKind, InstancedMesh>();
  private readonly halos: InstancedMesh;
  /** The staff path lifted into the aurora and the glyph size there (the sky line gap is roomier). */
  private readonly skyStaff: StaffPath;
  private readonly skyScale: number;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly pos = new Vector3();
  private readonly scale: Vector3;
  private readonly markScale = new Vector3();
  private readonly indexOf = new Map<string, number>();
  private readonly tinted: boolean;
  private readonly glow: Color;
  private readonly tint = new Color();
  private readonly auroraTint = new Color();
  private readonly up = new Vector3(0, 1, 0);
  /** Reused per update (07-xr-mode requirement 6.2: no steady-state allocation). */
  private readonly counts = new Map<GlyphKind, number>();
  private haloCount = 0;
  private lastT = Number.NaN;
  private readonly curtain: AuroraCurtain | null = null;
  /** Northern-lights mode: one aurora ribbon per staff line, in place of the tube lines. */
  private readonly lineCurtains: AuroraCurtain[] = [];
  private readonly classicParts: Object3D[] = [];
  private readonly haloMaterial: MeshBasicMaterial;
  private readonly haloGlyphMaterial: MeshBasicMaterial;
  private readonly haloSoft: Texture;
  private readonly haloSpark: Texture;
  private readonly haloColor: Color;
  /** Lines, halo, clef and curtain: hidden with the `staff` layer. */
  private readonly staffParts: Object3D[] = [];
  /** The staff as a ring round the growing world (every template but the default plate); null for the diagonal staff. */
  private readonly ring: RingStaff | null = null;
  /** Sparkles that orbit a note of the aurora. */
  private readonly sparkles: InstancedMesh;
  private sparkCount = 0;
  private unsubscribe: () => void = () => {};

  constructor(private readonly plan: SpawnPlan) {
    const { palette, staff } = plan.template;
    this.object.name = 'staff';
    const mainLine = plan.lines.find((l) => l.id === 'main');
    const glow = new Color(mainLine?.color ?? palette.staff).multiplyScalar(staff.glow);
    const material = new MeshBasicMaterial({ color: glow, side: DoubleSide, fog: false });
    const staffGeometry = buildStaffGeometry(plan.staff, staff.clef === 'treble' && (mainLine?.clef ?? 'treble') === 'treble');
    const lines = new Mesh(staffGeometry, material);
    this.staffParts.push(lines);
    this.classicParts.push(lines);
    this.object.add(lines);
    this.disposables.push(staffGeometry, material);

    // Soft halo of the lines: the same curves as wider, faint additive tubes (fake bloom, requirement 3.1).
    const haloColor = new Color(palette.staff).lerp(new Color(palette.secondary), 0.35);
    const haloMaterial = new MeshBasicMaterial({
      color: haloColor,
      transparent: true,
      opacity: STAFF_HALO_OPACITY * staff.glow,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const haloGeometry = buildStaffGeometry(plan.staff, false, STAFF_HALO_RADIUS);
    const halo = new Mesh(haloGeometry, haloMaterial);
    this.haloMaterial = haloMaterial;
    this.haloColor = haloColor;
    this.staffParts.push(halo);
    this.classicParts.push(halo);
    this.object.add(halo);
    this.disposables.push(haloGeometry, haloMaterial);

    // Voice lines of the listener (I9): a full staff each, lifted above the main one, in its own color.
    for (const line of plan.lines) {
      if (line.id === 'main') continue;
      const color = new Color(line.color ?? palette.staff).multiplyScalar(staff.glow);
      const lineMaterial = new MeshBasicMaterial({ color, side: DoubleSide });
      const lineGeometry = buildStaffGeometry(plan.staff, line.clef === 'treble', STAFF_TUBE_RADIUS, line.offsetY);
      const mesh = new Mesh(lineGeometry, lineMaterial);
      this.staffParts.push(mesh);
      this.classicParts.push(mesh);
      this.object.add(mesh);
      this.disposables.push(lineGeometry, lineMaterial);
    }

    if (staff.style === 'aurora') {
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.curtain = createAuroraCurtain(plan.staff, palette, plan.template.terrain.size, staff.glow, reduced);
      this.staffParts.push(this.curtain.mesh);
      this.object.add(this.curtain.mesh);
      this.disposables.push(this.curtain);
    }

    // Northern-lights mode: each of the five lines is itself an aurora ribbon (green low, violet high).
    const reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gap = plan.staff.lineGap;
    const lift = (p: { x: number; y: number; z: number }, dy: number) => ({ x: p.x, y: p.y + dy, z: p.z });
    for (let line = 0; line < 5; line += 1) {
      // The ribbon starts one gap under the path it is given, so the path is raised to sit right on the line.
      const dy = (line + 1) * gap;
      const path = { ...plan.staff, start: lift(plan.staff.start, dy), control: lift(plan.staff.control, dy), end: lift(plan.staff.end, dy) };
      // The ribbon of a line wears the aurora color of the notes that sit on it (low = green, high = violet).
      const t = (line + 0.5) / 5;
      const colors = {
        primary: `#${auroraColor(t, this.auroraTint).getHexString()}`,
        accent: `#${auroraColor(Math.min(1, t + 0.18), this.auroraTint).getHexString()}`,
        secondary: AURORA_TOPS[line % AURORA_TOPS.length]!,
      };
      const ribbon = createAuroraCurtain(path, colors, (gap * LINE_CURTAIN_GAPS) / 0.22, 0.75, reducedMotion, true);
      ribbon.mesh.visible = false;
      ribbon.mesh.name = 'aurora-line';
      this.object.add(ribbon.mesh);
      this.lineCurtains.push(ribbon);
      this.disposables.push(ribbon);
    }

    for (const r of plan.records) this.indexOf.set(r.noteId, r.index);
    // Own colors (I9): when any note has one, glyphs use a white material and an instance color per note, so the default
    // glow color is unchanged for the others. Plans without custom colors keep the single shared material.
    this.glow = glow;
    this.tinted = true; // every note carries its layer color (or its own), see `hexOf`
    let glyphMaterial: MeshBasicMaterial = material;
    if (this.tinted) {
      glyphMaterial = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide, fog: false, toneMapped: false });
      this.disposables.push(glyphMaterial);
    }
    const glowMaterial = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      toneMapped: false,
    });
    this.disposables.push(glowMaterial);
    const size = plan.staff.lineGap * GLYPH_SCALE;
    this.scale = new Vector3(size, size, size);
    this.skyStaff = skyPath(plan);
    this.skyScale = this.skyStaff.lineGap * GLYPH_SCALE;
    let capacity = 0;
    for (const kind of GLYPH_KINDS) {
      const total = plan.records.filter((r) => r.glyph === kind).length;
      if (total === 0) continue;
      const geometry = buildGlyphGeometry(kind);
      const count = Math.min(total, GLYPH_CAPACITY_MAX) + 1;
      const mesh = new InstancedMesh(geometry, glyphMaterial, count);
      mesh.count = 0;
      mesh.frustumCulled = false; // instances move every frame; the bounding sphere would be stale
      this.glyphMeshes.set(kind, mesh);
      this.object.add(mesh);

      const glowMesh = new InstancedMesh(geometry, glowMaterial, count);
      glowMesh.count = 0;
      glowMesh.frustumCulled = false;
      this.glowMeshes.set(kind, glowMesh);
      this.object.add(glowMesh);

      this.disposables.push(geometry);
      capacity += mesh.instanceMatrix.count;
    }

    // Tight note-colored aura quad per visible glyph (requirement 4.2), all in one InstancedMesh.
    const haloTexture = radialAlphaTexture();
    this.haloSoft = haloTexture;
    this.haloSpark = sparkAlphaTexture();
    const glyphHaloMaterial = new MeshBasicMaterial({
      color: 0xffffff,
      alphaMap: haloTexture,
      transparent: true,
      opacity: GLYPH_HALO_OPACITY * staff.glow,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
      toneMapped: false,
    });
    const quad = new PlaneGeometry(HALO_SIZE.w, HALO_SIZE.h).translate(HALO_SIZE.x, HALO_SIZE.y, -0.01);
    this.haloGlyphMaterial = glyphHaloMaterial;
    this.halos = new InstancedMesh(quad, glyphHaloMaterial, Math.max(1, capacity) + MARK_CAPACITY);
    this.halos.count = 0;
    this.halos.frustumCulled = false;
    this.object.add(this.halos);

    // Touches of light that orbit each note of the aurora: four tiny sparks per note, twinkling.
    const sparkMaterial = new MeshBasicMaterial({ color: 0xffffff, alphaMap: this.haloSpark, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false });
    const sparkQuad = new PlaneGeometry(1, 1);
    this.sparkles = new InstancedMesh(sparkQuad, sparkMaterial, Math.max(1, capacity) * SPARKS_PER_NOTE);
    this.sparkles.count = 0;
    this.sparkles.frustumCulled = false;
    this.object.add(this.sparkles);
    this.disposables.push(sparkQuad, sparkMaterial);

    if (!templateKeepsPlate(plan.template)) {
      this.ring = new RingStaff(plan, new Color(palette.staff));
      this.object.add(this.ring.object);
      this.disposables.push(this.ring);
    }
    this.disposables.push(quad, haloTexture, glyphHaloMaterial);
    const redraw = () => {
      this.lastT = Number.NaN;
    };
    const offLayers = layerStore.subscribe(redraw);
    const offEdit = editStore.subscribe(redraw);
    const offSky = skyStore.subscribe(redraw);
    this.unsubscribe = () => {
      offSky();
      offLayers();
      offEdit();
    };
  }

  update(state: WorldState): void {
    this.ring?.tick(state.t); // the fireflies of the ring go on when the song is paused or over
    if (state.t === this.lastT) return; // paused: nothing changed, skip the GPU upload
    this.lastT = state.t;
    this.curtain?.update(state.t);
    const hidden = layerStore.hidden;
    const sky = skyStore.enabled; // northern lights: the lines are aurora ribbons, the notes keep their staff glyphs
    const staffOn = !hidden.has('staff');
    const diagonal = !this.ring; // the ring replaces the diagonal staff in the worlds of the templates
    for (const part of this.staffParts) part.visible = staffOn && !sky && diagonal;
    for (const part of this.classicParts) part.visible = staffOn && !sky && diagonal;
    this.ring?.update(state.t, staffOn && !sky);
    this.sparkCount = 0;
    if (this.curtain) this.curtain.mesh.visible = false; // no aurora arc above the town: the aurora is only the rings on the horizons
    for (const ribbon of this.lineCurtains) ribbon.mesh.visible = false; // in the aurora the notes hang in the sky curtains
    this.haloMaterial.color.copy(sky ? AURORA_HALO : this.haloColor);
    const noteHalo = this.halos.material as MeshBasicMaterial;
    const base = (noteHalo.userData.base ??= noteHalo.opacity) as number;
    // Aurora: a note is a point of neon light (tight core and rays), not a soft stain.
    this.haloGlyphMaterial.alphaMap = sky ? this.haloSpark : this.haloSoft;
    noteHalo.opacity = sky ? Math.min(1, base * 7.5) : base;
    this.counts.clear();
    this.haloCount = 0;
    shownNotes.clear();
    if (sky) {
      // Northern lights:
      // 1. Upcoming notes float in a circular ring above the mountain horizon surrounding us.
      for (const n of state.skyNotes) {
        if (!isRecordShown(this.plan, n.index, hidden)) continue;
        const r = this.plan.records[n.index]!;
        // If note has reached onset, it descends in the falling notes phase below
        if (state.t >= r.onset) continue;
        const size = this.skyScale * objectScale(scaleStore.mode) * (1.15 + 0.45 * n.glow);
        const heading = Math.atan2(n.position.x, n.position.z) + Math.PI;
        this.placeAt(r.glyph, this.skyPoint(n.position), heading, this.noteHex(n.index), size, n.index);
      }
      // 2. Currently descending notes: as the music progresses, notes descend gradually
      // from the mountain horizon down into the scene, radiant with multicolor rainbow hues like an arc-en-ciel,
      // planting into the ground where 3D structures grow and come to life.
      for (const f of state.fallingNotes) {
        if (!isRecordShown(this.plan, f.index, hidden)) continue;
        const r = this.plan.records[f.index]!;
        const horizon = this.skyPoint(skyPosition(this.plan, r, r.onset).position);
        const pos = auroraDescentPosition(
          horizon,
          r.target,
          hashSeed(this.plan.seed, r.noteId),
          f.progress,
          this.plan.template.terrain.size,
        );
        const hex = rainbowHex(f.progress, state.t, r.midi, this.noteHex(f.index));
        const size = this.skyScale * objectScale(scaleStore.mode) * (1.1 - 0.35 * f.progress);
        const heading = Math.atan2(pos.x, pos.z) + Math.PI;
        this.placeAt(r.glyph, pos, heading, hex, size, f.index);
      }
    } else {
      const ring = this.ring;
      if (ring) {
        // The notes travel round the ring to the playhead and leave it one by one, falling onto the world they build.
        const size = ring.gap * GLYPH_SCALE * ring.scaleAt(state.t); // small notes on a small circle, they grow with it
        for (const n of state.notesOnStaff) {
          if (!isRecordShown(this.plan, n.index, hidden)) continue;
          const at = ring.pointAt(n.u, ring.offsetOf(n.u, n.position.y), state.t);
          this.placeAt(n.glyph, at, ring.headingOf(n.u), this.noteHex(n.index), size, n.index);
        }
        const head = this.plan.staff.playheadU;
        for (const f of state.fallingNotes) {
          if (!isRecordShown(this.plan, f.index, hidden)) continue;
          const r = this.plan.records[f.index]!;
          const from = staffNotePosition(this.plan.staff, head, r.staffU, r.lineY);
          const dx = r.target.x - from.x, dy = r.target.y - from.y, dz = r.target.z - from.z;
          const span = dx * dx + dy * dy + dz * dz || 1;
          // How far the note has come from the staff to its target; the ring start fades out of the path as it falls.
          const e = Math.min(1, Math.max(0, ((f.position.x - from.x) * dx + (f.position.y - from.y) * dy + (f.position.z - from.z) * dz) / span));
          const start = ring.pointAt(head, r.staffU * 4 * this.plan.staff.lineGap + r.lineY, state.t);
          const pos = { x: f.position.x + (start.x - from.x) * (1 - e), y: f.position.y + (start.y - from.y) * (1 - e), z: f.position.z + (start.z - from.z) * (1 - e) };
          const hex = r.rainbow ? rainbowHex(f.progress, state.t, r.midi, this.noteHex(f.index)) : this.noteHex(f.index);
          this.placeAt(f.glyph, pos, ring.headingOf(head), hex, size * (1 - 0.7 * e), f.index);
        }
      } else {
        for (const n of state.notesOnStaff) if (isRecordShown(this.plan, n.index, hidden)) this.place(n.glyph, n.position, n.u, this.noteHex(n.index));
        for (const f of state.fallingNotes) {
          if (!isRecordShown(this.plan, f.index, hidden)) continue;
          const r = this.plan.records[f.index]!;
          // A rainbow note (I38) already shows its colours while it falls, so the object it will touch is no surprise.
          const hex = r.rainbow ? rainbowHex(f.progress, state.t, r.midi, this.noteHex(f.index)) : this.noteHex(f.index);
          this.place(f.glyph, f.position, this.plan.staff.playheadU, hex);
        }
      }
    }
    this.placeEditMarks(state);
    for (const [kind, mesh] of this.glyphMeshes) {
      const count = this.counts.get(kind) ?? 0;
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      const glowMesh = this.glowMeshes.get(kind);
      if (glowMesh) {
        glowMesh.count = count;
        glowMesh.instanceMatrix.needsUpdate = true;
        if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
      }
    }
    this.sparkles.count = this.sparkCount;
    this.sparkles.instanceMatrix.needsUpdate = true;
    if (this.sparkles.instanceColor) this.sparkles.instanceColor.needsUpdate = true;
    this.halos.count = this.haloCount;
    this.halos.instanceMatrix.needsUpdate = true;
    if (this.halos.instanceColor) this.halos.instanceColor.needsUpdate = true;
  }

  /** Editor marks (I9): a larger halo behind the hovered / selected notes and a ghost glyph at the drag target. */
  private placeEditMarks(state: WorldState): void {
    const edit = editStore.state;
    if (!edit.enabled) return;
    const mark = (noteId: string, midi: number | null, scale: number, dt = 0): void => {
      const index = this.indexOf.get(noteId);
      const r = index === undefined ? undefined : this.plan.records[index];
      if (!r) return;
      if (skyStore.enabled) {
        // In the aurora a mark is a bigger halo around the note, where it hangs in its curtain.
        const sn = midi === null ? state.skyNotes.find((x) => x.index === r.index) : undefined;
        if (!sn) return;
        const heading = Math.atan2(sn.position.x, sn.position.z) + Math.PI;
        this.q.setFromAxisAngle(this.up, heading);
        this.m.compose(this.pos.set(sn.position.x, sn.position.y, sn.position.z), this.q, this.markScale.setScalar(this.skyScale * objectScale(scaleStore.mode) * scale));
        if (this.haloCount < this.halos.instanceMatrix.count) this.halos.setMatrixAt(this.haloCount++, this.m);
        return;
      }
      const n = state.notesOnStaff.find((x) => x.index === r.index);
      const f = state.fallingNotes.find((x) => x.index === r.index);
      if (!n && !f) return;
      const { playheadU } = this.plan.staff;
      const shifted = (n ? n.u : playheadU) + (dt / this.plan.lookahead) * (1 - playheadU); // dragged along the staff
      const u = Math.min(1, Math.max(playheadU, shifted));
      const staffU = midi === null ? r.staffU : staffUOfMidi(midi);
      const position = staffNotePosition(this.plan.staff, u, staffU, r.lineY);
      this.q.setFromAxisAngle(this.up, staffHeading(this.plan.staff, u));
      this.m.compose(this.pos.set(position.x, position.y, position.z), this.q, this.markScale.setScalar(this.scale.x * scale));
      if (midi !== null) {
        const mesh = this.glyphMeshes.get(r.glyph);
        const c = this.counts.get(r.glyph) ?? 0;
        if (mesh && c < mesh.instanceMatrix.count) {
          mesh.setMatrixAt(c, this.m);
          if (this.tinted) mesh.setColorAt(c, this.colorOf(hexOf(r)));
          this.counts.set(r.glyph, c + 1);
        }
      }
      if (this.haloCount < this.halos.instanceMatrix.count) this.halos.setMatrixAt(this.haloCount++, this.m);
    };
    const marked = edit.selection.length > 0 ? edit.selection : edit.hover ? [edit.hover] : [];
    for (const id of marked) mark(id, null, 1.35);
    if (edit.ghost) mark(edit.ghost.noteId, edit.ghost.midi, 1.2, edit.ghost.dt);
  }

  /** Four sparks orbiting a note, twinkling: touches of light round it. */
  private sparkleAround(position: { x: number; y: number; z: number }, heading: number, size: number, col: Color, n: number): void {
    const t = this.lastT;
    this.q.setFromAxisAngle(this.up, heading);
    for (let j = 0; j < SPARKS_PER_NOTE; j += 1) {
      if (this.sparkCount >= this.sparkles.instanceMatrix.count) return;
      const phase = n * 1.7 + j * (Math.PI / 2);
      const a = t * (1.1 + 0.25 * j) + phase;
      const reach = size * (1.15 + 0.35 * Math.sin(t * 2.3 + phase * 1.3));
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(t * 5 + phase * 2.1));
      this.pos.set(position.x + Math.cos(a) * reach * 0.9, position.y + size * 1.0 + Math.sin(a) * reach, position.z);
      // The sparks sit in the plane of the glyph: rotate the offset with the heading.
      const dx = this.pos.x - position.x;
      this.pos.x = position.x + dx * Math.cos(heading);
      this.pos.z = position.z - dx * Math.sin(heading);
      this.m.compose(this.pos, this.q, this.markScale.setScalar(size * 0.9 * twinkle));
      this.sparkles.setMatrixAt(this.sparkCount, this.m);
      this.sparkles.setColorAt(this.sparkCount, col);
      this.sparkCount += 1;
    }
  }

  /** A point of the aurora rings in the scale of the world: the rings grow with the immersive scale, so do the notes on them. */
  private skyPoint(p: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    const k = objectScale(scaleStore.mode);
    return k === 1 ? p : { x: p.x * k, y: p.y * k, z: p.z * k };
  }

  private placeAt(
    glyph: GlyphKind,
    position: { x: number; y: number; z: number },
    heading: number,
    hex: string | null = null,
    size = 0,
    index?: number,
  ): void {
    if (index !== undefined) shownNotes.set(index, position);
    const mesh = this.glyphMeshes.get(glyph);
    const n = this.counts.get(glyph) ?? 0;
    if (!mesh || n >= mesh.instanceMatrix.count) return;
    this.q.setFromAxisAngle(this.up, heading);
    this.m.compose(this.pos.set(position.x, position.y, position.z), this.q, size > 0 ? this.markScale.setScalar(size) : this.scale);
    const col = this.colorOf(hex);
    mesh.setMatrixAt(n, this.m);
    if (this.tinted) mesh.setColorAt(n, col);
    const glowMesh = this.glowMeshes.get(glyph);
    if (glowMesh && n < glowMesh.instanceMatrix.count) {
      const s = (size > 0 ? size : this.scale.x) * GLOW_SHELL_SCALE;
      this.m.compose(this.pos.set(position.x, position.y, position.z), this.q, this.markScale.setScalar(s));
      glowMesh.setMatrixAt(n, this.m);
      glowMesh.setColorAt(n, col);
      this.m.compose(this.pos.set(position.x, position.y, position.z), this.q, size > 0 ? this.markScale.setScalar(size) : this.scale);
    }
    this.counts.set(glyph, n + 1);
    if (skyStore.enabled && size > 0) this.sparkleAround(position, heading, size, col, n);
    if (this.haloCount < this.halos.instanceMatrix.count) {
      this.halos.setColorAt(this.haloCount, col);
      this.halos.setMatrixAt(this.haloCount++, this.m);
    }
  }

  private place(
    glyph: GlyphKind,
    position: { x: number; y: number; z: number },
    u: number,
    hex: string | null = null,
    path: StaffPath = this.plan.staff,
    size = 0,
  ): void {
    this.placeAt(glyph, position, staffHeading(path, u), hex, size);
  }

  /** Hex of a note's glyph: harmonized with the initial note analyzed by the AI. */
  private noteHex(index: number): string | null {
    const r = this.plan.records[index]!;
    const analyzed = hexOf(r);
    if (!skyStore.enabled) return analyzed;

    // Harmonized with the initial note analyzed by the AI:
    // Preserves the AI-analyzed instrument/stem layer color, blended with harmonic pitch tint
    if (analyzed) {
      // The glow wears the colour of the note's layer (its stem), with only a hint of the pitch tint to tell the notes apart.
      const pitch01 = Math.min(1, Math.max(0, (r.midi - 48) / 36));
      const col = new Color(analyzed).lerp(auroraColor(pitch01, this.auroraTint), 0.12);
      return `#${col.getHexString()}`;
    }
    return `#${auroraColor(Math.min(1, Math.max(0, (r.midi - 48) / 36)), this.auroraTint).getHexString()}`;
  }

  /** Glyph color: the note's own color times the staff glow, else the shared glow color. Fluorescent boost. */
  private colorOf(hex: string | null): Color {
    const boost = skyStore.enabled ? 3.2 : 1.45;
    if (hex && skyStore.enabled) {
      // Fluorescent: full saturation and a bright lightness, so the note shines like neon on the aurora.
      this.tint.set(hex).getHSL(NEON_HSL);
      this.tint.setHSL(NEON_HSL.h, 1, 0.62);
      return this.tint.multiplyScalar(this.plan.template.staff.glow * boost);
    }
    return hex
      ? this.tint.set(hex).multiplyScalar(this.plan.template.staff.glow * boost)
      : this.tint.copy(this.glow).multiplyScalar(boost);
  }

  visibleHalos(): number {
    return this.halos.count;
  }

  visibleGlyphs(): number {
    let total = 0;
    for (const mesh of this.glyphMeshes.values()) total += mesh.count;
    return total;
  }

  dispose(): void {
    this.unsubscribe();
    for (const d of this.disposables) d.dispose();
  }
}

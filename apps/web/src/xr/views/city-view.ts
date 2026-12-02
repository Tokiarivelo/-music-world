/**
 * City ground view (I39): blocks, streets, crossings, bridges, lake water and traffic lights of `engine/city.ts`. All of
 * it appears inside the radius the music has reached (`cityFront`), with a bright rim on the front line. Traffic lights
 * change with the beat: the two streets of a crossing alternate green, yellow, red.
 */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bridgeBuilt } from '@/engine/bridges';
import { cityFront, cityOf, signalColor, type City } from '@/engine/city';
import { templateIsCity, templateKeepsPlate } from '@/engine/town';
import { metroLines, metroLoop, type LoopLine } from '@/engine/transit';
import type { SpawnPlan } from '@/engine/spawn-plan';
import type { WorldState } from '@/engine/world-state';
import { buildBridgeGeometry } from '../shapes/bridge-geometry';
import { BridgeRecipePieces, bridgeSkipOf } from './bridge-recipe-pieces';
import { bridgeMaterial } from '../shapes/bridge-material';
import { buildCityGeometry, buildWaterGeometry, type CityTone } from '../shapes/city-geometry';
import { waterMaterial, syncWater } from '../shapes/water-material';
import { revealMaterial, setReveal } from '../shapes/reveal-material';
import { buildTerritory, type TerritorySign } from '../shapes/territory-geometry';
import { resolvePoleGeometry } from '../shapes/site-recipes';
import { StreetLamps } from './street-lamps';
import type { WorldView } from './world-view';

const POLE_HEIGHT = 0.34;
const COLORS = [new Color('#ff3b30'), new Color('#ffc233'), new Color('#35e06b')] as const;
const DARK = new Color('#2a1a1a');
const Y_AXIS = new Vector3(0, 1, 0);

/** Lens positions on the signal head, red on top, then amber, then green (as on every real signal), metres up the pole. */
const LENS_Y = [POLE_HEIGHT - 0.035, POLE_HEIGHT - 0.075, POLE_HEIGHT - 0.115] as const;

/** A real signal: a base plate, a slim pole, a mast arm over the road, a black head with a backplate and a visor over each lens. */
function poleGeometry(plan: SpawnPlan): BufferGeometry {
  const parts: BufferGeometry[] = [
    new CylinderGeometry(0.02, 0.026, 0.012, 8).translate(0, 0.006, 0),
    new CylinderGeometry(0.009, 0.013, POLE_HEIGHT - 0.04, 8).translate(0, (POLE_HEIGHT - 0.04) / 2 + 0.012, 0),
    new BoxGeometry(0.012, 0.012, 0.085).translate(0, POLE_HEIGHT - 0.012, 0.04), // the arm over the road
    new BoxGeometry(0.052, 0.14, 0.03).translate(0, POLE_HEIGHT - 0.075, 0.085), // the head
    new BoxGeometry(0.07, 0.158, 0.006).translate(0, POLE_HEIGHT - 0.075, 0.068), // the backplate
    new BoxGeometry(0.028, 0.045, 0.02).translate(0.045, 0.2, 0.0), // pedestrian head on the pole
  ];
  for (const y of LENS_Y) parts.push(new BoxGeometry(0.044, 0.005, 0.022).translate(0, y + 0.02, 0.1)); // visors
  const builtin = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))) ?? parts[0]!;
  for (const g of parts) g.dispose();
  return resolvePoleGeometry(plan.template.recipes as Parameters<typeof resolvePoleGeometry>[0], builtin, plan.template.palette);
}

/** One round lens facing along +z, in the head. */
function lensGeometry(index: number): BufferGeometry {
  return new CylinderGeometry(0.014, 0.014, 0.006, 14).rotateX(Math.PI / 2).translate(0, LENS_Y[index]!, 0.1);
}

/** Night palettes get a darker ground that leans toward the template's terrain color. */
function toneOf(plan: SpawnPlan): CityTone {
  const { background, terrain } = plan.template.palette;
  const bg = new Color(background);
  const luminance = 0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b;
  return { gain: luminance < 0.08 ? 0.62 : 1, tint: new Color(terrain), tintAmount: luminance < 0.08 ? 0.22 : 0.08 };
}

/** A sign board with its text, drawn once; null where there is no canvas (tests, workers). */
function signTexture(text: string): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#1f7a4d';
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = '#e8f2e8';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 496, 176);
  g.fillStyle = '#ffffff';
  g.font = 'bold 76px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 100);
  return new CanvasTexture(canvas);
}

const loopsOf = (city: City, metro: boolean): LoopLine[] => {
  const loop = metro ? metroLoop(city) : null;
  return loop ? [loop] : [];
};

export class CityView implements WorldView {
  readonly object = new Group();
  readonly city: City;
  private readonly ground: Mesh;
  private readonly water: Mesh;
  /** Every bridge in the order it is built; the music reveals a growing part of it. */
  private readonly bridges: Mesh;
  private readonly noteTimes: readonly number[];
  private readonly bridgeIndices: number;
  /** Deck, towers and lamps the template draws from its own recipes: one instanced mesh each. */
  private readonly bridgePieces: BridgeRecipePieces;
  private readonly poles: InstancedMesh;
  private readonly lamps: InstancedMesh[];
  private readonly materials: Material[];
  private readonly tint = new Color();
  private lastT = Number.NaN;
  private readonly lanterns: StreetLamps;
  /** Mountains, roads out of the town, river and signs round the world (not on a plate world). */
  private readonly territory = new Group();
  private readonly territoryDisposables: { dispose(): void }[] = [];

  constructor(private readonly plan: SpawnPlan) {
    this.city = cityOf(plan.template, plan.seed);
    this.object.name = 'city';
    const groundMaterial = revealMaterial({ vertexColors: true });
    const waterMat = waterMaterial({ vertexColors: true });
    const bridgeMat = bridgeMaterial();
    const poleMaterial = revealMaterial({ color: 0x3a3d45 });
    const lampMaterial = revealMaterial({ color: 0xffffff });
    poleMaterial.color.set(0x23252b);
    this.materials = [groundMaterial, waterMat, poleMaterial, lampMaterial, bridgeMat];
    this.ground = new Mesh(buildCityGeometry(this.city, toneOf(plan), templateIsCity(plan.template) ? metroLines(this.city) : [], loopsOf(this.city, templateIsCity(plan.template))), groundMaterial);
    this.ground.name = 'city:ground';
    this.bridges = new Mesh(buildBridgeGeometry(this.city, toneOf(plan), bridgeSkipOf(plan.template.recipes as never)), bridgeMat);
    this.bridges.name = 'city:bridges';
    const pieceMaterial = revealMaterial({ vertexColors: true });
    this.materials.push(pieceMaterial);
    this.bridgePieces = new BridgeRecipePieces(this.city, plan.template.recipes as never, pieceMaterial, plan.template.palette);
    this.bridgeIndices = this.bridges.geometry.index?.count ?? 0;
    this.noteTimes = plan.records.filter((r) => r.landAt >= 0).map((r) => r.landAt); // the template's own scenery landed before t = 0
    this.water = new Mesh(buildWaterGeometry(this.city, toneOf(plan)), waterMat);
    this.water.name = 'city:water';
    this.water.onBeforeRender = () => syncWater(waterMat);
    const n = this.city.lights.length;
    this.poles = new InstancedMesh(poleGeometry(plan), poleMaterial, n);
    this.lamps = [0, 1, 2].map((k) => new InstancedMesh(lensGeometry(k), lampMaterial, n));
    const m = new Matrix4();
    const q = new Quaternion();
    this.city.lights.forEach((light, i) => {
      q.setFromAxisAngle(Y_AXIS, light.facing);
      m.compose(new Vector3(light.x, 0.01, light.z), q, new Vector3(1, 1, 1));
      this.poles.setMatrixAt(i, m);
      for (const lamp of this.lamps) {
        lamp.setMatrixAt(i, m);
        lamp.setColorAt(i, DARK);
      }
    });
    for (const mesh of [this.ground, this.water, this.bridges, this.poles, ...this.lamps]) {
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
    for (const { mesh } of this.bridgePieces.meshes) this.object.add(mesh);
    this.lanterns = new StreetLamps(this.city, plan.durationSec);
    this.object.add(this.lanterns.object);
    if (!templateKeepsPlate(plan.template)) this.addTerritory();
  }

  private addTerritory(): void {
    const { background, terrain } = this.plan.template.palette;
    const t = buildTerritory(this.city, this.plan.seed, { terrain, background });
    // The mountains carry their own haze in their vertex colours; scene fog would turn the far rows into the sky colour and cut the near ones.
    const solid = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
    const wet = waterMaterial({ vertexColors: true, side: DoubleSide });
    this.territoryDisposables.push(t.geometry, t.water, solid, wet);
    this.territory.name = 'city:territory';
    for (const [geometry, material] of [[t.geometry, solid], [t.water, wet]] as const) {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      if (material === wet) mesh.onBeforeRender = () => syncWater(wet);
      this.territory.add(mesh);
    }
    const textures = new Map<string, CanvasTexture | null>();
    const plane = new PlaneGeometry(1.5, 0.56);
    this.territoryDisposables.push(plane);
    const hang = (sign: TerritorySign): void => {
      if (!textures.has(sign.text)) textures.set(sign.text, signTexture(sign.text));
      const map = textures.get(sign.text);
      if (!map) return;
      const board = new Mesh(plane, new MeshBasicMaterial({ map }));
      this.territoryDisposables.push(board.material as MeshBasicMaterial);
      board.position.set(sign.x + sign.nx * 0.04, sign.y, sign.z + sign.nz * 0.04);
      board.rotation.y = Math.atan2(sign.nx, sign.nz);
      this.territory.add(board);
    };
    t.signs.forEach(hang);
    for (const map of textures.values()) if (map) this.territoryDisposables.push(map);
    this.object.add(this.territory);
  }

  drawCalls(): number {
    return 10 + this.territory.children.length;
  }

  update(state: WorldState): void {
    if (state.t === this.lastT) return;
    this.lastT = state.t;
    const front = cityFront(this.city, state.t, this.plan.durationSec);
    // The river and its bridges reach beyond the plate: once the front is near the edge it goes on to the far bank, so nothing is cut.
    const max = this.city.maxRadius;
    const extra = (this.city.reach - 1.05 * max) * Math.min(1, Math.max(0, (front - 0.85 * max) / (0.2 * max)));
    const shown = front + Math.max(0, extra);
    for (const material of this.materials) setReveal(material as MeshBasicMaterial, shown);
    // the music lays the bridges piece by piece: a growing part of the index buffer, whole triangles only
    this.bridges.geometry.setDrawRange(0, Math.floor((this.bridgeIndices * bridgeBuilt(this.noteTimes, state.t)) / 3) * 3);
    this.bridgePieces.update(bridgeBuilt(this.noteTimes, state.t));
    this.lanterns.update(state.t);
    this.city.lights.forEach((light, i) => {
      // Only the lens of the current colour shines: red on top, amber in the middle, green at the foot.
      const active: number = light.key < front ? signalColor(light.axis, state.t, light.phase) : -1;
      this.lamps.forEach((lamp, k) => lamp.setColorAt(i, k === active ? this.tint.copy(COLORS[k]!).multiplyScalar(1.9) : this.tint.copy(COLORS[k]!).multiplyScalar(light.key < front ? 0.1 : 0)));
    });
    for (const lamp of this.lamps) if (lamp.instanceColor) lamp.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.ground, this.water, this.bridges, this.poles, ...this.lamps]) mesh.geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const d of this.territoryDisposables) d.dispose();
    this.lanterns.dispose();
    this.bridgePieces.dispose();
  }
}

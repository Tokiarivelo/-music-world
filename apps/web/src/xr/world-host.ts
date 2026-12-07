/**
 * Creates and tears down the IWSDK world. React only mounts a container and talks to the world through
 * the returned {@link WorldHandle} (see frontend.md: "3D stays out of React").
 *
 * IWSDK 1.1.0 API checked against the installed typings: `World.create`, `launchXR`, `exitXR`, `destroy`
 * (stops systems + render loop and runs system cleanups, which dispose the views; does not dispose the renderer, so
 * we do it here), `visibilityState` (signal, `'non-immersive'` outside XR), `xr.features.handTracking`.
 */
import type * as IWSDK from "@iwsdk/core";
import { EMPTY_EDITS, type LayoutEdits } from "@/engine/edits";
import { buildSpawnPlan, type SpawnPlan } from "@/engine/spawn-plan";
import type { EngineAnalysis, Vec3, WorldTemplate } from "@/engine/types";
import {
  DESKTOP_CAMERA_AZIMUTH_DEG,
  DESKTOP_CAMERA_ELEVATION_DEG,
  DESKTOP_CAMERA_FOV_DEG,
  HORIZON_FOV_DEG,
  WALK_FOV_DEG,
  NAV_DISTANCE_MAX_M,
  NAV_FIT_WORLD_WIDTH,
  NAV_DISTANCE_MAX_WORLD_M,
  DESKTOP_CAMERA_TARGET_OFFSET,
  DESKTOP_REFERENCE_ASPECT,
  DIORAMA_POSITION,
  NAV_WHEEL_ZOOM,
} from "./constants";
import { applyPaletteOverride, type PaletteOverride } from "./palette-override";
import { cinematicDistance, setNavTargetRadius } from "./navigation/orbit-camera";
import { cityOf, templateHasCity, walkStartZ, worldSize, worldSpan, type City } from "@/engine/city";

/** Metres south of the plate centre where the walk starts by default (`walk-camera.ts`). */
const WALK_DEFAULT_START_DZ = 30;
import { chaseClearance, rideRoutes, type RideRoute } from "@/engine/ride";
import type { Object3D } from "three";
import { RideMarker } from "./views/ride-marker";
import { zoneToPlateRect, type ZoneHighlight } from "./zone-highlight";
import { RideCockpit } from "./views/ride-cockpit";
import { RideSound, rideSoundAt } from "./ride-sound";
import { setRiddenCar } from "./views/ride-car";
import { streetTrafficOf } from "@/engine/traffic";
import { tourOf, tourRoutes } from "@/engine/tour";
import { templateIsCity } from "@/engine/town";
import { bridgeBuilt } from "@/engine/bridges";
import { groundHeightAt } from "@/engine/ground-height";
import { obstaclesAt, type Circle } from "./navigation/walk-camera";
import { activityAt, type Activity, type HiddenLayers } from "@/engine/layers";
import { DEFAULT_LAYOUT, type LayoutMode } from "@/engine/layout";
import { skyStore } from "./sky-store";
import { domeStore, type DomeSettings } from "./dome-store";
import type { LandscapeId } from "@/engine/landscapes";
import { weatherStore } from "./weather-store";
import type { TimeMode, WeatherMode } from "@/engine/weather";
import { layerStore } from "./layer-store";
import {
  EditController,
  type NoteEditEvent,
} from "./interaction/edit-controller";
import { NoteSynth } from "./audio/note-synth";
import { keyboardPad } from "./keyboard-pad";
import { ScorePlayer, type ScoreNote } from "./audio/score-player";
import {
  anchorPlacement,
  plateWidthM,
  rootScale,
  setWorldSpan,
  targetRadiusM,
  viewToWorld,
  worldToView,
  viewDistanceScale,
  worldWidthM,
} from "./scale";
import { setWaterTime, setWaterWalker } from "./water-store";
import { mapFeaturesOf, type WalkMapFeatures } from "./navigation/walk-map";
import { bindNavigationInput } from "./navigation/navigation-input";
import type {
  CameraMode,
  NavigationController,
  NavigationState,
  WalkMapBase,
} from "./navigation/navigation-controller";
import type { ViewPresetId } from "./navigation/orbit-camera";
import { FpsProbe, qualityStore, type RenderQuality } from "./quality-tier";
import { templateKeepsPlate } from "@/engine/town";
import type { MusicScene, WorldClock } from "./systems/world-systems";
import type { WorldControls } from "./systems/xr-systems";

export type { TemplateChoice, WorldControls } from "./systems/xr-systems";

/** What the world shows: built once into a spawn plan, then rendered from `clock.now()` every frame. */
export interface WorldScene {
  analysis: EngineAnalysis;
  template: WorldTemplate;
  seed: number;
  clock: WorldClock;
}

/** What the host needs from the installed systems. */
/** Data of the walk map. */
export type WalkMapView = WalkMapBase & WalkMapFeatures;

export interface InstalledScene extends Pick<
  MusicScene,
  "setScene" | "setLightLevel" | "setScaleMode"
> {
  setControls(controls: WorldControls | null): void;
  /** Right controller ray and trigger drive the note editor (I9 task 8); null turns it off. */
  setEditRay?(
    target: {
      rayDown(r: { origin: Vec3; dir: Vec3 }): boolean;
      rayMove(r: { origin: Vec3; dir: Vec3 }): void;
      rayUp(): void;
    } | null,
  ): void;
  /** Projects a point of the plan (plate metres) to canvas pixels; null behind the camera (I9 picking). */
  project?(p: Vec3): { x: number; y: number } | null;
  /** Ground point under a client pixel at height `groundY` (world metres); null above the horizon. */
  groundAt?(
    clientX: number,
    clientY: number,
    groundY: number,
  ): { x: number; z: number } | null;
  /** Translucent disc on the ground at a world point (where the pegman would land); `null` hides it. */
  setLandingMarker?(at: { x: number; y: number; z: number; radius: number } | null): void;
  /**
   * The point of the plate under a client pixel: in plan units (metres from the centre of the plate, the space of
   * `layout.placed`), in world metres on the plate top, and the plan unit in world metres. Null above the horizon.
   */
  planAt?(
    clientX: number,
    clientY: number,
  ): { plan: { x: number; z: number }; world: { x: number; y: number; z: number }; unit: number } | null;
  /** Translucent rectangle on the plate (plan units, centred on `cx`, `cz`); `null` removes it. */
  setZoneRect?(rect: { cx: number; cz: number; w: number; d: number; color: string } | null): void;
  /** Adds an object to the plan's space (the scene root, plate units), e.g. the halo of the followed vehicle. */
  addToRoot?(object: Object3D): void;
  /** Desktop camera navigation (08-navigation-mode); the host binds its input to the canvas. */
  navigation: NavigationController;
  /** Called on dispose, after the input is unbound. */
  disposeNavigation(): void;
}

export type EditCommand =
  | { type: "select"; direction: 1 | -1 }
  | { type: "nudge"; steps: number }
  | { type: "play" }
  | { type: "cancel" };

export interface WorldHandle {
  /** Replaces the song, template, seed or clock (typed command API, frontend.md). */
  load(scene: WorldScene): void;
  /**
   * Resolves once the last scene change has been built and drawn for a few frames (shaders compiled, views in place),
   * so the page can start the song on a world that is really there. Resolves at once when nothing is pending, and
   * never rejects.
   */
  whenReady(): Promise<void>;
  /**
   * View-only colors on top of the template (I4 requirement 5): `null` restores the template. Never mutates the
   * template, never touches the clock or the audio; the views are rebuilt from the same plan data.
   */
  setPaletteOverride(override: PaletteOverride | null): void;
  /** Scene lights multiplier (I4b), 1 = the template look; view-only, no rebuild. */
  setLightLevel(level: number): void;
  /** Layers the viewer switched off (I5): view-only, no rebuild, redrawn at once even while paused. */
  setHiddenLayers(hidden: HiddenLayers): void;
  /** Arrangement of the structures (viewer choice): rebuilds the plan with the same seed. */
  setLayout(layout: LayoutMode): void;
  /** Northern-lights mode: notes hang in the sky and can be picked; view-only, no rebuild. */
  setAuroraSky(enabled: boolean): void;
  /**
   * Dome world: no plate, the camera stands inside an infinite-looking dome on a predefined landscape (walk mode,
   * confined to the dome). View-only, no rebuild. Turning it off returns to the overview.
   */
  setDome(dome: { enabled: boolean; landscape: LandscapeId }): void;
  /** Weather of the infinite world: `auto` follows the music, the others force a sky. View-only, no rebuild. */
  setWeather(mode: WeatherMode): void;
  /** Time of day and photographic sky of the dome (view-only, no rebuild). */
  setSky(sky: { time: TimeMode; realSky: boolean }): void;
  /**
   * Note edits on top of the analysis (I9): rebuilds the plan with the same seed, so the scenery does not move. The
   * document and its history live in the page; the world only displays it.
   */
  setEdits(edits: LayoutEdits): void;
  /** Turns the note editor on (only while the song is paused: the page decides) or off. */
  setEditMode(enabled: boolean): void;
  /** Hover, selection, drag and commit events of the editor. Returns an unsubscribe function. */
  onNoteEvent(listener: (event: NoteEditEvent) => void): () => void;
  /** "Play my edits": plays these notes with the synth in step with the song clock; `null` stops it. */
  setScore(notes: readonly ScoreNote[] | null): void;
  /** Keyboard commands of the editor (requirement 11): select, nudge the pitch, play. */
  editCommand(command: EditCommand): void;
  /** What each stem plays now, for the meters of the layers panel (null before a song is loaded). */
  activity(): Activity | null;
  enterVR(): void;
  exitVR(): void;
  /**
   * Player commands used in VR (controllers, spatial panel, pinch; 07-xr-mode requirements 3–5): the same functions
   * as the 2D player bar. Cheap: does not rebuild the world.
   */
  setControls(controls: WorldControls | null): void;
  /** Camera commands of the navigation mode (08-navigation-mode requirements 1, 4): never touch the world state. */
  setCameraMode(mode: CameraMode): void;
  /** Routes of the vehicles the viewer can board in this world (`metro-A`, `metro-B`, `loop`); empty when there is none. */
  rideRoutes(): string[];
  /** Chooses the route of the ride mode (boards it at once when already riding). */
  setRideRoute(id: string): void;
  /** Ride mode: follow bends and head turns more slowly (reduce turns). */
  setRideCalm(on: boolean): void;
  /** Ride mode seen from behind the vehicle (free follow camera) or from its cab. */
  setRideChase(on: boolean): void;
  /** Flies the Explore camera to the vehicle of the current route. */
  seeVehicle(): void;
  /** Ambient sound of the ride (wheels, wind, water, a chime at a stop); on unless the system asks for reduced motion. */
  setRideSound(on: boolean): void;
  /** Gets off at the stop the ridden vehicle waits at: the walk starts on the ground below it. */
  getOff(): void;
  setViewPreset(id: ViewPresetId): void;
  resetView(): void;
  /**
   * Pegman drop: the walker lands (Superman style) on the ground under the canvas point; the view does not change
   * before. False when the point is not on the ground (sky).
   */
  landAt(clientX: number, clientY: number): boolean;
  /** Shows the landing circle under a client pixel while the pegman is dragged; `null` hides it. */
  showLanding(point: { x: number; y: number } | null): void;
  /**
   * Plan point (metres from the centre of the plate: the space of `layout.placed`) under a client pixel, or null above
   * the horizon. Pure read: never touches the world state.
   */
  planPointAt(clientX: number, clientY: number): { x: number; z: number } | null;
  /** Shows the drop marker under a client pixel while an object is dragged over the world; `null` hides it. */
  showDropMarker(point: { x: number; y: number } | null): void;
  /**
   * Draws a normalized template zone (-1 left/far .. 1 right/near) on the plate as a translucent rectangle; `null`
   * removes it. View-only, survives scene changes.
   */
  setZoneHighlight(zone: ZoneHighlight | null): void;
  /** Map of the walk area (streets, roads, lakes, structures, walker); null before a world is loaded. */
  walkMap(): WalkMapView | null;
  /** Pegman dropped on the map: lands at this world position and starts the walk mode. */
  landAtMap(x: number, z: number): void;
  /** Calls `listener(state)` now and whenever the camera mode or selected preset changes. */
  onNavigationChange(listener: (state: NavigationState) => void): () => void;
  /** Calls `listener(immersive)` now and whenever an XR session starts or ends; returns an unsubscribe function. */
  onSessionChange(listener: (immersive: boolean) => void): () => void;
  isVRSupported(): Promise<boolean>;
  /**
   * Parks the world while no page shows it: the canvas leaves the page and shrinks to 1 x 1 (a negligible fill cost),
   * the resize observer stops. Everything else (views, models, shader programs) stays, ready for `attach`.
   */
  park(): void;
  /** Puts a parked world into a new container and fits it to that container. */
  attach(container: HTMLDivElement): void;
  dispose(): void;
}

type WorldLike = Pick<IWSDK.World, "launchXR" | "exitXR" | "destroy"> & {
  camera: Pick<
    IWSDK.World["camera"],
    "position" | "lookAt" | "fov" | "aspect" | "near" | "updateProjectionMatrix"
  >;
  renderer: Pick<
    IWSDK.World["renderer"],
    "dispose" | "forceContextLoss" | "domElement" | "setPixelRatio" | "setSize" | "getContext"
  >;
  session: XRSession | undefined;
  visibilityState: {
    readonly value: string;
    subscribe(fn: (value: string) => void): () => void;
  };
};

export interface WorldHostDeps {
  installEmulator(): Promise<void>;
  createWorld(container: HTMLElement): Promise<WorldLike>;
  /** Registers the music systems on the world (`installMusicSystems`). */
  installScene(world: WorldLike): Promise<InstalledScene>;
  xr(): Pick<XRSystem, "isSessionSupported"> | undefined;
}

let emulatorInstalled = false;
// IWSDK 1.1.0: two concurrent World.create calls leave one pending forever (seen with React StrictMode's
// double mount), so world creation is serialized.
let creationQueue: Promise<unknown> = Promise.resolve();

const defaultDeps: WorldHostDeps = {
  async installEmulator() {
    if (process.env.NODE_ENV !== "development" || emulatorInstalled) return;
    // Desktop Chrome exposes a native navigator.xr without a headset: replace it with the emulator.
    // A real headset (Quest Browser) keeps its native runtime.
    const nativeVR = await navigator.xr
      ?.isSessionSupported("immersive-vr")
      .catch(() => false);
    if (nativeVR) return;
    const { XRDevice, metaQuest3 } = await import("iwer");
    const device = new XRDevice(metaQuest3);
    device.installRuntime({ forceInstall: true }); // before World.create; once per page
    // Development only: lets the IWER check script (07-xr-mode) drive the emulated controllers and hands.
    devHooks().__mwXRDevice = device;
    emulatorInstalled = true;
  },
  async createWorld(container) {
    const { World, SessionMode, ReferenceSpaceType } =
      await import("@iwsdk/core");
    return World.create(container, {
      xr: {
        sessionMode: SessionMode.ImmersiveVR,
        referenceSpace: ReferenceSpaceType.LocalFloor,
        offer: "none",
        // Optional: controllers keep working when the runtime has no hand tracking (07-xr-mode requirement 1.2).
        features: { handTracking: true },
      },
    });
  },
  async installScene(world) {
    const { installMusicSystems } = await import("./systems/world-systems");
    const { installXRSystems } = await import("./systems/xr-systems");
    const { installXRPanel } = await import("./systems/xr-panel-system");
    const { installNavigation, disposeNavigation } =
      await import("./systems/navigation-system");
    // `?perf=1` logs draw calls and triangles once per second (04-default-template requirement 7.3).
    const perfLog =
      typeof location !== "undefined" &&
      new URLSearchParams(location.search).get("perf") === "1";
    const { Vector3 } = await import("three");
    const tmp = new Vector3();
    const tmp2 = new Vector3();
    const groundPoint = (clientX: number, clientY: number, groundY: number): { x: number; z: number } | null => {
      const cam = (world as IWSDK.World).camera;
      const el = world.renderer.domElement;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      cam.updateMatrixWorld();
      tmp
        .set(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2, 0.5)
        .unproject(cam);
      const dy = tmp.y - cam.position.y;
      if (dy > -1e-6) return null;
      const k = (groundY - cam.position.y) / dy;
      return k > 0
        ? { x: cam.position.x + (tmp.x - cam.position.x) * k, z: cam.position.z + (tmp.z - cam.position.z) * k }
        : null;
    };
    // Landing marker: a flat translucent disc with a brighter rim, drawn over the ground.
    const { Mesh, Group, CircleGeometry, RingGeometry, MeshBasicMaterial, DoubleSide } = await import("three");
    const marker = new Group();
    const discMaterial = new MeshBasicMaterial({
      color: 0xffb000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
    });
    const rimMaterial = new MeshBasicMaterial({
      color: 0xffd060,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
    });
    const disc = new Mesh(new CircleGeometry(1, 48), discMaterial);
    const rim = new Mesh(new RingGeometry(0.88, 1, 48), rimMaterial);
    for (const m of [disc, rim]) {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 999;
      marker.add(m);
    }
    marker.visible = false;
    (world as IWSDK.World).scene.add(marker);
    const scene = installMusicSystems(world as IWSDK.World, { perfLog });
    // Zone highlight: one flat translucent rectangle with a brighter outline, in the plan's space (the scene root).
    const { PlaneGeometry, BufferGeometry, Float32BufferAttribute, LineLoop, LineBasicMaterial } = await import("three");
    const zoneFillGeometry = new PlaneGeometry(1, 1);
    zoneFillGeometry.rotateX(-Math.PI / 2);
    const zoneEdgeGeometry = new BufferGeometry();
    zoneEdgeGeometry.setAttribute(
      "position",
      new Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3),
    );
    const zoneFillMaterial = new MeshBasicMaterial({
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: DoubleSide,
    });
    const zoneEdgeMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false });
    const zoneMesh = new Mesh(zoneFillGeometry, zoneFillMaterial);
    zoneMesh.add(new LineLoop(zoneEdgeGeometry, zoneEdgeMaterial));
    zoneMesh.renderOrder = 20;
    zoneMesh.visible = false;
    scene.root.add(zoneMesh);
    const rig = installXRSystems(
      world as IWSDK.World,
      scene.anchorEntity,
      scene.anchor,
    );
    installXRPanel(world as IWSDK.World, scene.anchorEntity, rig);
    const navigation = installNavigation(
      world as IWSDK.World,
      world.camera,
      () => world.renderer.domElement.clientHeight || 1,
    );
    return {
      navigation,
      disposeNavigation: () => {
        disposeNavigation(navigation);
        (world as IWSDK.World).scene.remove(marker);
        scene.root.remove(zoneMesh);
        zoneFillGeometry.dispose();
        zoneEdgeGeometry.dispose();
        zoneFillMaterial.dispose();
        zoneEdgeMaterial.dispose();
        for (const m of [disc, rim]) {
          m.geometry.dispose();
          (m.material as { dispose(): void }).dispose();
        }
      },
      setScene: (plan, clock) => scene.setScene(plan, clock),
      setLightLevel: (level) => scene.setLightLevel(level),
      setScaleMode: (mode) => scene.setScaleMode(mode),
      setEditRay: (target) => {
        if (!target) {
          rig.editRay = null;
          return;
        }
        // World-space controller ray → the plan's space (the scene root), direction re-normalized (the root is scaled).
        const toPlan = (ray: { origin: Vec3; dir: Vec3 }) => {
          const root = scene.root;
          root.updateWorldMatrix(true, false);
          const o = root.worldToLocal(
            new Vector3(ray.origin.x, ray.origin.y, ray.origin.z),
          );
          const tip = root.worldToLocal(
            new Vector3(
              ray.origin.x + ray.dir.x,
              ray.origin.y + ray.dir.y,
              ray.origin.z + ray.dir.z,
            ),
          );
          const d = tip.sub(o).normalize();
          return {
            origin: { x: o.x, y: o.y, z: o.z },
            dir: { x: d.x, y: d.y, z: d.z },
          };
        };
        rig.editRay = {
          rayDown: (ray) => target.rayDown(toPlan(ray)),
          rayMove: (ray) => target.rayMove(toPlan(ray)),
          rayUp: () => target.rayUp(),
        };
      },
      setControls: (controls) => {
        rig.controls = controls;
      },
      addToRoot: (object) => {
        scene.root.add(object);
      },
      setLandingMarker: (at) => {
        if (!at) {
          marker.visible = false;
          return;
        }
        marker.position.set(at.x, at.y + 0.005, at.z);
        marker.scale.setScalar(at.radius);
        marker.visible = true;
      },
      groundAt: (clientX, clientY, groundY) => groundPoint(clientX, clientY, groundY),
      planAt: (clientX, clientY) => {
        const root = scene.root;
        root.updateWorldMatrix(true, false);
        const y = tmp2.setFromMatrixPosition(root.matrixWorld).y;
        const ground = groundPoint(clientX, clientY, y);
        if (!ground) return null;
        const local = root.worldToLocal(tmp2.set(ground.x, y, ground.z));
        return {
          plan: { x: local.x, z: local.z },
          world: { x: ground.x, y, z: ground.z },
          unit: root.scale.x,
        };
      },
      setZoneRect: (rect) => {
        if (!rect) {
          zoneMesh.visible = false;
          return;
        }
        zoneMesh.position.set(rect.cx, ZONE_LIFT, rect.cz);
        zoneMesh.scale.set(Math.max(rect.w, 1e-3), 1, Math.max(rect.d, 1e-3));
        zoneFillMaterial.color.set(rect.color);
        zoneEdgeMaterial.color.set(rect.color).offsetHSL(0, 0, 0.25);
        zoneMesh.visible = true;
      },
      project: (p) => {
        const root = scene.root;
        root.updateWorldMatrix(true, false);
        tmp
          .set(p.x, p.y, p.z)
          .applyMatrix4(root.matrixWorld)
          .project((world as IWSDK.World).camera);
        if (tmp.z > 1 || tmp.z < -1) return null;
        const el = world.renderer.domElement;
        return {
          x: ((tmp.x + 1) / 2) * el.clientWidth,
          y: ((1 - tmp.y) / 2) * el.clientHeight,
        };
      },
    };
  },
  xr: () => (typeof navigator === "undefined" ? undefined : navigator.xr),
};

/** Development-only globals read by the IWER check script (`scripts/xr-check.mjs`). */
function devHooks(): { __mwWorld?: unknown; __mwXRDevice?: unknown; __mwNav?: unknown } {
  return globalThis as { __mwWorld?: unknown; __mwXRDevice?: unknown; __mwNav?: unknown };
}

/** `VisibilityState.NonImmersive` of IWSDK (kept as a literal so this module does not load IWSDK eagerly). */
const NON_IMMERSIVE = "non-immersive";
/** Height of the zone rectangle above the plate top (plan units): no z-fighting with the ground. */
const ZONE_LIFT = 0.06;
/** Radius of the drop marker, in plan units (metres from the centre of the plate). */
const DROP_MARKER_RADIUS = 2;

/** Device pixel ratio cap (I2 requirement 1): beyond 2 the fill cost grows with no visible gain. */
export const MAX_PIXEL_RATIO = 2;
/** Pixel ratio cap of the `low` render quality (15-render-quality requirement 2): still sharper than 1 on a phone. */
export const LOW_PIXEL_RATIO = 1.25;
/** Frames drawn after a scene change before the world counts as ready. */
const SETTLE_FRAMES = 3;

/**
 * Pixel ratio actually used for a device ratio and a render quality: in `[1, cap]`, `cap` 2 (`high`) or 1.25 (`low`).
 * The tier, not a hardware guess, decides: phones report rounded memory and the dev XR emulator a headset user agent.
 */
export function cappedPixelRatio(devicePixelRatio: number, quality: RenderQuality = qualityStore.quality): number {
  return Math.min(
    quality === "low" ? LOW_PIXEL_RATIO : MAX_PIXEL_RATIO,
    Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1),
  );
}

type Point = { x: number; y: number; z: number };

/** Desktop isometric pose (04-default-template requirement 1): azimuth / elevation around the diorama centre. */
export function desktopCameraPose(aspect: number = DESKTOP_REFERENCE_ASPECT): {
  position: Point;
  target: Point;
} {
  const az = (DESKTOP_CAMERA_AZIMUTH_DEG * Math.PI) / 180;
  const el = (DESKTOP_CAMERA_ELEVATION_DEG * Math.PI) / 180;
  const target = {
    x: DIORAMA_POSITION.x + DESKTOP_CAMERA_TARGET_OFFSET.x,
    y: DIORAMA_POSITION.y + DESKTOP_CAMERA_TARGET_OFFSET.y,
    z: DIORAMA_POSITION.z + DESKTOP_CAMERA_TARGET_OFFSET.z,
  };
  const r = cinematicDistance(aspect);
  return {
    position: {
      x: target.x + r * Math.cos(el) * Math.sin(az),
      y: target.y + r * Math.sin(el),
      z: target.z + r * Math.cos(el) * Math.cos(az),
    },
    target,
  };
}

export function createMusicWorld(
  container: HTMLDivElement,
  deps: WorldHostDeps = defaultDeps,
): Promise<WorldHandle> {
  const run = creationQueue.then(() => buildWorld(container, deps));
  creationQueue = run.catch(() => undefined);
  return run;
}

async function buildWorld(
  container: HTMLDivElement,
  deps: WorldHostDeps,
): Promise<WorldHandle> {
  await deps.installEmulator();
  let world: WorldLike;
  try {
    world = await deps.createWorld(container);
  } catch (err) {
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    throw err;
  }
  const onContextLost = (e: Event): void => {
    e.preventDefault();
    console.warn("[world-host] WebGL context lost");
  };
  world.renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);
  const scene = await deps.installScene(world);
  if (process.env.NODE_ENV === "development") devHooks().__mwWorld = world; // read by scripts/xr-check.mjs
  // Desktop isometric view of the diorama; in XR the headset pose drives the camera (restored on exit by IWSDK).
  // The element the canvas lives in: it changes when a parked world is attached to a new page (see `world-keepalive`).
  let host: HTMLDivElement = container;
  const aspect = host.clientWidth / Math.max(1, host.clientHeight);
  const { position, target } = desktopCameraPose(
    aspect > 0 ? aspect : undefined,
  );
  world.camera.fov = DESKTOP_CAMERA_FOV_DEG;
  world.camera.updateProjectionMatrix();
  world.camera.position.set(position.x, position.y, position.z);
  world.camera.lookAt(target.x, target.y, target.z);
  let disposed = false;
  const nav = scene.navigation;
  if (process.env.NODE_ENV === "development") devHooks().__mwNav = nav;
  // The canvas follows its container (I2 requirement 1); in XR the headset owns the drawing buffer size.
  const fit = (): void => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (disposed || world.session || width < 1 || height < 1) return;
    world.renderer.setPixelRatio(
      cappedPixelRatio(globalThis.devicePixelRatio ?? 1),
    );
    world.renderer.setSize(width, height);
    world.camera.aspect = width / height;
    world.camera.updateProjectionMatrix();
    nav.setAspect(width / height);
  };
  fit();
  const resizeObserver =
    typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
  // Render quality (15-render-quality requirement 2): a CPU rasterizer starts on `low`; a change refits the canvas.
  const gl = world.renderer.getContext();
  const glInfo = gl.getExtension("WEBGL_debug_renderer_info");
  qualityStore.noteRenderer(String(gl.getParameter(glInfo ? glInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ""));
  const offQuality = qualityStore.subscribe(() => fit());
  // One fps probe per page, outside XR, only while `high` is a guess (performance.now times frames, not visuals).
  let probe: FpsProbe | null = qualityStore.state.userChosen || qualityStore.quality === "low" ? null : new FpsProbe();
  const probeFrame = (): void => {
    if (!probe || world.session) return;
    const verdict = probe.frame(performance.now());
    if (verdict === "measuring") return;
    probe = null;
    if (verdict === "downgrade") qualityStore.autoDowngrade();
  };
  resizeObserver?.observe(host);
  // Scale (I7): the world around the viewer in VR and in the walk mode, the diorama otherwise.
  let inSession = false;
  // The horizon preset opens the lens (the 20 degree tele lens only frames the plate); any other preset restores it.
  let wide = false;
  const applyScale = (): void => {
    // The dome world is the big world in every mode: the orbit camera (explore, cinematic) is mapped to it by
    // `viewToWorld`, so the whole landscape around the plate is in the frame.
    const big = inSession || nav.mode === "walk" || nav.mode === "ride" || domeStore.enabled;
    scene.setScaleMode(big ? "immersive" : "diorama");
    // The table-top world: never zoom out past the frame of the world (the aspect decides: a portrait phone needs more).
    nav.maxDistance = big ? NAV_DISTANCE_MAX_WORLD_M : Math.min(NAV_DISTANCE_MAX_M, NAV_FIT_WORLD_WIDTH / Math.max(0.5, world.camera.aspect));
    if (nav.state.preset === "horizon") wide = true;
    else if (nav.state.preset !== null || nav.mode === "cinematic")
      wide = false;
    const fov =
      nav.mode === "walk" || nav.mode === "ride"
        ? WALK_FOV_DEG
        : wide && !inSession
          ? HORIZON_FOV_DEG
          : !inSession && (nav.mode === "explore" || domeStore.enabled)
            ? 52
            : DESKTOP_CAMERA_FOV_DEG;
    if (!world.session && world.camera.fov !== fov) {
      world.camera.fov = fov;
      world.camera.updateProjectionMatrix();
    }
  };
  const offSession = world.visibilityState.subscribe((state) => {
    inSession = state !== NON_IMMERSIVE;
    applyScale();
    if (state === NON_IMMERSIVE) fit(); // back from XR: restore the window size
  });
  const offScale = nav.subscribe(applyScale);
  const canvas = world.renderer.domElement;
  nav.reducedMotion =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  let loaded: {
    analysis: EngineAnalysis;
    template: WorldTemplate;
    seed: number;
  } | null = null;
  let edits: LayoutEdits = EMPTY_EDITS;
  const noteListeners = new Set<(event: NoteEditEvent) => void>();
  const synth = new NoteSynth();
  const projector = scene.project;
  const scorePlayer = new ScorePlayer(synth, {
    now: () => baseClock?.now() ?? 0,
    isPlaying: () => baseClock?.isPlaying?.() ?? false,
    rate: () => baseClock?.rate?.() ?? 1,
  });
  const editor = new EditController({
    plan: () => basePlan,
    now: () => baseClock?.now() ?? 0,
    hidden: () => layerStore.hidden,
    project: (p) => (projector ? projector(p) : null),
    synth,
    playOnly: true,
    emit: (event) => noteListeners.forEach((l) => l(event)),
  });
  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  // Capture phase: a press on a note belongs to the editor, so the camera does not orbit (requirement 1).
  const onDown = (e: PointerEvent): void => {
    if (e.button === 0 && editor.pointerDown(local(e), e.shiftKey)) {
      e.stopImmediatePropagation();
      canvas.setPointerCapture?.(e.pointerId);
    }
  };
  const onMove = (e: PointerEvent): void => {
    editor.pointerMove(local(e));
    if (editor.capturing) e.stopImmediatePropagation();
  };
  const onUp = (e: PointerEvent): void => {
    if (editor.capturing) e.stopImmediatePropagation();
    editor.pointerUp();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") editor.cancel();
  };
  canvas.addEventListener("pointerdown", onDown, true);
  canvas.addEventListener("pointermove", onMove, true);
  canvas.addEventListener("pointerup", onUp, true);
  canvas.addEventListener("pointercancel", onUp, true);
  globalThis.addEventListener?.("keydown", onKey);
  const detachKeyboard = keyboardPad.attach(window, () => inSession);
  const unbindNav = bindNavigationInput(
    canvas,
    nav.input,
    () => nav.acceptsInput,
    {
      wheelPerPixel: NAV_WHEEL_ZOOM,
      // Walk mode: hold the right button anytime, or the left one while the song plays (paused, it picks and drags notes).
      lockLook: (button) =>
        nav.mode === "walk" &&
        (button === 2 || (button === 0 && baseClock?.isPlaying?.() === true)),
    },
  );
  const unbind = (): void => {
    unbindNav();
    detachKeyboard();
    canvas.removeEventListener("pointerdown", onDown, true);
    canvas.removeEventListener("pointermove", onMove, true);
    canvas.removeEventListener("pointerup", onUp, true);
    canvas.removeEventListener("pointercancel", onUp, true);
    globalThis.removeEventListener?.("keydown", onKey);
    editor.setEnabled(false);
    scorePlayer.stop();
    synth.dispose();
  };
  // `touch-action: none` only while exploring, so the cinematic page scrolls as before (requirement 2.4).
  const offTouch = nav.subscribe((state) => {
    canvas.style.touchAction = state.mode !== "cinematic" ? "none" : "";
    if (
      state.mode !== "walk" &&
      canvas.ownerDocument?.pointerLockElement === canvas
    ) {
      canvas.ownerDocument.exitPointerLock();
    }
  });

  let basePlan: SpawnPlan | null = null;
  // The dome world asked by the view; the default plate world (reference image) never takes it: it keeps its dark
  // square plate, its own hills and its palette sky.
  let requestedDome: DomeSettings | null = null;
  const applyDome = (): void => {
    if (!requestedDome) return;
    const enabled = requestedDome.enabled && !(basePlan !== null && templateKeepsPlate(basePlan.template));
    const was = domeStore.enabled;
    domeStore.set({ enabled, landscape: requestedDome.landscape });
    if (enabled !== was) nav.setDome(enabled);
  };
  let baseClock: WorldClock | null = null;
  // Walk mode: the plate and the structures that have landed (recomputed twice a second at most).
  const centre = anchorPlacement("immersive");
  let mapCache: { plan: SpawnPlan; features: WalkMapFeatures } | null = null;
  let cache: {
    plan: SpawnPlan;
    slot: number;
    circles: readonly Circle[];
  } | null = null;
  const walkBounds = {
    cx: centre.x,
    cz: centre.z,
    half: plateWidthM("immersive") / 2,
  };
  nav.configureWalk(walkBounds, () => {
    if (!basePlan || !baseClock) return [];
    setWorldSpan(worldSpan(basePlan.template));
    const radius = targetRadiusM();
    setNavTargetRadius(radius);
    nav.targetRadius = radius;
    const half = worldWidthM("immersive") / 2;
    walkBounds.half = half;
    nav.updateWalkBounds({ half, startDz: walkStartDz() });
    const slot = Math.floor(baseClock.now() * 5); // cars and animals move: 5 Hz
    if (cache?.plan !== basePlan || cache.slot !== slot) {
      const scale = rootScale("immersive", basePlan.template.terrain.size);
      cache = {
        plan: basePlan,
        slot,
        circles: obstaclesAt(basePlan, baseClock.now(), scale, centre),
      };
    }
    return cache.circles;
  });
  // Walk mode follows the ground: the deck of a bridge lifts the eye (plate units to metres through the plate scale).
  let groundCache: { plan: SpawnPlan; city: City | null; noteTimes: number[] } | null = null;
  const groundY = (x: number, z: number): number => {
    if (!basePlan) return 0;
    if (groundCache?.plan !== basePlan) {
      groundCache = {
        plan: basePlan,
        city: templateHasCity(basePlan.template)
          ? cityOf(basePlan.template, basePlan.seed)
          : null,
        noteTimes: basePlan.records.filter((r) => r.landAt >= 0).map((r) => r.landAt), // as the city view lays its bridges
      };
    }
    if (!groundCache.city) return 0;
    const k = rootScale("immersive", basePlan.template.terrain.size);
    const built = bridgeBuilt(groundCache.noteTimes, baseClock?.now() ?? 0);
    return groundHeightAt(groundCache.city, (x - centre.x) / k, (z - centre.z) / k, built) * k;
  };
  nav.setGroundHeight(groundY);
  // Ride mode (V01): a passenger of the first train of a route; the routes follow the transit of the town.
  let routeCache: { plan: SpawnPlan; routes: RideRoute[]; scale: number } | null = null;
  let rideId: string | null = null;
  let frameT: number | null = null;
  const routesOf = (): RideRoute[] => {
    if (!basePlan) return [];
    if (routeCache?.plan !== basePlan) {
      const line = templateHasCity(basePlan.template) ? null : tourOf(basePlan.template);
      routeCache = {
        plan: basePlan,
        routes: templateHasCity(basePlan.template)
          ? rideRoutes(cityOf(basePlan.template, basePlan.seed), templateIsCity(basePlan.template), streetTrafficOf(basePlan))
          : line ? tourRoutes(line) : [],
        scale: rootScale("immersive", basePlan.template.terrain.size),
      };
    }
    return routeCache.routes;
  };
  const currentRoute = (): RideRoute | null => {
    const routes = routesOf();
    return routes.find((r) => r.id === rideId) ?? routes[0] ?? null;
  };
  nav.configureRide(() => {
    const route = currentRoute();
    if (!route || !baseClock || !routeCache) return null;
    // The very instant the vehicles are drawn at (the frame's world state), so the eye never drifts against its own pod.
    const p = route.at(frameT ?? baseClock.now());
    const k = routeCache.scale;
    return { x: centre.x + p.x * k, y: p.y * k, z: centre.z + p.z * k, hx: p.hx, hz: p.hz, size: route.size * k };
  });
  nav.configureRideClear((from, to) => {
    if (!basePlan || !routeCache || !templateHasCity(basePlan.template)) return 1;
    const k = routeCache.scale;
    const plate = (p: { x: number; y: number; z: number }) => ({ x: (p.x - centre.x) / k, y: p.y / k, z: (p.z - centre.z) / k });
    return chaseClearance(cityOf(basePlan.template, basePlan.seed), plate(from), plate(to));
  });
  // A plan with a keep starts the walk on the south side of its plinth, not on top of the empty plinth (the keep is a monument the music builds).
  const walkStartDz = (): number | undefined => {
    if (!basePlan || !templateHasCity(basePlan.template)) return undefined;
    const city = cityOf(basePlan.template, basePlan.seed);
    const k = rootScale("immersive", basePlan.template.terrain.size);
    if (city.keep <= 0 && city.paths.length === 0) return undefined;
    // On the road nearest the usual start (30 m south of the middle, or the south side of the keep), never inside a house or a fountain.
    const z0 = city.keep > 0 ? city.keep + 0.35 : WALK_DEFAULT_START_DZ / k;
    return (walkStartZ(city, z0) ?? z0) * k;
  };
  let landingMarkerActive = false;
  // Halo of the followed vehicle, seen from every view but the cab (V01).
  const rideMarker = new RideMarker();
  scene.addToRoot?.(rideMarker.object);
  const updateRideMarker = (t: number): void => {
    const route = nav.mode === "ride" && !nav.chasing ? null : currentRoute();
    rideMarker.update(route ? route.at(t) : null, route ? route.size : 0, t);
    nav.setRideStop(nav.mode === "ride" && !!route?.stopAt(t));
  };
  // Inside of the car the cab view drives (R7.3).
  const rideCockpit = new RideCockpit();
  scene.addToRoot?.(rideCockpit.object);
  const updateRideCockpit = (t: number): void => {
    // "My car" is the roadster in every view, whether or not its street car has landed yet (a street car is drawn only
    // once a car note has landed on its slot, so the halo and the follow camera would point at an empty road): the
    // street car it replaces is not drawn.
    const route = currentRoute();
    const seat = route && route.kind === "car" ? route.at(t) : null;
    rideCockpit.update(seat, route ? route.size / 4 : 0); // a car's `size` is four eye heights
    setRiddenCar(seat && rideCockpit.ready && route ? route.at : null);
  };
  // Boarding (or choosing another vehicle) while paused: no frame runs, so read the stop from the last frame time.
  const refreshRideStop = (): void => {
    const route = currentRoute();
    const t = frameT ?? baseClock?.now() ?? 0;
    nav.setRideStop(nav.mode === "ride" && !!route?.stopAt(t));
  };
  const offRideStop = nav.subscribe(refreshRideStop);
  // Ambient sound of the ride (R10): driven by the frame time of the world (the audio clock), silent in a pause.
  const rideSound = new RideSound();
  let rideSoundOn = !nav.reducedMotion;
  const updateRideSound = (t: number): void => {
    const route = nav.mode === "ride" ? currentRoute() : null;
    const speed = route ? Math.hypot(route.at(t).x - route.at(t - 0.25).x, route.at(t).z - route.at(t - 0.25).z) / 0.25 / (route.size || 1) : 0;
    rideSound.update(rideSoundAt(route?.sound ?? "rail", speed, !!route && rideSoundOn), baseClock?.isPlaying?.() ?? false, !!route?.stopAt(t));
  };
  const withFrameHook = (c: WorldClock): WorldClock => ({
    now: () => c.now(),
    onTime: (t: number) => {
      frameT = t;
      updateRideMarker(t);
      updateRideCockpit(t);
      updateRideSound(t);
    },
    isPlaying: c.isPlaying ? () => c.isPlaying!() : undefined,
    rate: c.rate ? () => c.rate!() : undefined,
    onFrame: () => {
      if (settleFrames > 0 && --settleFrames === 0) {
        const done = waiters;
        waiters = [];
        for (const resolve of done) resolve();
      }
      scorePlayer.frame();
      probeFrame();
      // Ripples of the lakes: the shared water clock, and the walker's feet in plate units.
      setWaterTime(performance.now() / 1000);
      const w = nav.mode === "walk" ? nav.walkPose : null;
      if (w && basePlan) {
        const k = rootScale("immersive", basePlan.template.terrain.size);
        setWaterWalker((w.x - centre.x) / k, (w.z - centre.z) / k, true);
      } else setWaterWalker(0, 0, false);
      if (landingMarkerActive && !nav.isLanding) {
        landingMarkerActive = false;
        scene.setLandingMarker?.(null);
      }
    },
  });
  let override: PaletteOverride | null = null;
  let layout: LayoutMode = DEFAULT_LAYOUT;
  // Frames still to draw before the last scene change counts as ready (views are built by the systems after `show`).
  let settleFrames = 0;
  let waiters: Array<() => void> = [];
  // The zone drawn on the plate (view-only): redrawn after each scene change, the plate size comes from the template.
  let requestedZone: ZoneHighlight | null = null;
  const applyZone = (): void => {
    if (disposed) return;
    const template = basePlan?.template;
    scene.setZoneRect?.(requestedZone && template ? zoneToPlateRect(requestedZone, worldSize(template)) : null);
  };
  const show = (): void => {
    applyZone();
    settleFrames = SETTLE_FRAMES;
    if (basePlan && baseClock)
      scene.setScene(
        applyPaletteOverride(basePlan, override),
        withFrameHook(baseClock),
      );
  };

  return {
    load({ analysis, template, seed, clock }) {
      if (disposed) return;
      // A color choice belongs to one template: a different template starts from its own colors.
      const newWorld = !basePlan || basePlan.template.id !== template.id;
      if (basePlan && basePlan.template.id !== template.id) override = null;
      loaded = { analysis, template, seed };
      basePlan = buildSpawnPlan(analysis, template, seed, edits, layout);
      baseClock = clock;
      applyDome(); // the dome follows the template: the plate world never takes it
      setWorldSpan(worldSpan(template));
      const radius = targetRadiusM();
      setNavTargetRadius(radius);
      nav.targetRadius = radius;
      const half = worldWidthM("immersive") / 2;
      walkBounds.half = half;
      nav.updateWalkBounds({ half, dome: domeStore.enabled, startDz: walkStartDz() });
      show();
      // A polished world with the photographic sky starts low and far, so the horizon and the dome are in the frame.
      if (
        newWorld &&
        template.fx.material === "polished" &&
        weatherStore.settings.realSky &&
        nav.mode === "cinematic"
      )
        nav.setPreset("horizon");
    },
    setEdits(next) {
      if (disposed) return;
      edits = next;
      if (!loaded) return;
      basePlan = buildSpawnPlan(
        loaded.analysis,
        loaded.template,
        loaded.seed,
        edits,
        layout,
      );
      show();
    },
    setScore(notes) {
      if (disposed) return;
      if (notes === null) {
        scorePlayer.stop();
        return;
      }
      scorePlayer.setScore(notes);
      scorePlayer.start();
    },
    setEditMode(enabled) {
      if (disposed) return;
      editor.setEnabled(enabled);
      scene.setEditRay?.(enabled ? editor : null);
    },
    onNoteEvent(listener) {
      noteListeners.add(listener);
      return () => noteListeners.delete(listener);
    },
    editCommand(command) {
      if (disposed) return;
      if (command.type === "select") editor.selectRelative(command.direction);
      else if (command.type === "nudge") editor.nudge(command.steps);
      else if (command.type === "play") editor.playSelected();
      else editor.cancel();
    },
    setLightLevel(level) {
      if (!disposed) scene.setLightLevel(level);
    },
    activity() {
      return basePlan && baseClock
        ? activityAt(basePlan, baseClock.now())
        : null;
    },
    setLayout(next) {
      if (disposed || next === layout) return;
      layout = next;
      if (!loaded) return;
      basePlan = buildSpawnPlan(
        loaded.analysis,
        loaded.template,
        loaded.seed,
        edits,
        layout,
      );
      show();
    },
    setWeather(mode) {
      if (!disposed) weatherStore.set(mode);
    },
    setSky(sky) {
      if (!disposed)
        weatherStore.patch({ time: sky.time, realSky: sky.realSky });
    },
    setDome(dome) {
      if (disposed) return;
      requestedDome = dome;
      applyDome();
    },
    setAuroraSky(enabled) {
      if (!disposed) skyStore.set(enabled);
    },
    setHiddenLayers(hidden) {
      if (!disposed) layerStore.set(hidden);
    },
    whenReady() {
      if (disposed || settleFrames === 0) return Promise.resolve();
      return new Promise<void>((resolve) => waiters.push(resolve));
    },
    setPaletteOverride(next) {
      if (disposed) return;
      // The page re-sends the override after every load: an unchanged one must not rebuild every view a second time.
      if (JSON.stringify(next) === JSON.stringify(override)) return;
      override = next;
      show();
    },
    setControls(controls) {
      if (!disposed) scene.setControls(controls);
    },
    setCameraMode(mode) {
      if (!disposed) nav.setMode(mode);
    },
    rideRoutes() {
      return disposed ? [] : routesOf().map((r) => r.id);
    },
    setRideRoute(id) {
      if (disposed) return;
      rideId = id;
      nav.reboard();
    },
    setRideChase(on) {
      if (!disposed) nav.setChase(on);
    },
    setRideSound(on) {
      rideSoundOn = on;
    },
    getOff() {
      const route = disposed ? null : currentRoute();
      const stop = route && baseClock && routeCache ? route.stopAt(frameT ?? baseClock.now()) : null;
      if (!stop || !routeCache) return;
      const k = routeCache.scale;
      nav.setRideStop(false);
      nav.landAt(centre.x + stop.x * k, centre.z + stop.z * k);
    },
    seeVehicle() {
      const route = disposed ? null : currentRoute();
      if (!route || !baseClock || !routeCache) return;
      const k = routeCache.scale;
      const p = route.at(frameT ?? baseClock.now());
      const view = worldToView({ x: centre.x + p.x * k, y: p.y * k, z: centre.z + p.z * k }, "immersive");
      // Walls of the ground plan (citadel, bastion…): the camera must end above their towers, not inside them.
      const wallTop = basePlan && templateHasCity(basePlan.template) ? Math.max(0, ...cityOf(basePlan.template, basePlan.seed).walls.map((w) => w.height + w.thick * 3 + 0.1)) : 0;
      const clearAbove = Math.max(0, wallTop - p.y) * k / viewDistanceScale("immersive");
      nav.flyTo(view, (route.size * k) / viewDistanceScale("immersive"), clearAbove);
    },
    setRideCalm(on) {
      if (!disposed) nav.calmTurns = on;
    },
    setViewPreset(id) {
      if (!disposed) nav.setPreset(id);
    },
    resetView() {
      if (!disposed) nav.reset();
    },
    planPointAt(clientX, clientY) {
      if (disposed || world.session) return null;
      return scene.planAt?.(clientX, clientY)?.plan ?? null;
    },
    showDropMarker(point) {
      if (disposed || world.session || !point) {
        if (!landingMarkerActive) scene.setLandingMarker?.(null);
        return;
      }
      const hit = scene.planAt?.(point.x, point.y);
      if (!hit) {
        if (!landingMarkerActive) scene.setLandingMarker?.(null);
        return;
      }
      landingMarkerActive = false;
      scene.setLandingMarker?.({ ...hit.world, radius: DROP_MARKER_RADIUS * hit.unit });
    },
    setZoneHighlight(zone) {
      requestedZone = zone;
      applyZone();
    },
    walkMap() {
      const base = disposed ? null : nav.walkMapBase();
      if (!base || !basePlan) return null;
      if (mapCache?.plan !== basePlan) {
        const scale = rootScale("immersive", basePlan.template.terrain.size);
        mapCache = {
          plan: basePlan,
          features: mapFeaturesOf(basePlan, scale, centre),
        };
      }
      return { ...base, ...mapCache.features };
    },
    landAtMap(x, z) {
      if (!disposed && !world.session) {
        nav.landAt(x, z);
        const pose = nav.walkPose;
        if (pose) {
          scene.setLandingMarker?.({ x: pose.x, y: groundY(pose.x, pose.z), z: pose.z, radius: 1.6 }); // on a plinth or a deck, not under it
          landingMarkerActive = true;
        }
      }
    },
    showLanding(point) {
      if (disposed || world.session || !point) {
        if (!landingMarkerActive) scene.setLandingMarker?.(null);
        return;
      }
      landingMarkerActive = false;
      const big = nav.mode === "walk" || domeStore.enabled;
      const y = big ? 0 : DIORAMA_POSITION.y;
      const ground = scene.groundAt?.(point.x, point.y, y);
      if (!ground) {
        scene.setLandingMarker?.(null);
        return;
      }
      const raw = big
        ? ground
        : viewToWorld({ x: ground.x, y: 0, z: ground.z }, "immersive");
      const target = nav.resolveLanding(raw.x, raw.z);
      const markerPos = big
        ? { x: target.x, y: 0, z: target.z }
        : worldToView({ x: target.x, y: 0, z: target.z }, "immersive");
      scene.setLandingMarker?.({
        x: markerPos.x,
        y: big ? groundY(target.x, target.z) : DIORAMA_POSITION.y,
        z: markerPos.z,
        radius: big ? 1.6 : 0.07,
      });
    },
    landAt(clientX, clientY) {
      if (disposed || world.session) return false;
      const ground = scene.groundAt?.(
        clientX,
        clientY,
        nav.mode === "walk" || domeStore.enabled ? 0 : DIORAMA_POSITION.y,
      );
      if (!ground) return false;
      // The explore view shows the diorama scale; the walk mode lives in the big world.
      const big =
        nav.mode === "walk" || domeStore.enabled
          ? ground
          : viewToWorld({ x: ground.x, y: 0, z: ground.z }, "immersive");
      nav.landAt(big.x, big.z);
      const pose = nav.walkPose;
      if (pose) {
        scene.setLandingMarker?.({ x: pose.x, y: 0, z: pose.z, radius: 1.6 });
        landingMarkerActive = true;
      }
      return true;
    },
    onNavigationChange: (listener) => nav.subscribe(listener),
    enterVR: () => world.launchXR(),
    exitVR: () => world.exitXR(),
    onSessionChange(listener) {
      // `subscribe` calls the listener at once with the current value, then on every change.
      return world.visibilityState.subscribe((state) =>
        listener(state !== NON_IMMERSIVE),
      );
    },
    async isVRSupported() {
      const xr = deps.xr();
      return xr
        ? xr.isSessionSupported("immersive-vr").catch(() => false)
        : false;
    },
    park() {
      if (disposed || world.session) return;
      resizeObserver?.disconnect();
      if (world.renderer.domElement.ownerDocument?.pointerLockElement === world.renderer.domElement) {
        world.renderer.domElement.ownerDocument.exitPointerLock();
      }
      world.renderer.setPixelRatio(1);
      world.renderer.setSize(1, 1);
      world.renderer.domElement.remove();
    },
    attach(next) {
      if (disposed) return;
      host = next;
      host.appendChild(world.renderer.domElement);
      resizeObserver?.observe(host);
      fit();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const resolve of waiters.splice(0)) resolve();
      rideMarker.dispose();
      rideCockpit.dispose();
      setRiddenCar(null);
      unbind();
      offTouch();
      resizeObserver?.disconnect();
      offQuality();
      offSession();
      offScale();
      offRideStop();
      rideSound.dispose();
      scene.disposeNavigation();
      if (world.session) world.exitXR();
      world.renderer.domElement.removeEventListener("webglcontextlost", onContextLost, false);
      world.destroy();
      world.renderer.dispose();
      world.renderer.forceContextLoss();
      world.renderer.domElement.remove();
      if (devHooks().__mwWorld === world) delete devHooks().__mwWorld;
    },
  };
}

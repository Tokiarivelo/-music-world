/**
 * Navigation state of one world (08-navigation-mode): camera mode, selected preset, current and goal poses, input.
 * Framework-free so it is tested without IWSDK; `NavigationSystem` calls {@link NavigationController.step} once per
 * frame and copies the pose to `world.camera`. Never reads the audio clock or the spawn plan (requirement 6.1).
 */
import {
  DESKTOP_REFERENCE_ASPECT,
  DIORAMA_POSITION,
  NAV_DISTANCE_MAX_M,
  NAV_AUTO_WALK_DISTANCE_M,
  NAV_DISTANCE_MIN_M,
  NAV_EASE_MAX_SEC,
  NAV_AUTO_ORBIT_DEG_PER_SEC,
  NAV_MAX_STEP_SEC,
  WALK_KEY_LOOK_RAD_PER_SEC,
  WALK_LOOK_RAD_PER_PX,
  WALK_MARGIN_M,
  WALK_PITCH_LIMIT_RAD,
} from "../constants";
import {
  startPose,
  DOME_WALK_RATIO,
  look,
  walk,
  walkCamera,
  landingCamera,
  LANDING_SEC,
  clampToBounds,
  pushOut,
  WALKER_RADIUS_M,
  type Circle,
  type WalkBounds,
  type WalkPose,
} from "./walk-camera";
import {
  NavigationInput,
  emptyDelta,
  type NavigationDelta,
} from "./navigation-input";
import {
  VIEW_PRESETS,
  approachPose,
  cinematicDistance,
  cinematicPose,
  clampPose,
  DEG,
  fly,
  minPitchAt,
  orbit,
  overviewPose,
  pan,
  zoom,
  type OrbitPose,
  type ViewPresetId,
} from "./orbit-camera";
import { NAV_TARGET_RADIUS_M } from "../constants";
import { viewToWorld, worldToView } from "../scale";

export type CameraMode = "cinematic" | "explore" | "walk" | "ride";

/** Where a passenger sits at this instant, in world metres: eye and unit heading of the vehicle (V01 ride view). */
export interface RideSeat {
  x: number;
  y: number;
  z: number;
  hx: number;
  hz: number;
  /** Length of the vehicle in world metres (the follow camera and the fly-to distance are scaled from it). */
  size?: number;
}

/** Follow camera: how far behind (vehicle lengths) and how high above (vehicle lengths) the vehicle it hangs. */
const CHASE_BACK = 4;
/** Closest the follow camera may come to the vehicle (share of its distance) and how fast it backs out again (1/s). */
const CHASE_MIN_SHARE = 0.12;
const CHASE_RELEASE_RATE = 2.5;
interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
const CHASE_UP = 1.6;
/** "See my vehicle": the explore camera ends this many vehicle lengths away, looking down at this angle. */
const FLY_BACK = 6;
const FLY_PITCH_DEG = 32;
/** Steeper angle and safety factor used when the camera must clear a wall (`flyTo`'s `clearAbove`). */
const FLY_CLEAR_PITCH_DEG = 62;
const FLY_CLEAR_MARGIN = 1.15;

/** How fast the view turns toward the heading of the vehicle (1/s), and how long the passenger takes to cross to the other cab. */
const RIDE_TURN_RATE = 4;
/** Reduce turns: the view follows a bend more slowly, so a corner is a gentle drift instead of a swing. */
const RIDE_CALM_TURN_RATE = 1.2;
/** The eye height follows the vehicle with this rate (1/s), so a bump or a slope never shakes the view; a jump above the snap (a seek) is taken at once (world metres). */
const RIDE_EYE_RATE = 5;
const RIDE_EYE_SNAP_M = 4;
const RIDE_SLIDE_SEC = 1;

export interface NavigationState {
  mode: CameraMode;
  /** Preset the camera is on (or moving to); null once the user moves the camera by hand. */
  preset: ViewPresetId | null;
  /** Ride mode seen from behind the vehicle instead of from its cab (free follow camera). */
  chase?: boolean;
  /** Ride mode while the vehicle waits at a stop: "Get off here" is offered (R9). */
  atStop?: boolean;
}

export interface WalkMapBase {
  cx: number;
  cz: number;
  /** Half side (square) or radius (round) of the walkable area, metres. */
  limit: number;
  round: boolean;
  /** Where the walker stands, or where it last stood; null before the first walk. */
  pose: WalkPose | null;
  obstacles: readonly Circle[];
}

export class NavigationController {
  readonly input = new NavigationInput();
  /** Snap instead of easing (prefers-reduced-motion, requirement 4.4). */
  reducedMotion = false;
  /** Ride mode: slower heading follow (reduce turns). */
  calmTurns = false;
  private maxDistanceValue = NAV_DISTANCE_MAX_M;

  /** Farthest any camera pose may be (diorama metres); the host lowers it in the big world, inside the sky dome. */
  get maxDistance(): number {
    return this.maxDistanceValue;
  }

  set maxDistance(value: number) {
    if (value === this.maxDistanceValue) return;
    this.maxDistanceValue = value;
    this.poseValue = this.capped(this.poseValue);
    this.goal = this.capped(this.goal);
  }

  private targetRadiusValue = NAV_TARGET_RADIUS_M;

  get targetRadius(): number {
    return this.targetRadiusValue;
  }

  set targetRadius(value: number) {
    this.targetRadiusValue = value > 0 ? value : NAV_TARGET_RADIUS_M;
  }

  private capped(pose: OrbitPose): OrbitPose {
    return pose.distance > this.maxDistanceValue
      ? { ...pose, distance: this.maxDistanceValue }
      : pose;
  }
  private groundOf: (x: number, z: number) => number = () => 0;
  /** Eye lift above the flat ground, eased so a step onto a deck is a climb, not a jump. */
  private lift = 0;
  private modeValue: CameraMode = "cinematic";
  /** Explore opened by the toggle turns slowly round the target, like a carousel, until the viewer takes the control. */
  private autoOrbit = false;
  private presetValue: ViewPresetId | null = null;
  private poseValue: OrbitPose = cinematicPose();
  private goal: OrbitPose = this.poseValue;
  /** Seconds since the current ease started (snap after `NAV_EASE_MAX_SEC`). */
  private easeElapsed = 0;
  private readonly delta: NavigationDelta = emptyDelta();
  private readonly listeners = new Set<(state: NavigationState) => void>();

  get mode(): CameraMode {
    return this.modeValue;
  }

  get pose(): OrbitPose {
    return this.poseValue;
  }

  get state(): NavigationState {
    const state: NavigationState = { mode: this.modeValue, preset: this.presetValue };
    if (this.chaseValue && this.modeValue === "ride") state.chase = true;
    if (this.atStopValue && this.modeValue === "ride") state.atStop = true;
    return state;
  }

  /** Input is taken in the explore and walk modes, outside XR (the system tells the controller about XR). */
  get acceptsInput(): boolean {
    return this.modeValue !== "cinematic" && !this.immersive;
  }

  private walkBounds: WalkBounds | null = null;
  private obstaclesOf: () => readonly Circle[] = () => [];
  private walkPoseValue: WalkPose | null = null;
  private walkDirty = false;
  /** Where the walker was when the walk mode was left (a click on Walk resumes there). */
  private lastWalkPose: WalkPose | null = null;
  /** Seconds since the walker started to land (`LANDING_SEC` or more: on the ground). */
  private landingElapsed = LANDING_SEC;

  /** Dome world: the walker is confined to the dome and starts at its centre; switches to the walk mode (and back). */
  setDome(on: boolean): void {
    if (this.walkBounds) this.walkBounds = { ...this.walkBounds, dome: on };
    if (on) {
      this.lastWalkPose = null;
      this.walkPoseValue = this.walkBounds ? startPose(this.walkBounds) : null;
      this.walkDirty = true;
      this.setMode("walk");
    } else if (this.modeValue === "walk") this.setMode("cinematic");
  }

  /** The plate the walker stands on and the circles it cannot enter (set by the host, which knows the scale). */
  configureWalk(bounds: WalkBounds, obstacles: () => readonly Circle[]): void {
    this.walkBounds = bounds;
    this.obstaclesOf = obstacles;
    this.lastWalkPose = null;
    if (this.modeValue === "walk") {
      this.walkPoseValue = startPose(bounds);
      this.walkDirty = true;
    }
  }

  /** Height of the ground under a world position (a bridge deck), metres; 0 where the ground is flat. */
  setGroundHeight(fn: (x: number, z: number) => number): void {
    this.groundOf = fn;
  }

  /** Updates the walk bounds (e.g. when world span or dome mode changes). */
  updateWalkBounds(patch: Partial<WalkBounds>): void {
    if (this.walkBounds) this.walkBounds = { ...this.walkBounds, ...patch };
  }

  /**
   * Resolves a landing position (x, z in immersive world metres) by clamping to walk bounds
   * and pushing out of obstacle circles.
   */
  resolveLanding(x: number, z: number): { x: number; z: number } {
    const circles = this.obstaclesOf();
    const bounds = this.walkBounds;
    if (!bounds) return { x, z };
    const inside = clampToBounds(x, z, bounds);
    const free = pushOut(inside.x, inside.z, WALKER_RADIUS_M, circles);
    return clampToBounds(free.x, free.z, bounds);
  }

  /**
   * Superman landing: switches to the walk mode and drops the walker from the sky onto (x, z), facing where the
   * explore camera looked. Input is ignored until it has landed (the view does not change before this call).
   */
  landAt(x: number, z: number): void {
    const bounds = this.walkBounds;
    if (!bounds) return;
    const yaw =
      this.modeValue === "walk" && this.walkPoseValue
        ? this.walkPoseValue.yaw
        : this.poseValue.yaw;
    // Coming from explore, the walker keeps the tilt of the view: a steep look down lands looking down, a shallow one level.
    const pitch =
      this.modeValue === "walk" && this.walkPoseValue
        ? this.walkPoseValue.pitch
        : -Math.max(0, this.poseValue.pitch - 10 * DEG) * 0.45;
    this.setMode("walk");
    const ok = this.resolveLanding(x, z);
    this.walkPoseValue = { x: ok.x, z: ok.z, yaw, pitch };
    this.landingElapsed = this.reducedMotion ? LANDING_SEC : 0;
    this.walkDirty = true;
    this.emit();
  }

  /** Area, walker and structures for the map (any mode: the map also shows while the pegman is dragged). */
  walkMapBase(): WalkMapBase | null {
    const b = this.walkBounds;
    if (!b) return null;
    const obstacles = this.obstaclesOf(); // first: the host refreshes the size of the world there
    const limit = b.dome ? b.half * DOME_WALK_RATIO : b.half + WALK_MARGIN_M;
    return {
      cx: b.cx,
      cz: b.cz,
      limit,
      round: !!b.dome,
      pose: this.walkPoseValue ?? this.lastWalkPose,
      obstacles,
    };
  }

  get walkPose(): WalkPose | null {
    return this.walkPoseValue;
  }

  /** True while the Superman landing animation is playing. */
  get isLanding(): boolean {
    return this.modeValue === "walk" && this.landingElapsed < LANDING_SEC;
  }

  /** Camera of the walk mode once per change (null when not walking or nothing moved). */
  consumeWalkCamera(): ReturnType<typeof walkCamera> | null {
    if (this.modeValue !== "walk" || !this.walkPoseValue || !this.walkDirty)
      return null;
    const landing = this.landingElapsed < LANDING_SEC;
    this.walkDirty = landing;
    return landing
      ? landingCamera(this.walkPoseValue, this.landingElapsed / LANDING_SEC)
      : walkCamera(this.walkPoseValue, this.lift);
  }

  // Ride mode (V01): the camera sits in a vehicle and the head turns freely relative to it.
  private rideSeatOf: () => RideSeat | null = () => null;
  private rideLookYaw = 0;
  private rideLookPitch = 0;
  private rideHeading: number | null = null;
  private rideRaw: { hx: number; hz: number } | null = null;
  private rideEye: { x: number; y: number; z: number } | null = null;
  private rideSlide: { from: { x: number; y: number; z: number }; t: number } | null = null;
  private rideCam: ReturnType<typeof walkCamera> | null = null;
  private rideY: number | null = null;
  private chaseValue = false;
  private atStopValue = false;

  /** The seat of the ride mode (set by the host, which knows the clock and the plate scale); null when the world has no route. */
  /** Turns the head of the passenger (radians from the heading of the vehicle); the shot scripts use it to look round a cab. */
  setRideLook(yaw: number, pitch = 0): void {
    this.rideLookYaw = yaw;
    this.rideLookPitch = pitch;
  }

  private rideClearOf: (from: Vec3Like, to: Vec3Like) => number = () => 1;
  private chaseK = 1;
  /** Gives the share (0..1) of the way from the vehicle to the follow camera that is free of buildings (world metres). */
  configureRideClear(clearOf: (from: Vec3Like, to: Vec3Like) => number): void {
    this.rideClearOf = clearOf;
  }

  configureRide(seatOf: () => RideSeat | null): void {
    this.rideSeatOf = seatOf;
    if (this.modeValue === "ride" && !seatOf()) this.setMode("cinematic");
  }

  private boardRide(): void {
    this.input.clear();
    this.presetValue = null;
    this.rideLookYaw = 0;
    this.rideLookPitch = 0;
    this.rideHeading = null;
    this.rideRaw = null;
    this.rideEye = null;
    this.rideSlide = null;
    this.rideY = null;
    this.rideCam = null;
  }

  /** Boards the (new) vehicle again while riding: the view starts facing forward. */
  reboard(): void {
    if (this.modeValue === "ride") this.boardRide();
  }

  /** The host tells whether the ridden vehicle waits at a stop (emits only on a change). */
  setRideStop(on: boolean): void {
    if (this.atStopValue === on) return;
    this.atStopValue = on;
    if (this.modeValue === "ride") this.emit();
  }

  /** Free follow camera: the ride mode seen from behind the vehicle (drag orbits round it); off returns to the cab. */
  setChase(on: boolean): void {
    if (on && this.modeValue !== "ride") this.setMode("ride");
    if (this.modeValue !== "ride" || this.chaseValue === on) return;
    this.chaseValue = on;
    this.chaseK = 1;
    this.rideLookYaw = 0;
    this.rideLookPitch = 0;
    this.emit();
  }

  /** "See my vehicle": the explore camera flies to the vehicle (the view-space `target`, `size` in view metres) and looks down at it. */
  flyTo(target: { x: number; y: number; z: number }, size: number, clearAbove = 0): void {
    if (this.modeValue !== "explore") this.setMode("explore");
    this.autoOrbit = false;
    this.presetValue = null;
    let distance = Math.max(NAV_DISTANCE_MIN_M * 2, size * FLY_BACK);
    let pitch = FLY_PITCH_DEG * DEG;
    // Inside a walled plan the camera behind the vehicle would sit in a wall: climb above its top (steeper, then farther).
    const need = clearAbove * FLY_CLEAR_MARGIN;
    if (distance * Math.sin(pitch) < need) {
      pitch = FLY_CLEAR_PITCH_DEG * DEG;
      distance = Math.max(distance, need / Math.sin(pitch));
    }
    this.moveTo(clampPose({ target, yaw: this.poseValue.yaw, pitch, distance }, this.targetRadiusValue));
    this.emit();
  }

  /** True while the ride mode is seen from behind the vehicle. */
  get chasing(): boolean {
    return this.modeValue === "ride" && this.chaseValue;
  }

  /** True when a vehicle can be boarded now. */
  get canRide(): boolean {
    return this.rideSeatOf() !== null;
  }

  /** Camera of the ride mode: changes every frame (null when not riding). */
  consumeRideCamera(): ReturnType<typeof walkCamera> | null {
    return this.modeValue === "ride" ? this.rideCam : null;
  }

  private stepRide(d: NavigationDelta, dtSec: number): void {
    const seat = this.rideSeatOf();
    if (!seat) {
      this.setMode("cinematic");
      return;
    }
    const dt = Math.min(Math.max(dtSec, 0), NAV_MAX_STEP_SEC);
    // Look around: drag, arrows and Q / E turn the head; the heading of the vehicle carries it.
    this.rideLookYaw -= d.orbitX * WALK_LOOK_RAD_PER_PX + d.keys.turn * (this.calmTurns ? 0.7 : 1.4) * dt;
    this.rideLookPitch = Math.max(
      -WALK_PITCH_LIMIT_RAD,
      Math.min(
        WALK_PITCH_LIMIT_RAD,
        this.rideLookPitch - d.orbitY * WALK_LOOK_RAD_PER_PX + (d.keys.tilt ?? 0) * WALK_KEY_LOOK_RAD_PER_SEC * dt,
      ),
    );
    // A train that reverses at the end of its line swaps cab: the seat slides across and the view turns round.
    if (this.rideRaw && this.rideRaw.hx * seat.hx + this.rideRaw.hz * seat.hz < -0.5 && this.rideEye) {
      this.rideSlide = { from: { ...this.rideEye }, t: 0 };
    }
    this.rideRaw = { hx: seat.hx, hz: seat.hz };
    let eye = { x: seat.x, y: seat.y, z: seat.z };
    if (this.rideSlide) {
      this.rideSlide.t += dt / RIDE_SLIDE_SEC;
      const f = Math.min(1, this.rideSlide.t);
      const e = f * f * (3 - 2 * f);
      const from = this.rideSlide.from;
      eye = { x: from.x + (seat.x - from.x) * e, y: from.y + (seat.y - from.y) * e, z: from.z + (seat.z - from.z) * e };
      if (f >= 1) this.rideSlide = null;
    }
    // Low-pass the height: a slope or a bump of the road never shakes the view.
    if (this.rideY === null || Math.abs(eye.y - this.rideY) > RIDE_EYE_SNAP_M || this.reducedMotion) this.rideY = eye.y;
    else this.rideY += (eye.y - this.rideY) * (1 - Math.exp(-RIDE_EYE_RATE * dt));
    eye = { x: eye.x, y: this.rideY, z: eye.z };
    this.rideEye = eye;
    const target = Math.atan2(-seat.hx, -seat.hz);
    if (this.rideHeading === null) this.rideHeading = target;
    else {
      const diff = Math.atan2(Math.sin(target - this.rideHeading), Math.cos(target - this.rideHeading));
      this.rideHeading += diff * (this.reducedMotion ? 1 : 1 - Math.exp(-(this.calmTurns ? RIDE_CALM_TURN_RATE : RIDE_TURN_RATE) * dt));
    }
    const yaw = this.rideHeading + this.rideLookYaw;
    const cosP = Math.cos(this.rideLookPitch);
    if (this.chaseValue) {
      // Third person: behind and above the vehicle, looking at it; the drag orbits round it.
      const size = seat.size ?? 1;
      const back = size * CHASE_BACK;
      // Never below the vehicle: a drag down tilts the view toward the horizon but keeps the camera above the roof
      // (it used to swing under the train and the viaduct).
      const lift = Math.max(0, Math.sin(this.rideLookPitch)) * back;
      const cam = {
        x: eye.x + Math.sin(yaw) * back,
        y: eye.y + size * CHASE_UP + lift,
        z: eye.z + Math.cos(yaw) * back,
      };
      // Pulled in at once when a building stands between, released slowly once the way is free.
      const free = Math.max(CHASE_MIN_SHARE, this.rideClearOf(eye, cam));
      if (free < this.chaseK || this.reducedMotion) this.chaseK = free;
      else this.chaseK += (free - this.chaseK) * (1 - Math.exp(-CHASE_RELEASE_RATE * dt));
      const k = this.chaseK;
      this.rideCam = { eye: { x: eye.x + (cam.x - eye.x) * k, y: eye.y + (cam.y - eye.y) * k, z: eye.z + (cam.z - eye.z) * k }, at: { ...eye } };
      return;
    }
    this.rideCam = {
      eye,
      at: {
        x: eye.x - Math.sin(yaw) * cosP,
        y: eye.y + Math.sin(this.rideLookPitch),
        z: eye.z - Math.cos(yaw) * cosP,
      },
    };
  }

  private immersive = false;
  private aspect = DESKTOP_REFERENCE_ASPECT;

  /**
   * Viewport aspect ratio (I2 requirement 4). When the camera is on the cinematic / overview pose it is re-fitted at
   * once (a resize is not animated); any other pose is left alone.
   */
  setAspect(aspect: number): void {
    if (!Number.isFinite(aspect) || aspect <= 0 || aspect === this.aspect)
      return;
    const onOverview = this.goal === this.poseValue && this.isCinematicGoal();
    this.aspect = aspect;
    if (!onOverview) return;
    this.poseValue = this.capped(cinematicPose(aspect));
    this.goal = this.poseValue;
  }

  setMode(mode: CameraMode): void {
    if (mode === this.modeValue) return;
    if (mode === "ride") {
      if (!this.rideSeatOf()) return; // nothing to board in this world
      if (this.modeValue === "walk" && this.walkPoseValue) this.lastWalkPose = this.walkPoseValue;
      this.modeValue = "ride";
      this.chaseValue = false;
      this.boardRide();
      this.emit();
      return;
    }
    if (this.modeValue === "ride") {
      this.rideCam = null;
      this.chaseValue = false;
    }
    if (this.modeValue === "walk") {
      const walkPose = this.walkPoseValue;
      if (walkPose) this.lastWalkPose = walkPose;
      if (mode === "explore" && walkPose) {
        this.modeValue = mode;
        this.input.clear();
        this.presetValue = null;
        // Superman takeoff: fly straight up from the ground above the current walk position into the sky to look down.
        const targetView = worldToView(
          { x: walkPose.x, y: 0, z: walkPose.z },
          "immersive",
        );
        const targetY = DIORAMA_POSITION.y + 0.06;
        const startPose: OrbitPose = {
          target: { x: targetView.x, y: targetY, z: targetView.z },
          yaw: walkPose.yaw,
          pitch: minPitchAt(NAV_DISTANCE_MIN_M),
          distance: NAV_DISTANCE_MIN_M,
        };
        const goalPose: OrbitPose = {
          target: { x: targetView.x, y: targetY, z: targetView.z },
          yaw: walkPose.yaw,
          pitch: 52 * DEG,
          distance: cinematicDistance(this.aspect) * 1.15,
        };
        this.poseValue = this.capped(clampPose(startPose, this.targetRadiusValue));
        this.moveTo(clampPose(goalPose, this.targetRadiusValue));
        this.autoOrbit = true;
        this.emit();
        return;
      }
    }
    this.modeValue = mode;
    this.input.clear();
    if (mode === "walk") {
      this.presetValue = null;
      this.walkPoseValue =
        this.lastWalkPose ??
        (this.walkBounds ? startPose(this.walkBounds) : null);
      this.landingElapsed = LANDING_SEC;
      this.walkDirty = true;
    } else if (mode === "cinematic") {
      this.presetValue = null;
      this.moveTo(cinematicPose(this.aspect));
    } else {
      // Explore starts from where the camera is (requirement 1.2), eased: from the cinematic framing it rises to the
      // global view, so the whole scene is in the frame.
      const onOverview =
        this.goal === VIEW_PRESETS.overview || this.isCinematicGoal();
      this.presetValue = onOverview ? "overview" : null;
      if (onOverview) this.moveTo(overviewPose(this.aspect));
      this.autoOrbit = true;
    }
    this.emit();
  }

  /** Moves to a preset; switches to the explore mode if needed (requirement 4.2). */
  setPreset(id: ViewPresetId): void {
    if (this.modeValue !== "explore") {
      this.modeValue = "explore";
      this.input.clear();
    }
    this.presetValue = id;
    this.autoOrbit = false; // a preset is a chosen view: it stays put
    this.moveTo(
      id === "overview" ? overviewPose(this.aspect) : VIEW_PRESETS[id],
    );
    this.emit();
  }

  /** Back to the overview pose (requirement 4.3), in the current mode; in the walk mode, back to the start. */
  reset(): void {
    if (this.modeValue === "ride") {
      this.rideLookYaw = 0;
      this.rideLookPitch = 0;
    } else if (this.modeValue === "walk") {
      this.walkPoseValue = this.walkBounds ? startPose(this.walkBounds) : null;
      this.walkDirty = true;
    } else if (this.modeValue === "explore") this.setPreset("overview");
    else this.moveTo(cinematicPose(this.aspect));
  }

  subscribe(listener: (state: NavigationState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * One frame: applies the input (explore mode), eases toward the goal and returns the pose to show, or null while an
   * immersive session runs (the headset owns the camera, requirement 5.1).
   */
  step(
    dtSec: number,
    immersive: boolean,
    viewportPx: number,
    fovDeg: number,
  ): OrbitPose | null {
    this.immersive = immersive;
    if (immersive) {
      this.input.clear();
      return null;
    }
    const d = this.input.drain(this.delta);
    if (this.modeValue === "ride") {
      if (d.zoom > 1 || d.keys.zoom < 0) this.setMode("explore"); // zooming out gets off
      else this.stepRide(d, dtSec);
      return this.modeValue === "ride" ? null : this.poseValue;
    }
    if (this.modeValue === "walk") {
      const bounds = this.walkBounds;
      let w = this.walkPoseValue;
      if (this.landingElapsed < LANDING_SEC) {
        this.landingElapsed += Math.max(0, dtSec);
        this.walkDirty = true;
      } else if (d.zoom > 1 || d.keys.zoom < 0) {
        // Zooming out from the ground: the walker takes off back to the explore view.
        this.setMode("explore");
        return this.poseValue;
      } else if (bounds && w && d.moved) {
        if (d.orbitX !== 0 || d.orbitY !== 0) w = look(w, d.orbitX, d.orbitY);
        w = walk(w, d.keys, dtSec, bounds, this.obstaclesOf());
        this.walkPoseValue = w;
        this.walkDirty = true;
      }
      if (w && this.landingElapsed >= LANDING_SEC) {
        const target = this.groundOf(w.x, w.z);
        const next = this.lift + (target - this.lift) * Math.min(1, Math.max(0, dtSec) * 8);
        const settled = Math.abs(target - next) < 1e-3 ? target : next;
        if (settled !== this.lift) {
          this.lift = settled;
          this.walkDirty = true;
        }
      }
      return null; // the system reads `consumeWalkCamera()`
    }
    if (
      this.modeValue === "explore" &&
      this.walkBounds &&
      (d.zoom < 1 || d.keys.zoom > 0) &&
      this.poseValue.distance <= NAV_AUTO_WALK_DISTANCE_M
    ) {
      // Zooming in at the lowest distance: drop to the ground under the view target.
      const t = this.poseValue.target;
      const at = this.walkBounds.dome ? t : viewToWorld(t, "immersive");
      this.landAt(at.x, at.z);
      return null;
    }
    if (this.modeValue === "explore" && d.moved) {
      // Direct manipulation from the shown pose: no lag behind the pointer, and any running ease stops.
      let p = this.poseValue;
      if (d.orbitX !== 0 || d.orbitY !== 0)
        p = orbit(p, d.orbitX, d.orbitY, this.targetRadiusValue);
      if (d.panX !== 0 || d.panY !== 0)
        p = pan(p, d.panX, d.panY, viewportPx, fovDeg, this.targetRadiusValue);
      if (d.zoom !== 1) p = zoom(p, d.zoom, this.targetRadiusValue);
      p = fly(p, d.keys, dtSec, this.targetRadiusValue);
      p = this.capped(p);
      this.poseValue = p;
      this.goal = p;
      this.autoOrbit = false; // the viewer took the control: the camera stays where they put it
      if (this.presetValue !== null) {
        this.presetValue = null;
        this.emit();
      }
      return p;
    }
    if (this.modeValue === "explore" && this.autoOrbit && !this.reducedMotion) {
      const dyaw = NAV_AUTO_ORBIT_DEG_PER_SEC * DEG * Math.max(0, dtSec);
      const together = this.poseValue === this.goal;
      this.goal = { ...this.goal, yaw: this.goal.yaw + dyaw };
      this.poseValue = together ? this.goal : { ...this.poseValue, yaw: this.poseValue.yaw + dyaw };
    }
    if (this.poseValue !== this.goal) {
      this.easeElapsed += Math.max(0, dtSec);
      this.poseValue =
        this.reducedMotion || this.easeElapsed >= NAV_EASE_MAX_SEC
          ? this.goal
          : approachPose(this.poseValue, this.goal, dtSec, this.targetRadiusValue);
    }
    return this.poseValue;
  }

  private moveTo(target: OrbitPose): void {
    const goal = this.capped(target);
    this.goal = goal;
    this.easeElapsed = 0;
    if (this.reducedMotion) this.poseValue = goal;
  }

  private isCinematicGoal(): boolean {
    const c = cinematicPose(this.aspect);
    const g = this.goal;
    return (
      g.yaw === c.yaw &&
      g.pitch === c.pitch &&
      g.distance === c.distance &&
      g.target.x === c.target.x
    );
  }

  private emit(): void {
    // The state is read for each listener: one of them may change it (a nested emit), and the others must see the latest.
    for (const listener of [...this.listeners]) listener(this.state);
  }
}

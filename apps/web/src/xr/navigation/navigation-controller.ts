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
  WALK_MARGIN_M,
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

export type CameraMode = "cinematic" | "explore" | "walk";

export interface NavigationState {
  mode: CameraMode;
  /** Preset the camera is on (or moving to); null once the user moves the camera by hand. */
  preset: ViewPresetId | null;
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
    return { mode: this.modeValue, preset: this.presetValue };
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
    this.moveTo(
      id === "overview" ? overviewPose(this.aspect) : VIEW_PRESETS[id],
    );
    this.emit();
  }

  /** Back to the overview pose (requirement 4.3), in the current mode; in the walk mode, back to the start. */
  reset(): void {
    if (this.modeValue === "walk") {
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
      if (this.presetValue !== null) {
        this.presetValue = null;
        this.emit();
      }
      return p;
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
    const state = this.state;
    for (const listener of this.listeners) listener(state);
  }
}

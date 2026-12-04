import { describe, expect, it } from "vitest";
import { NAV_DISTANCE_MIN_M, NAV_EASE_MAX_SEC } from "../constants";
import { NavigationController } from "./navigation-controller";
import { VIEW_PRESETS, cinematicPose, overviewPose } from "./orbit-camera";

const VIEWPORT = 800;
const FOV = 20;

describe("NavigationController (08-navigation-mode)", () => {
  it("turns slowly round the world in explore until the viewer takes the control, and a preset stays put", () => {
    const c = new NavigationController();
    c.setMode("explore");
    for (let t = 0; t < 3; t += 0.1) c.step(0.1, false, VIEWPORT, FOV);
    const turning = c.pose.yaw;
    c.step(1, false, VIEWPORT, FOV);
    expect(c.pose.yaw).not.toBe(turning);
    c.input.pointerDown(1, 0, 0, 0, false);
    c.input.pointerMove(1, 40, 0);
    c.step(0.016, false, VIEWPORT, FOV);
    const held = c.pose.yaw;
    c.step(1, false, VIEWPORT, FOV);
    expect(c.pose.yaw).toBe(held);

    const p = new NavigationController();
    p.reducedMotion = true;
    p.setPreset("top");
    p.step(1, false, VIEWPORT, FOV);
    expect(p.pose).toEqual(VIEW_PRESETS.top);
  });

  it("starts cinematic on the cinematic pose and ignores input", () => {
    const c = new NavigationController();
    c.input.wheel(0.5);
    const pose = c.step(0.016, false, VIEWPORT, FOV);
    expect(pose).toEqual(cinematicPose());
    expect(c.acceptsInput).toBe(false);
  });

  it("enters the explore mode without a jump and clears the preset when the user drags", () => {
    const c = new NavigationController();
    c.setMode("explore");
    expect(c.pose).toEqual(cinematicPose());
    expect(c.state).toEqual({ mode: "explore", preset: "overview" });
    c.step(0.016, false, VIEWPORT, FOV);
    expect(c.acceptsInput).toBe(true);
    c.input.pointerDown(1, 0, 0, 0, false);
    c.input.pointerMove(1, 40, 10);
    const moved = c.step(0.016, false, VIEWPORT, FOV)!;
    expect(moved.yaw).not.toBe(cinematicPose().yaw);
    expect(c.state.preset).toBeNull();
  });

  it("eases to a preset, snaps after the time cap and snaps at once with reduced motion", () => {
    const c = new NavigationController();
    c.setPreset("top");
    expect(c.state.mode).toBe("explore");
    const first = c.step(0.016, false, VIEWPORT, FOV)!;
    expect(first).not.toEqual(VIEW_PRESETS.top);
    for (let t = 0; t < NAV_EASE_MAX_SEC + 0.2; t += 0.1)
      c.step(0.1, false, VIEWPORT, FOV);
    expect(c.pose).toEqual(VIEW_PRESETS.top);

    const r = new NavigationController();
    r.reducedMotion = true;
    r.setPreset("staff");
    expect(r.pose).toEqual(VIEW_PRESETS.staff);
  });

  it("returns to the cinematic pose when leaving explore, and reset goes to overview", () => {
    const c = new NavigationController();
    c.reducedMotion = true;
    c.setPreset("city");
    c.reset();
    expect(c.pose).toEqual(VIEW_PRESETS.overview);
    c.setMode("cinematic");
    expect(c.pose).toEqual(cinematicPose());
    expect(c.state).toEqual({ mode: "cinematic", preset: null });
  });

  it("writes no pose and drops input during an immersive session, then resumes the explore pose", () => {
    const c = new NavigationController();
    c.setMode("explore");
    c.input.pointerDown(1, 0, 0, 0, false);
    c.input.pointerMove(1, 50, 0);
    const before = c.step(0.016, false, VIEWPORT, FOV)!;
    c.input.pointerMove(1, 90, 0);
    expect(c.step(0.016, true, VIEWPORT, FOV)).toBeNull();
    expect(c.acceptsInput).toBe(false);
    expect(c.step(0.016, false, VIEWPORT, FOV)).toBe(before);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const c = new NavigationController();
    const seen: string[] = [];
    const off = c.subscribe((s) => seen.push(s.mode));
    c.setMode("explore");
    off();
    c.setMode("cinematic");
    expect(seen).toEqual(["cinematic", "explore"]);
  });

  it("re-fits the cinematic pose when the aspect changes, and leaves an explored pose alone", () => {
    const c = new NavigationController();
    c.setAspect(9 / 16);
    expect(c.pose).toEqual(cinematicPose(9 / 16));
    c.setAspect(16 / 9);
    expect(c.pose).toEqual(cinematicPose());
    c.setMode("explore");
    c.input.pointerDown(1, 100, 100, 0, false);
    c.input.pointerMove(1, 140, 100);
    c.input.pointerUp(1);
    c.step(0.016, false, VIEWPORT, FOV);
    const moved = c.pose;
    c.setAspect(1);
    expect(c.pose).toBe(moved);
    c.reset();
    c.step(NAV_EASE_MAX_SEC + 1, false, VIEWPORT, FOV);
    expect(c.pose).toEqual(overviewPose(1));
  });

  it("allows target movement up to targetRadius when enlarged", () => {
    const c = new NavigationController();
    c.setMode("explore");
    c.targetRadius = 2.5;
    expect(c.targetRadius).toBe(2.5);
    // Move along X with KeyD
    c.input.key("KeyD", true);
    for (let i = 0; i < 50; i += 1) {
      c.step(0.05, false, VIEWPORT, FOV);
    }
    c.input.key("KeyD", false);
    expect(Math.abs(c.pose.target.x)).toBeGreaterThan(0.9);
    expect(Math.abs(c.pose.target.x)).toBeLessThanOrEqual(2.5);
  });
});

describe("walk mode (I7)", () => {
  const bounds = { cx: 0, cz: -30, half: 40 };

  it("starts at the plate edge, walks with the keys and returns to the start on reset", () => {
    const nav = new NavigationController();
    nav.configureWalk(bounds, () => []);
    nav.setMode("walk");
    expect(nav.state.mode).toBe("walk");
    expect(nav.consumeWalkCamera()).not.toBeNull();
    expect(nav.consumeWalkCamera()).toBeNull(); // nothing moved since
    const start = nav.walkPose!;
    nav.input.key("KeyW", true);
    nav.step(0.1, false, 800, 20);
    expect(nav.walkPose!.z).toBeLessThan(start.z);
    nav.reset();
    expect(nav.walkPose).toEqual(start);
  });

  it("takes no input in a VR session and gives the camera back to the orbit modes", () => {
    const nav = new NavigationController();
    nav.configureWalk(bounds, () => []);
    nav.setMode("walk");
    expect(nav.step(0.1, true, 800, 20)).toBeNull();
    nav.setMode("cinematic");
    expect(nav.consumeWalkCamera()).toBeNull();
    expect(nav.step(0.1, false, 800, 20)).not.toBeNull();
  });
});

describe("Superman landing", () => {
  it("walks only after landing on the spot, outside structures", () => {
    const c = new NavigationController();
    c.configureWalk({ cx: 0, cz: 0, half: 100 }, () => [
      { x: 10, z: 10, r: 5 },
    ]);
    c.landAt(30, -20);
    expect(c.mode).toBe("walk");
    expect(c.isLanding).toBe(true);
    expect(c.walkPose).toMatchObject({ x: 30, z: -20 });
    const first = c.consumeWalkCamera()!;
    expect(first.eye.y).toBeGreaterThan(30); // starts high in the sky
    c.step(5, false, 800, 60);
    expect(c.isLanding).toBe(false);
    const last = c.consumeWalkCamera()!;
    expect(last.eye.y).toBeCloseTo(0.75, 1);
    c.landAt(10, 10);
    const p = c.walkPose!;
    expect(Math.hypot(p.x - 10, p.z - 10)).toBeGreaterThanOrEqual(5.4 - 1e-6);
  });

  it("resolves legal landing positions outside obstacles and within bounds", () => {
    const c = new NavigationController();
    c.configureWalk({ cx: 0, cz: 0, half: 50 }, () => [
      { x: 10, z: 10, r: 5 },
    ]);
    const free = c.resolveLanding(25, -20);
    expect(free).toEqual({ x: 25, z: -20 });

    const pushed = c.resolveLanding(10, 10);
    expect(Math.hypot(pushed.x - 10, pushed.z - 10)).toBeGreaterThanOrEqual(5.4 - 1e-6);

    const clamped = c.resolveLanding(200, 200);
    expect(clamped.x).toBeLessThanOrEqual(50 + 60);
    expect(clamped.z).toBeLessThanOrEqual(50 + 60);
  });

  it("takes off like Superman into the sky over the walk position when switching to explore", () => {
    const c = new NavigationController();
    c.configureWalk({ cx: 0, cz: -35, half: 100 }, () => []);
    c.setMode("walk");
    c.landAt(15, -25);
    c.step(5, false, 800, 60); // finish landing

    // Switch to explore mode
    c.setMode("explore");
    expect(c.mode).toBe("explore");

    // Starts near ground level at the walker's position
    const startPose = c.step(0, false, 800, 60)!;
    expect(startPose.distance).toBeCloseTo(NAV_DISTANCE_MIN_M, 2);

    // Eases up into the sky like Superman
    c.step(2, false, 800, 60);
    const skyPose = c.step(0, false, 800, 60)!;
    expect(skyPose.distance).toBeGreaterThan(1.5);
    expect(skyPose.pitch).toBeGreaterThan(0.5); // looking down from the sky
  });
});

describe("walk memory", () => {
  it("resumes where the walker was left", () => {
    const c = new NavigationController();
    c.configureWalk({ cx: 0, cz: 0, half: 100 }, () => []);
    c.setMode("walk");
    c.landAt(20, -15);
    c.setMode("cinematic");
    expect(c.walkMapBase()?.pose).toMatchObject({ x: 20, z: -15 });
    c.setMode("walk");
    expect(c.walkPose).toMatchObject({ x: 20, z: -15 });
    c.reset();
    expect(c.walkPose).toMatchObject({ x: 0, z: 30 });
  });

  it("updates walk bounds dynamically and scales limits", () => {
    const c = new NavigationController();
    c.configureWalk({ cx: 0, cz: 0, half: 70, dome: true }, () => []);
    expect(c.walkMapBase()?.limit).toBeCloseTo(70 * 0.85);
    c.updateWalkBounds({ half: 280 });
    expect(c.walkMapBase()?.limit).toBeCloseTo(280 * 0.85);

    // Resolves landing inside new expanded bounds beyond the old 70m boundary
    const landed = c.resolveLanding(0, -150);
    expect(landed.z).toBeCloseTo(-150);
  });
});

describe("NavigationController ride mode (V01)", () => {
  const seat = { x: 10, y: 2, z: 5, hx: 1, hz: 0 };

  it("cannot board without a vehicle, and rides the seat with the view along the heading", () => {
    const c = new NavigationController();
    c.setMode("ride");
    expect(c.mode).toBe("cinematic");
    c.configureRide(() => seat);
    c.setMode("ride");
    expect(c.mode).toBe("ride");
    expect(c.acceptsInput).toBe(true);
    expect(c.step(0.016, false, VIEWPORT, FOV)).toBeNull(); // the system reads the ride camera
    const cam = c.consumeRideCamera()!;
    expect(cam.eye).toEqual({ x: 10, y: 2, z: 5 });
    expect(cam.at.x).toBeGreaterThan(cam.eye.x); // heading +x
    expect(cam.at.z).toBeCloseTo(cam.eye.z, 6);
  });

  it("offers 'get off here' only in the ride mode while the host reports a stop, and emits once per change (R9)", () => {
    const c = new NavigationController();
    const seen: Array<boolean | undefined> = [];
    c.subscribe((state) => seen.push(state.atStop));
    c.configureRide(() => seat);
    c.setRideStop(true);
    expect(c.state.atStop).toBeUndefined(); // not riding yet
    c.setMode("ride");
    expect(c.state.atStop).toBe(true);
    const before = seen.length;
    c.setRideStop(true);
    expect(seen.length).toBe(before);
    c.setRideStop(false);
    expect(c.state.atStop).toBeUndefined();
  });

  it("looks around with the drag, relative to the vehicle", () => {
    const c = new NavigationController();
    c.configureRide(() => seat);
    c.setMode("ride");
    c.step(0.016, false, VIEWPORT, FOV);
    c.input.pointerDown(1, 0, 0, 0, false);
    c.input.pointerMove(1, 300, 0);
    c.step(0.016, false, VIEWPORT, FOV);
    const cam = c.consumeRideCamera()!;
    expect(Math.abs(cam.at.z - cam.eye.z)).toBeGreaterThan(0.5); // turned toward the side
  });

  it("slides across and turns round when the train reverses; leaves by zooming out", () => {
    const c = new NavigationController();
    let current = seat;
    c.configureRide(() => current);
    c.setMode("ride");
    c.step(0.016, false, VIEWPORT, FOV);
    current = { x: 4, y: 2, z: 5, hx: -1, hz: 0 };
    c.step(0.1, false, VIEWPORT, FOV);
    const early = c.consumeRideCamera()!;
    expect(early.eye.x).toBeGreaterThan(4); // still on its way across
    for (let i = 0; i < 20; i += 1) c.step(0.1, false, VIEWPORT, FOV);
    const late = c.consumeRideCamera()!;
    expect(late.eye.x).toBeCloseTo(4, 3);
    expect(late.at.x).toBeLessThan(late.eye.x); // now faces -x
    c.input.wheel(2);
    c.step(0.016, false, VIEWPORT, FOV);
    expect(c.mode).toBe("explore");
    expect(c.consumeRideCamera()).toBeNull();
  });

  it("smooths the eye height (a bump never shakes the view), takes a seek at once, and calm turns follow a bend more slowly", () => {
    let current = { ...seat };
    const run = (calm: boolean): { y: number; heading: number } => {
      const c = new NavigationController();
      c.calmTurns = calm;
      c.configureRide(() => current);
      current = { ...seat };
      c.setMode("ride");
      c.step(0.016, false, VIEWPORT, FOV);
      current = { ...seat, y: seat.y + 0.5, hx: 0, hz: 1 };
      c.step(0.1, false, VIEWPORT, FOV);
      const cam = c.consumeRideCamera()!;
      return { y: cam.eye.y, heading: Math.abs(cam.at.z - cam.eye.z) };
    };
    const normal = run(false);
    expect(normal.y).toBeGreaterThan(seat.y);
    expect(normal.y).toBeLessThan(seat.y + 0.5); // still on its way up
    expect(run(true).heading).toBeLessThan(normal.heading); // turned less in the same time
    const c = new NavigationController();
    current = { ...seat };
    c.configureRide(() => current);
    c.setMode("ride");
    c.step(0.016, false, VIEWPORT, FOV);
    current = { ...seat, y: seat.y + 50 };
    c.step(0.016, false, VIEWPORT, FOV);
    expect(c.consumeRideCamera()!.eye.y).toBe(seat.y + 50);
  });

  it("follows from behind the vehicle (chase), looking at it, and a seek back to explore ends the chase", () => {
    const c = new NavigationController();
    c.configureRide(() => ({ ...seat, size: 2 }));
    c.setChase(true);
    expect(c.mode).toBe("ride");
    expect(c.chasing).toBe(true);
    expect(c.state.chase).toBe(true);
    c.step(0.016, false, VIEWPORT, FOV);
    const cam = c.consumeRideCamera()!;
    expect(cam.eye.x).toBeLessThan(seat.x); // behind (heading +x)
    expect(cam.eye.y).toBeGreaterThan(seat.y); // above
    expect(cam.at).toEqual({ x: seat.x, y: seat.y, z: seat.z }); // looks at the vehicle
    c.input.pointerDown(1, 0, 0, 0, false);
    c.input.pointerMove(1, 0, 600); // drag far down
    c.step(0.016, false, VIEWPORT, FOV);
    expect(c.consumeRideCamera()!.eye.y).toBeGreaterThan(seat.y); // still above the vehicle
    c.setChase(false);
    expect(c.chasing).toBe(false);
    c.setChase(true);
    c.setMode("explore");
    expect(c.chasing).toBe(false);
  });

  it("flies the explore camera to a vehicle", () => {
    const c = new NavigationController();
    c.reducedMotion = true;
    c.flyTo({ x: 0.1, y: 0.95, z: -1.25 }, 0.05);
    expect(c.mode).toBe("explore");
    expect(c.pose.target.x).toBeCloseTo(0.1, 2);
    expect(c.pose.target.z).toBeCloseTo(-1.25, 2);
  });

  it("flies above the walls of a walled plan, not inside them", () => {
    const c = new NavigationController();
    c.reducedMotion = true;
    c.flyTo({ x: 0.1, y: 0.95, z: -1.25 }, 0.05, 1.2);
    const { distance, pitch } = c.pose;
    expect(c.pose.target.y + distance * Math.sin(pitch)).toBeGreaterThanOrEqual(0.95 + 1.2);
  });
});

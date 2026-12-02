/**
 * The WebGL stage of a miniature: one canvas, one world, a camera that turns and zooms (`OrbitState`). It never edits:
 * there is no picking and no tool. The world is drawn with plain vertex-coloured materials (no reveal, no shader).
 */
import { AmbientLight, Color, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { disposeMiniature, type MiniatureWorld } from './miniature-scene';
import { limitsFor, OrbitState } from './orbit-state';

const WATER = '#2f86b8';
const TURN_SPEED = 0.25; // rad/s while nobody touches it
const KEY_STEP = 0.12;

export interface MiniatureOptions {
  /** Reduced motion: no turning by itself. */
  readonly still?: boolean;
}

export class MiniatureStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(38, 1, 0.1, 1000);
  private readonly group = new Group();
  private readonly materials: MeshBasicMaterial[] = [];
  private orbit: OrbitState | null = null;
  private world: MiniatureWorld | null = null;
  private frame = 0;
  private last = 0;
  private touched = false;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private readonly observer: ResizeObserver | null;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: MiniatureOptions = {}) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio));
    this.scene.add(new AmbientLight(0xffffff, 1.1), this.group);
    const sun = new DirectionalLight(0xffffff, 0.9);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('keydown', this.onKey);
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.resize());
    this.observer?.observe(canvas);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Show a world (the previous one is freed). */
  setWorld(world: MiniatureWorld | null): void {
    this.clear();
    this.world = world;
    if (!world) return;
    this.scene.background = new Color(world.background);
    const solid = (): MeshBasicMaterial => {
      const m = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
      this.materials.push(m);
      return m;
    };
    const water = new MeshBasicMaterial({ color: WATER, side: DoubleSide });
    this.materials.push(water);
    const parts: Array<[MiniatureWorld['ground'] | null, MeshBasicMaterial]> = [[world.mountains, solid()], [world.ground, solid()], [world.water, water], [world.houses, solid()]];
    for (const [geometry, material] of parts) {
      if (!geometry) continue;
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.orbit = new OrbitState(limitsFor(world.radius), world.radius * 2.4);
    this.camera.far = world.radius * 40;
    this.camera.updateProjectionMatrix();
    this.touched = false;
  }

  /** Current camera state, for tests and the labels. */
  get state(): OrbitState | null {
    return this.orbit;
  }

  private clear(): void {
    for (const m of this.materials) m.dispose();
    this.materials.length = 0;
    this.group.clear();
    if (this.world) disposeMiniature(this.world);
    this.world = null;
  }

  private resize(): void {
    const w = this.canvas.clientWidth || 300;
    const h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    if (this.orbit && !this.touched && !this.options.still) this.orbit.turn(TURN_SPEED * dt);
    if (this.orbit) {
      const [x, y, z] = this.orbit.position();
      this.camera.position.set(x, y, z);
      this.camera.lookAt(0, 0, 0);
      this.renderer.render(this.scene, this.camera);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly onDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.touched = true;
    if (this.pointers.size === 2) this.pinch = this.spread();
  };

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    if (!p || !this.orbit) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pointers.size === 1) this.orbit.rotate(dx, dy, this.canvas.clientHeight);
    else if (this.pointers.size === 2) {
      const s = this.spread();
      if (this.pinch > 0 && s > 0) this.orbit.zoom(this.pinch / s);
      this.pinch = s;
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.pinch = 0;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.orbit) return;
    e.preventDefault(); // zoom the miniature, not the page
    this.touched = true;
    this.orbit.zoom(Math.exp(e.deltaY * 0.0012));
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.orbit) return;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => this.orbit?.turn(-KEY_STEP),
      ArrowRight: () => this.orbit?.turn(KEY_STEP),
      ArrowUp: () => this.orbit?.turn(0, -KEY_STEP),
      ArrowDown: () => this.orbit?.turn(0, KEY_STEP),
      '+': () => this.orbit?.zoom(0.85),
      '=': () => this.orbit?.zoom(0.85),
      '-': () => this.orbit?.zoom(1 / 0.85),
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    this.touched = true;
    act();
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('keydown', this.onKey);
    this.clear();
    this.renderer.dispose();
  }
}

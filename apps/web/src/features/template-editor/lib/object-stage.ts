import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Camera,
  Color,
  DirectionalLight,
  EdgesGeometry,
  GridHelper,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
  LinearSRGBColorSpace,
  Material,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { BufferGeometry as RefGeometry } from 'three';
import { buildNodePieces, type PartPalette } from '@/xr/shapes/node-builder';
import { applyGizmoDelta, worldPoseOf, type GizmoPose } from './gizmo-math';
import { effectiveRoots, subtreeIds, type PartNode } from './node-model';
import type { GizmoDelta } from './model-edit';
import { triangleTouchesRect, type Rect } from './rect-hit';
import { pickVertexOnRay, selectionCentre } from './vertex-edit';

/**
 * The 3D stage of the object workspace (spec 12, phase 6): a Blender-like viewport on the part tree. Framework free (no
 * React): the component mounts it on a canvas and drives it through the setters. It only draws and reports; every edit
 * goes back to the caller as a new node list, so undo, validation and budgets stay in the editor's own model.
 */

export type StageTool = 'select' | 'translate' | 'rotate' | 'scale';
export type StageShading = 'solid' | 'wire' | 'xray';
export type StageView = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'free';
export type StageSpace = 'local' | 'world';

export interface StageCallbacks {
  /** A click picked a part (`null`: the click hit nothing). `additive`: shift or ctrl held (toggle in the selection). */
  onPick(id: string | null, additive: boolean): void;
  /** A rectangle selected these parts (the parts whose centre is inside it). */
  onBox(ids: string[], additive: boolean): void;
  /** The rectangle being dragged, in canvas pixels (`null` when it ends), for the overlay. */
  onMarquee(rect: { x: number; y: number; w: number; h: number } | null): void;
  /** A gizmo drag ended: the node list with the new transform of the selection. */
  onTransform(nodes: PartNode[], ids: string[]): void;
  /** The scene changed: triangle count and the size of the object in metres. */
  onStats(stats: StageStats): void;
  /** A gizmo drag ended on authored-model parts (`setModelParts`): the delta to add to their overrides. */
  onModelTransform?(ids: string[], delta: GizmoDelta): void;
  /** Vertex tool: a click picked this vertex of the mesh node (`null`: the click hit none). */
  onVertexPick?(index: number | null, additive: boolean): void;
  /** Vertex tool: a gizmo drag ended; the object-space move to give the selected vertices. */
  onVertexMove?(delta: [number, number, number]): void;
}

/** The mesh node being edited vertex by vertex: its vertices in object space (three numbers each) and the selected ones. */
export interface VertexEdit {
  readonly id: string;
  readonly points: Float64Array;
  readonly selected: readonly number[];
}

export interface StageStats {
  readonly triangles: number;
  readonly size: readonly [number, number, number];
}

export interface StageSettings {
  tool: StageTool;
  shading: StageShading;
  space: StageSpace;
  /** Edge lines on top of the faces. */
  edges: boolean;
  grid: boolean;
  /** Orthographic camera (front, side and top views are exact). */
  ortho: boolean;
  /** Draw only the selected part and its children. */
  isolate: boolean;
  /** Snap steps: metres, degrees, scale factor; 0 = free. */
  snap: { move: number; rotate: number; scale: number };
}

export const DEFAULT_SETTINGS: StageSettings = {
  tool: 'translate',
  shading: 'solid',
  space: 'local',
  edges: true,
  grid: true,
  ortho: false,
  isolate: false,
  snap: { move: 0.05, rotate: 15, scale: 0.1 },
};

const VIEW_DIRECTIONS: Readonly<Record<Exclude<StageView, 'free'>, readonly [number, number, number]>> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  top: [0, 1, 0.0001],
  bottom: [0, -1, 0.0001],
};
const DEG = Math.PI / 180;
const CLICK_PIXELS = 4;

/** Everything of a part that has to be released: geometry, material and the edges child. */
interface PartMesh {
  readonly mesh: Mesh;
  readonly edges: LineSegments;
}

export class ObjectStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly perspective = new PerspectiveCamera(40, 1, 0.01, 100);
  private readonly orthographic = new OrthographicCamera(-1, 1, 1, -1, -50, 50);
  private camera: PerspectiveCamera | OrthographicCamera = this.perspective;
  private readonly orbit: OrbitControls;
  private readonly gizmo: TransformControls;
  private readonly pivot = new Object3D();
  private readonly group = new Group();
  private readonly parts = new Map<string, PartMesh>();
  /** Read-only authored model shown when the recipe has no editable parts. */
  private reference: Mesh | null = null;
  /** Handles of the anchors of an authored model (`setAnchors`): visible markers, never picked. */
  private readonly anchorHandles = new Group();
  /** True while the parts drawn are the meshes of an authored model (ids are GLB mesh names, `nodes` is empty). */
  private modelMode = false;
  /** Vertex tool state (`setVertexEdit`) and the points drawn for it. */
  private vertexEdit: VertexEdit | null = null;
  private vertexPoints: Points | null = null;
  private readonly grid = new GridHelper(4, 80, 0x888888, 0x444444);
  private readonly axes = new Group();
  private readonly raycaster = new Raycaster();
  private readonly resizeObserver: ResizeObserver;
  private nodes: readonly PartNode[] = [];
  private palette: PartPalette | undefined;
  private colors = { base: '#cccccc', accent: '#ffaa33' };
  private selection: string[] = [];
  private settings: StageSettings = { ...DEFAULT_SETTINGS, snap: { ...DEFAULT_SETTINGS.snap } };
  private startMatrix = new Matrix4();
  private startPose: GizmoPose = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
  private marquee: { x: number; y: number; additive: boolean } | null = null;
  private frameHandle = 0;
  private dirty = true;
  private disposed = false;
  private down: { x: number; y: number } | null = null;
  private fitted = false;
  private pickTarget: WebGLRenderTarget | null = null;
  private readonly idMaterials = new Map<string, MeshBasicMaterial>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: StageCallbacks,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio));
    this.perspective.position.set(1.6, 1.2, 1.8);
    this.orthographic.position.copy(this.perspective.position);
    this.scene.add(this.perspective, this.orthographic); // the lights hang on the cameras so the object is always lit from the view
    for (const camera of [this.perspective, this.orthographic]) {
      const key = new DirectionalLight(0xffffff, 2.2);
      key.position.set(1, 2, 1.5);
      camera.add(key);
    }
    this.scene.add(new HemisphereLight(0xffffff, 0x445566, 1.1), new AmbientLight(0xffffff, 0.35));
    this.scene.add(this.grid, this.group, this.pivot);
    this.buildAxes();
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.12;
    this.orbit.screenSpacePanning = true;
    this.orbit.addEventListener('change', this.invalidate);
    this.gizmo = new TransformControls(this.camera, canvas);
    this.gizmo.size = 0.8;
    this.scene.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('change', this.onGizmoChange);
    this.gizmo.addEventListener('dragging-changed', this.onDragging);
    canvas.addEventListener('pointerdown', this.onPointerDown, true); // before the orbit controls, to be able to turn them off
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvas);
    this.resize();
    this.applySettings();
    this.loop();
  }

  // ---------------------------------------------------------------------------------------------- inputs

  /** The part tree to draw. Keeps the camera, the selection and the settings; rebuilds the meshes. */
  setNodes(nodes: readonly PartNode[], palette?: PartPalette, colors?: { base: string; accent: string }): void {
    this.modelMode = false;
    this.nodes = nodes;
    this.palette = palette;
    if (colors) this.colors = colors;
    this.rebuild();
    if (!this.fitted && this.parts.size > 0) {
      this.frame(null);
      this.fitted = true;
    }
  }

  /**
   * The parts of an authored model, one pickable mesh each (ids are the GLB mesh names). Hidden parts are simply not
   * passed. Edits come back through `onModelTransform`, never as nodes.
   */
  setModelParts(items: readonly { name: string; geometry: BufferGeometry }[], colors?: { base: string; accent: string }): void {
    this.modelMode = true;
    this.nodes = [];
    if (colors) this.colors = colors;
    this.clearParts();
    let triangles = 0;
    const box = new Box3();
    for (const item of items) {
      this.addPiece(item.name, item.geometry);
      triangles += item.geometry.getAttribute('position').count / 3;
      item.geometry.computeBoundingBox();
      if (item.geometry.boundingBox) box.union(item.geometry.boundingBox);
    }
    const size = box.isEmpty() ? new Vector3() : box.getSize(new Vector3());
    this.callbacks.onStats({ triangles, size: [size.x, size.y, size.z] });
    this.selection = this.selection.filter((id) => this.parts.has(id));
    this.refreshLook();
    this.refreshVisibility();
    this.attachGizmo();
    if (!this.fitted && this.parts.size > 0) {
      this.frame(null);
      this.fitted = true;
    }
    this.invalidate();
  }

  /** Handles for the named anchors of an authored model, in the model's frame; `[]` removes them. */
  setAnchors(anchors: readonly { name: string; position: readonly [number, number, number] }[]): void {
    for (const child of [...this.anchorHandles.children]) {
      (child as Mesh).geometry.dispose();
      ((child as Mesh).material as MeshBasicMaterial).dispose();
      this.anchorHandles.remove(child);
    }
    if (!this.anchorHandles.parent) this.scene.add(this.anchorHandles);
    for (const a of anchors) {
      const handle = new Mesh(new OctahedronGeometry(0.04), new MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, opacity: 0.95 }));
      handle.name = `anchor:${a.name}`;
      handle.position.set(a.position[0], a.position[1], a.position[2]);
      handle.renderOrder = 10;
      handle.raycast = () => undefined;
      this.anchorHandles.add(handle);
    }
    this.invalidate();
  }

  /** Shows an authored model (GLB) as a non-pickable reference, or removes it with `null`. */
  setReference(geometry: RefGeometry | null): void {
    if (this.reference) {
      this.scene.remove(this.reference);
      (this.reference.material as MeshStandardMaterial).dispose();
      this.reference = null;
    }
    if (geometry) {
      const hasColor = geometry.hasAttribute('color');
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ color: hasColor ? 0xffffff : new Color(this.colors.base), vertexColors: hasColor, roughness: 0.75, flatShading: true }));
      mesh.raycast = () => undefined;
      this.reference = mesh;
      this.scene.add(mesh);
      if (this.parts.size === 0) {
        this.fitted = false;
        this.frame(null);
      }
    }
    this.invalidate();
  }

  /** The selected parts; the last one is the primary (the gizmo sits on it). */
  setSelection(ids: readonly string[]): void {
    this.selection = ids.filter((id) => (this.modelMode ? this.parts.has(id) : this.nodes.some((n) => n.id === id)));
    this.refreshLook();
    this.attachGizmo();
    if (this.settings.isolate) this.refreshVisibility();
    this.invalidate();
  }

  /** Turns the vertex tool on for a mesh node (its vertices are drawn as points and picked), or off with `null`. */
  setVertexEdit(edit: VertexEdit | null): void {
    this.vertexEdit = edit;
    if (this.vertexPoints) {
      this.scene.remove(this.vertexPoints);
      this.vertexPoints.geometry.dispose();
      (this.vertexPoints.material as PointsMaterial).dispose();
      this.vertexPoints = null;
    }
    if (edit && edit.points.length > 0) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(Float32Array.from(edit.points), 3));
      const colors = new Float32Array(edit.points.length);
      const chosen = new Set(edit.selected);
      for (let i = 0; i * 3 < colors.length; i += 1) colors.set(chosen.has(i) ? [1, 0.82, 0.25] : [0.55, 0.85, 1], i * 3);
      g.setAttribute('color', new Float32BufferAttribute(colors, 3));
      const material = new PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, depthTest: false, transparent: true });
      this.vertexPoints = new Points(g, material);
      this.vertexPoints.renderOrder = 11;
      this.vertexPoints.raycast = () => undefined;
      this.scene.add(this.vertexPoints);
    }
    this.attachGizmo();
    this.invalidate();
  }

  private get primary(): string | null {
    return this.selection[this.selection.length - 1] ?? null;
  }

  update(settings: Partial<StageSettings>): void {
    const before = this.settings;
    this.settings = { ...before, ...settings, snap: { ...before.snap, ...(settings.snap ?? {}) } };
    this.applySettings();
    if (before.ortho !== this.settings.ortho) this.swapCamera();
    this.refreshLook();
    this.refreshVisibility();
    this.attachGizmo();
    this.invalidate();
  }

  /** Looks at the object from one of the axes (orthographic cameras keep the current ortho setting). */
  setView(view: StageView): void {
    if (view === 'free') return;
    const target = this.orbit.target.clone();
    const distance = Math.max(0.5, this.camera.position.distanceTo(target));
    const d = new Vector3(...VIEW_DIRECTIONS[view]).normalize().multiplyScalar(distance);
    this.camera.position.copy(target).add(d);
    this.camera.up.set(0, 1, 0);
    this.orbit.update();
    this.invalidate();
  }

  /** Centres the orbit on a part (or on the whole object) and backs the camera off to fit it. */
  frame(selection: readonly string[] | null): void {
    const box = new Box3();
    const ids = selection === null || selection.length === 0 ? null : new Set(selection.flatMap((id) => [...subtreeIds(this.nodes, id)]));
    for (const [partId, { mesh }] of this.parts) {
      if (ids && !ids.has(partId)) continue;
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) box.union(mesh.geometry.boundingBox);
    }
    if (box.isEmpty() && this.reference && !ids) {
      this.reference.geometry.computeBoundingBox();
      if (this.reference.geometry.boundingBox) box.copy(this.reference.geometry.boundingBox);
    }
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new Sphere());
    const radius = Math.max(0.15, sphere.radius);
    const dir = this.camera.position.clone().sub(this.orbit.target).normalize();
    if (dir.lengthSq() === 0) dir.set(0.6, 0.45, 0.7).normalize();
    this.orbit.target.copy(sphere.center);
    const distance = radius / Math.sin((this.perspective.fov * DEG) / 2) * 1.15;
    this.camera.position.copy(sphere.center).addScaledVector(dir, distance);
    this.orthographic.zoom = 1 / (radius * 1.25);
    this.orthographic.updateProjectionMatrix();
    this.orbit.update();
    this.invalidate();
  }

  /** PNG of the current view (used to check the stage in tests and for a future thumbnail). */
  snapshot(): string {
    this.renderNow();
    return this.canvas.toDataURL('image/png');
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown, true);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.gizmo.removeEventListener('change', this.onGizmoChange);
    this.gizmo.removeEventListener('dragging-changed', this.onDragging);
    this.gizmo.dispose();
    this.setAnchors([]);
    this.setVertexEdit(null);
    this.orbit.removeEventListener('change', this.invalidate);
    this.orbit.dispose();
    this.clearParts();
    this.pickTarget?.dispose();
    for (const m of this.idMaterials.values()) m.dispose();
    this.grid.geometry.dispose();
    (this.grid.material as { dispose(): void }).dispose();
    this.axes.traverse((o) => {
      const line = o as Line;
      line.geometry?.dispose();
      (line.material as { dispose?(): void } | undefined)?.dispose?.();
    });
    // No forceContextLoss(): React re-mounts the effect on the same <canvas> (Strict Mode, hot reload), and a lost
    // context makes the next getContext() return null ("Cannot read properties of null (reading 'precision')").
    this.renderer.dispose();
  }

  // ---------------------------------------------------------------------------------------------- scene

  private buildAxes(): void {
    const axis = (to: [number, number, number], color: number): Line => {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute([0, 0.0005, 0, ...to], 3));
      return new Line(g, new LineBasicMaterial({ color }));
    };
    this.axes.add(axis([2, 0.0005, 0], 0xe24b4b), axis([0, 0.0005, 2], 0x4b7be2), axis([0, 1, 0], 0x4bd06b));
    this.scene.add(this.axes);
  }

  private clearParts(): void {
    for (const { mesh, edges } of this.parts.values()) {
      mesh.geometry.dispose();
      (mesh.material as MeshStandardMaterial).dispose();
      edges.geometry.dispose();
      (edges.material as LineBasicMaterial).dispose();
      this.group.remove(mesh);
    }
    this.parts.clear();
  }

  private addPiece(id: string, g: BufferGeometry): void {
    const hasColor = g.hasAttribute('color');
    const mesh = new Mesh(g, new MeshStandardMaterial({ color: hasColor ? 0xffffff : new Color(this.colors.base), vertexColors: hasColor, roughness: 0.75, metalness: 0.02, flatShading: true }));
    mesh.userData.id = id;
    const edges = new LineSegments(new EdgesGeometry(g, 28), new LineBasicMaterial({ color: 0x111418, transparent: true, opacity: 0.55 }));
    edges.raycast = () => undefined; // clicks pick the faces, not the outline
    mesh.add(edges);
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    this.parts.set(id, { mesh, edges });
  }

  private rebuild(): void {
    this.clearParts();
    const pieces = buildNodePieces(this.nodes, this.palette);
    let triangles = 0;
    const box = new Box3();
    for (const piece of pieces) {
      const g = piece.geometry;
      this.addPiece(piece.id, g);
      triangles += g.getAttribute('position').count / 3;
      g.computeBoundingBox();
      if (g.boundingBox) box.union(g.boundingBox);
    }
    const size = box.isEmpty() ? new Vector3() : box.getSize(new Vector3());
    this.callbacks.onStats({ triangles, size: [size.x, size.y, size.z] });
    this.refreshLook();
    this.refreshVisibility();
    this.attachGizmo();
    this.invalidate();
  }

  private refreshLook(): void {
    const { shading, edges } = this.settings;
    const subtree = new Set(this.selection.flatMap((id) => [...subtreeIds(this.nodes, id)]));
    for (const [id, part] of this.parts) {
      const m = part.mesh.material as MeshStandardMaterial;
      const picked = this.selection.includes(id);
      m.wireframe = shading === 'wire';
      m.transparent = shading === 'xray';
      m.opacity = shading === 'xray' ? 0.38 : 1;
      m.depthWrite = shading !== 'xray';
      m.emissive.set(picked ? this.colors.accent : '#000000');
      m.emissiveIntensity = picked ? 0.35 : 0;
      m.needsUpdate = true;
      part.edges.visible = edges && shading !== 'wire';
      const line = part.edges.material as LineBasicMaterial;
      line.color.set(picked ? this.colors.accent : subtree.has(id) ? '#ffffff' : '#111418');
      line.opacity = picked ? 1 : 0.55;
    }
  }

  private refreshVisibility(): void {
    const only = this.settings.isolate && this.selection.length > 0 ? new Set(this.selection.flatMap((id) => [...subtreeIds(this.nodes, id)])) : null;
    for (const [id, { mesh }] of this.parts) mesh.visible = only === null || only.has(id);
  }

  private applySettings(): void {
    const { tool, space, snap, grid } = this.settings;
    this.grid.visible = grid;
    this.axes.visible = grid;
    if (tool !== 'select') this.gizmo.setMode(tool);
    this.gizmo.setSpace(space);
    this.gizmo.setTranslationSnap(snap.move > 0 ? snap.move : null);
    this.gizmo.setRotationSnap(snap.rotate > 0 ? snap.rotate * DEG : null);
    this.gizmo.setScaleSnap(snap.scale > 0 ? snap.scale : null);
  }

  private swapCamera(): void {
    const next = this.settings.ortho ? this.orthographic : this.perspective;
    next.position.copy(this.camera.position);
    next.quaternion.copy(this.camera.quaternion);
    this.camera = next;
    this.orbit.object = next;
    this.gizmo.camera = next as Camera;
    this.resize();
    this.orbit.update();
  }

  /** The gizmo sits on the selected part, at its object-space pose. Nothing in `select` mode. */
  private attachGizmo(): void {
    if (this.vertexEdit) {
      const centre = selectionCentre(this.vertexEdit.points, this.vertexEdit.selected);
      if (!centre || this.settings.tool !== 'translate') {
        this.gizmo.detach();
        return;
      }
      this.pivot.position.set(centre.x, centre.y, centre.z);
      this.pivot.quaternion.set(0, 0, 0, 1);
      this.pivot.scale.set(1, 1, 1);
      this.pivot.updateMatrixWorld(true);
      this.startMatrix.copy(this.pivot.matrixWorld);
      this.startPose = { position: [centre.x, centre.y, centre.z], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
      if (this.gizmo.object !== this.pivot) this.gizmo.attach(this.pivot);
      return;
    }
    const pose = this.primary ? (this.modelMode ? this.modelPose(this.primary) : worldPoseOf(this.nodes, this.primary)) : null;
    if (!pose || this.settings.tool === 'select') {
      this.gizmo.detach();
      return;
    }
    this.pivot.position.set(...pose.position);
    this.pivot.quaternion.set(...pose.quaternion);
    this.pivot.scale.set(1, 1, 1);
    this.pivot.updateMatrixWorld(true);
    this.startMatrix.copy(this.pivot.matrixWorld);
    this.startPose = { position: pose.position, quaternion: pose.quaternion, scale: [1, 1, 1] };
    if (this.gizmo.object !== this.pivot) this.gizmo.attach(this.pivot);
  }

  /** A model part's gizmo sits on the centre of its bounding box, axes aligned with the model. */
  private modelPose(id: string): { position: [number, number, number]; quaternion: [number, number, number, number] } | null {
    const part = this.parts.get(id);
    if (!part) return null;
    part.mesh.geometry.computeBoundingBox();
    const c = part.mesh.geometry.boundingBox!.getCenter(new Vector3());
    return { position: [c.x, c.y, c.z], quaternion: [0, 0, 0, 1] };
  }

  // ---------------------------------------------------------------------------------------------- gizmo and picking

  /** While dragging, the selected parts and their children follow the pivot (a preview; the edit lands on release). */
  private readonly onGizmoChange = (): void => {
    if (this.gizmo.dragging && !this.vertexEdit && this.selection.length > 0) {
      this.pivot.updateMatrixWorld(true);
      const delta = this.pivot.matrixWorld.clone().multiply(this.startMatrix.clone().invert());
      if (this.modelMode) for (const id of this.selection) this.parts.get(id)?.mesh.matrix.copy(delta);
      else for (const root of effectiveRoots(this.nodes, this.selection)) for (const id of subtreeIds(this.nodes, root)) this.parts.get(id)?.mesh.matrix.copy(delta);
    }
    this.invalidate();
  };

  private readonly onDragging = (event: { value?: unknown }): void => {
    this.orbit.enabled = !event.value;
    if (!event.value && this.vertexEdit) {
      const p = this.pivot.position;
      const [x, y, z] = this.startPose.position;
      this.callbacks.onVertexMove?.([p.x - x, p.y - y, p.z - z]);
      return;
    }
    if (event.value || this.selection.length === 0) return;
    const mode = this.settings.tool;
    if (mode === 'select') return;
    const now: GizmoPose = {
      position: [this.pivot.position.x, this.pivot.position.y, this.pivot.position.z],
      quaternion: [this.pivot.quaternion.x, this.pivot.quaternion.y, this.pivot.quaternion.z, this.pivot.quaternion.w],
      scale: [this.pivot.scale.x, this.pivot.scale.y, this.pivot.scale.z],
    };
    if (this.modelMode) {
      for (const { mesh } of this.parts.values()) mesh.matrix.identity();
      const start = new Quaternion(...this.startPose.quaternion);
      const turn = new Quaternion(...now.quaternion).multiply(start.invert());
      this.callbacks.onModelTransform?.([...this.selection], {
        mode,
        translation: [now.position[0] - this.startPose.position[0], now.position[1] - this.startPose.position[1], now.position[2] - this.startPose.position[2]],
        quaternion: [turn.x, turn.y, turn.z, turn.w],
        scale: now.scale,
      });
      return;
    }
    const next = applyGizmoDelta(this.nodes, this.selection, mode, this.startPose, now);
    for (const { mesh } of this.parts.values()) mesh.matrix.identity();
    this.callbacks.onTransform(next, [...this.selection]);
  };

  /** Rectangle selection: shift + drag anywhere, or a plain drag with the select tool (Alt + drag orbits then). */
  private readonly onPointerDown = (e: PointerEvent): void => {
    this.down = { x: e.clientX, y: e.clientY };
    this.marquee = null;
    if (e.button !== 0 || this.gizmo.axis !== null) return;
    const box = !this.vertexEdit && (e.shiftKey || (this.settings.tool === 'select' && !e.altKey));
    if (box) {
      this.orbit.enabled = false;
      this.marquee = { x: e.clientX, y: e.clientY, additive: e.shiftKey || e.ctrlKey };
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.marquee) return;
    const r = this.marqueeRect(e);
    this.callbacks.onMarquee(Math.hypot(r.w, r.h) > CLICK_PIXELS ? r : null);
  };

  private marqueeRect(e: PointerEvent): { x: number; y: number; w: number; h: number } {
    const rect = this.canvas.getBoundingClientRect();
    const m = this.marquee!;
    return { x: Math.min(m.x, e.clientX) - rect.left, y: Math.min(m.y, e.clientY) - rect.top, w: Math.abs(e.clientX - m.x), h: Math.abs(e.clientY - m.y) };
  }

  /**
   * Parts inside a canvas-pixel rectangle. In solid view only what is seen counts: the scene is drawn once with a flat
   * colour per part into an off-screen buffer and the rectangle is read back. In wire and x-ray views every part with a
   * face touching the rectangle counts, hidden or not.
   */
  idsInRect(r: Rect): string[] {
    return this.settings.shading === 'solid' ? this.visibleIdsInRect(r) : this.touchingIdsInRect(r);
  }

  /** Colour (r, g, b bytes) of the part number `n` (1-based) in the id buffer. */
  private idColor(n: number): [number, number, number] {
    return [n & 255, (n >> 8) & 255, (n >> 16) & 255];
  }

  private visibleIdsInRect(r: Rect): string[] {
    const ratio = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (!this.pickTarget || this.pickTarget.width !== w || this.pickTarget.height !== h) {
      this.pickTarget?.dispose();
      this.pickTarget = new WebGLRenderTarget(w, h, { colorSpace: LinearSRGBColorSpace });
    }
    const x = Math.max(0, Math.floor(r.x * ratio));
    const y = Math.max(0, Math.floor(r.y * ratio));
    const rw = Math.min(w - x, Math.max(1, Math.ceil(r.w * ratio)));
    const rh = Math.min(h - y, Math.max(1, Math.ceil(r.h * ratio)));
    if (rw <= 0 || rh <= 0) return [];
    const order = [...this.parts.keys()];
    const saved = new Map<Mesh, Material | Material[]>();
    order.forEach((id, i) => {
      const part = this.parts.get(id)!;
      let material = this.idMaterials.get(id);
      const [cr, cg, cb] = this.idColor(i + 1);
      if (!material) {
        material = new MeshBasicMaterial({ toneMapped: false });
        this.idMaterials.set(id, material);
      }
      material.color.setRGB(cr / 255, cg / 255, cb / 255, LinearSRGBColorSpace);
      saved.set(part.mesh, part.mesh.material);
      part.mesh.material = material;
      part.edges.visible = false;
    });
    const hidden = [this.grid, this.axes, this.gizmo.getHelper()].map((o) => [o, o.visible] as const);
    for (const [o] of hidden) o.visible = false;
    const clear = this.renderer.getClearColor(new Color());
    const clearAlpha = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    const pixels = new Uint8Array(rw * rh * 4);
    // Render targets are read from the bottom row up.
    this.renderer.readRenderTargetPixels(this.pickTarget, x, h - y - rh, rw, rh, pixels);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(clear, clearAlpha);
    for (const [o, v] of hidden) o.visible = v;
    for (const [mesh, material] of saved) mesh.material = material;
    this.refreshLook();
    this.invalidate();
    const found = new Set<number>();
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 0) continue; // nothing drawn here
      found.add(pixels[i]! | (pixels[i + 1]! << 8) | (pixels[i + 2]! << 16));
    }
    return order.filter((_, i) => found.has(i + 1));
  }

  /** Parts with at least one face touching the rectangle (faces behind the camera are ignored). */
  private touchingIdsInRect(r: Rect): string[] {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.camera.updateMatrixWorld(true);
    const view = this.camera.matrixWorldInverse;
    const ids: string[] = [];
    const v = new Vector3();
    const px = (i: number, pos: ArrayLike<number>): [number, number] | null => {
      v.set(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!).applyMatrix4(view);
      if (v.z >= -0.01) return null; // behind the camera
      v.applyMatrix4(this.camera.projectionMatrix);
      return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
    };
    for (const [id, { mesh }] of this.parts) {
      if (!mesh.visible) continue;
      const pos = mesh.geometry.getAttribute('position').array;
      for (let t = 0; t < pos.length / 9; t += 1) {
        const a = px(t * 3, pos);
        const b = px(t * 3 + 1, pos);
        const c = px(t * 3 + 2, pos);
        if (a && b && c && triangleTouchesRect(a, b, c, r)) {
          ids.push(id);
          break;
        }
      }
    }
    return ids;
  }

  private readonly onPointerUp = (e: PointerEvent): void => {
    const down = this.down;
    const marquee = this.marquee;
    this.down = null;
    this.marquee = null;
    if (marquee) {
      this.orbit.enabled = !this.gizmo.dragging;
      this.callbacks.onMarquee(null);
    }
    if (!down || e.button !== 0 || this.gizmo.dragging || this.gizmo.axis !== null) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_PIXELS;
    if (marquee && moved) {
      const m = this.marquee ?? marquee;
      const rect = this.canvas.getBoundingClientRect();
      const r = { x: Math.min(m.x, e.clientX) - rect.left, y: Math.min(m.y, e.clientY) - rect.top, w: Math.abs(e.clientX - m.x), h: Math.abs(e.clientY - m.y) };
      this.callbacks.onBox(this.idsInRect(r), marquee.additive);
      return;
    }
    if (moved) return; // an orbit or a pan, not a click
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.vertexEdit) {
      const ray = this.raycaster.ray;
      const reach = 0.02 * this.camera.position.distanceTo(this.orbit.target);
      const index = pickVertexOnRay(this.vertexEdit.points, ray.origin, ray.direction, reach);
      this.callbacks.onVertexPick?.(index >= 0 ? index : null, e.shiftKey || e.ctrlKey);
      return;
    }
    const targets = [...this.parts.values()].filter((p) => p.mesh.visible).map((p) => p.mesh);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    this.callbacks.onPick((hit?.object.userData.id as string | undefined) ?? null, e.shiftKey || e.ctrlKey);
  };

  // ---------------------------------------------------------------------------------------------- loop

  private readonly invalidate = (): void => {
    this.dirty = true;
  };

  private readonly resize = (): void => {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.perspective.aspect = aspect;
    this.perspective.updateProjectionMatrix();
    this.orthographic.left = -aspect;
    this.orthographic.right = aspect;
    this.orthographic.top = 1;
    this.orthographic.bottom = -1;
    this.orthographic.updateProjectionMatrix();
    this.invalidate();
  };

  private renderNow(): void {
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }

  private readonly loop = (): void => {
    if (this.disposed) return;
    this.frameHandle = requestAnimationFrame(this.loop);
    if (this.orbit.update()) this.dirty = true;
    if (this.dirty) this.renderNow();
  };
}

/** Unit direction from the target toward the camera for a preset view. */
export function viewDirection(view: Exclude<StageView, 'free'>): Vector3 {
  return new Vector3(...VIEW_DIRECTIONS[view]).normalize();
}

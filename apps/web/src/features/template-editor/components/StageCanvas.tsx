'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n';
import { loadModelGeometry } from '@/xr/shapes/model-catalog';
import type { PartPalette } from '@/xr/shapes/node-builder';
import type { BakedPart } from '@/xr/shapes/model-bake';
import type { PartNode } from '../lib/node-model';
import { ObjectStage, type StageCallbacks, type StageSettings, type StageView, type VertexEdit } from '../lib/object-stage';

export type StageRequest = { n: number } & ({ type: 'view'; view: Exclude<StageView, 'free'> } | { type: 'frame'; ids: readonly string[] | null });

export interface StageCanvasProps extends StageCallbacks {
  nodes: readonly PartNode[];
  palette: PartPalette;
  base: string;
  accent: string;
  selection: readonly string[];
  settings: StageSettings;
  request: StageRequest | null;
  /** Kind whose authored model is shown when there are no editable parts. */
  modelKind?: string | null;
  /** Parts of an authored model being edited: drawn (and picked) instead of the nodes. */
  modelParts?: readonly BakedPart[] | null;
  /** Named anchors of the authored model, shown as handles (model frame). */
  modelAnchors?: readonly { name: string; position: readonly [number, number, number] }[];
  /** Vertex tool: the mesh node being edited, or null. */
  vertexEdit?: VertexEdit | null;
}

const NO_ANCHORS: NonNullable<StageCanvasProps['modelAnchors']> = [];

function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Mounts the WebGL stage on a canvas and keeps it in step with the editor state. WebGL is checked: a note replaces the canvas when it is missing. */
export function StageCanvas({ nodes, palette, base, accent, selection, settings, request, modelKind = null, modelParts = null, modelAnchors = NO_ANCHORS, vertexEdit = null, onPick, onBox, onTransform, onModelTransform, onVertexPick, onVertexMove, onStats }: StageCanvasProps) {
  const t = useT('editor');
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ObjectStage | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const callbacks = useRef<StageCallbacks>({ onPick, onBox, onMarquee: () => undefined, onTransform, onStats, onModelTransform, onVertexPick, onVertexMove });
  useEffect(() => {
    callbacks.current = { onPick, onBox, onMarquee: setMarquee, onTransform, onStats, onModelTransform, onVertexPick, onVertexMove };
  }, [onPick, onBox, onTransform, onStats, onModelTransform, onVertexPick, onVertexMove]);
  const [supported] = useState(webglAvailable);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (!supported) return;
    stage.current = new ObjectStage(el, {
      onPick: (id, add) => callbacks.current.onPick(id, add),
      onBox: (ids, add) => callbacks.current.onBox(ids, add),
      onMarquee: (r) => callbacks.current.onMarquee(r),
      onTransform: (next, ids) => callbacks.current.onTransform(next, ids),
      onStats: (s) => callbacks.current.onStats(s),
      onModelTransform: (ids, delta) => callbacks.current.onModelTransform?.(ids, delta),
      onVertexPick: (index, add) => callbacks.current.onVertexPick?.(index, add),
      onVertexMove: (delta) => callbacks.current.onVertexMove?.(delta),
    });
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, [supported]);

  useEffect(() => {
    if (modelParts) stage.current?.setModelParts(modelParts.map((p) => ({ name: p.name, geometry: p.geometry.clone() })), { base, accent });
    else stage.current?.setNodes(nodes, palette, { base, accent });
    stage.current?.setSelection(selection);
  }, [nodes, palette, base, accent, selection, modelParts]);
  useEffect(() => stage.current?.setAnchors(modelParts ? modelAnchors : []), [modelParts, modelAnchors]);
  useEffect(() => stage.current?.setSelection(selection), [selection]);
  useEffect(() => stage.current?.setVertexEdit(vertexEdit), [vertexEdit, nodes]);
  useEffect(() => stage.current?.update(settings), [settings]);
  useEffect(() => {
    if (!modelKind || nodes.length > 0 || modelParts || !supported) {
      stage.current?.setReference(null);
      return;
    }
    let live = true;
    void loadModelGeometry(modelKind).then((g) => {
      if (live && g) stage.current?.setReference(g.clone());
    });
    return () => {
      live = false;
      stage.current?.setReference(null);
    };
  }, [modelKind, nodes.length, modelParts, supported]);
  useEffect(() => {
    if (!request) return;
    if (request.type === 'view') stage.current?.setView(request.view);
    else stage.current?.frame(request.ids);
  }, [request]);

  if (!supported) {
    return (
      <p role="alert" className="flex h-full items-center justify-center p-6 text-center text-sm opacity-80">
        {t('workspace.noWebgl')}
      </p>
    );
  }
  return (
    <div className="relative h-full w-full">
      <canvas ref={canvas} role="img" aria-label={t('workspace.viewport')} className="block h-full w-full touch-none outline-none" tabIndex={0} />
      {marquee && <div aria-hidden className="pointer-events-none absolute border border-[var(--mw-accent)] bg-[var(--mw-accent)]/15" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
    </div>
  );
}

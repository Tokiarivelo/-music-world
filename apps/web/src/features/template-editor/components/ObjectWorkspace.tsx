'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n';
import { bakeParts, modelSide, type ModelBlock } from '@/xr/shapes/model-bake';
import { loadModelParts, type ModelParts } from '@/xr/shapes/model-parts';
import { BUTTON } from '../consts/ui.consts';
import { NUDGE_METRES, WORKSPACE_ID } from '../consts/workspace.consts';
import type { SectionProps } from '../interfaces/section.types';
import { useObjectHistory } from '../hooks/use-object-history';
import { useWorkspaceShortcuts } from '../hooks/use-workspace-shortcuts';
import { centerOnAxis, dropToFloor } from '../lib/gizmo-math';
import { applyDeltaTo, modelBlockOf, patchOverrides, overrideOf, updateModel, type GizmoDelta } from '../lib/model-edit';
import { templateObjects } from '../lib/inventory-model';
import {
  addNode, arrayNode, deleteNode, duplicateNode, effectiveRoots, MAX_NODES, mirrorNode, nudgeNode, radialArrayNode, resetNodeTransform, toggleHidden, updateNodes,
  type Axis, type NodePrimitive, type PartNode, type TransformPart,
} from '../lib/node-model';
import { DEFAULT_VERTEX_SETTINGS, moveNodeVertices, vertexWorldPoints, type VertexSettings } from '../lib/vertex-edit';
import { VertexPanel } from './VertexPanel';
import { meshBudget } from '../lib/budget-model';
import { copyBuiltinAsMesh, copyStockAsRecipe, isGeneratorKind, recipeOf, resetBuiltinKind } from '../lib/object-source';
import { kindRecipe } from '@/xr/shapes/builtin-shapes';
import { DEFAULT_SETTINGS, type StageSettings, type StageStats } from '../lib/object-stage';
import type { WorkspaceCommand } from '../lib/shortcuts';
import { BudgetMeter } from './BudgetMeter';
import { ModelInspector } from './ModelInspector';
import { ModelConventions } from './ModelConventions';
import { ModelSettings } from './ModelSettings';
import { bakedAnchors } from '@/xr/shapes/model-anchors';
import { ModelOutliner } from './ModelOutliner';
import { ObjectHistoryBar } from './ObjectHistoryBar';
import { PartInspector } from './PartInspector';
import { PartOutliner } from './PartOutliner';
import { ShortcutHelp } from './ShortcutHelp';
import { StageCanvas, type StageRequest } from './StageCanvas';
import { VariantsPanel } from './VariantsPanel';
import { ViewportOptions } from './ViewportOptions';
import { WorkspaceIcon } from './WorkspaceIcon';
import { WorkspaceStatusBar } from './WorkspaceStatusBar';
import { WorkspaceToolbar } from './WorkspaceToolbar';
import { Section } from './fields/Section';

export interface ObjectWorkspaceProps extends Pick<SectionProps, 'draft' | 'update'> {
  kind: string;
  onSelectKind(kind: string): void;
  onClose(): void;
}

const NO_NODES: readonly PartNode[] = [];
const NO_ANCHORS: readonly { name: string; position: readonly [number, number, number] }[] = [];
const NO_STATS: StageStats = { triangles: 0, size: [0, 0, 0] };

/**
 * The full-screen object editor (spec 12, phase 6): a 3D viewport with a gizmo, a tool shelf, the outliner and the
 * properties of the part, like a modelling tool. Every edit goes through the same pure node model and history as before.
 */
export function ObjectWorkspace({ draft, update, kind, onSelectKind, onClose }: ObjectWorkspaceProps) {
  const t = useT('editor');
  const object = useMemo(() => templateObjects(draft).find((o) => o.kind === kind) ?? null, [draft, kind]);
  const index = object?.recipeIndex ?? -1;
  const history = useObjectHistory(draft, index, update);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [settings, setSettings] = useState<StageSettings>(DEFAULT_SETTINGS);
  const [snapOn, setSnapOn] = useState(true);
  const [stats, setStats] = useState<StageStats>(NO_STATS);
  const [help, setHelp] = useState(false);
  const [bakeError, setBakeError] = useState<string | null>(null);
  const [vertexOn, setVertexOn] = useState(false);
  const [vertexSettings, setVertexSettings] = useState<VertexSettings>(DEFAULT_VERTEX_SETTINGS);
  const [vertexPicked, setVertexPicked] = useState<readonly number[]>([]);
  const [request, setRequest] = useState<StageRequest | null>(null);
  const recipe = index >= 0 ? draft.recipes[index] ?? null : null;
  const nodes = useMemo<readonly PartNode[]>(() => recipe?.nodes ?? NO_NODES, [recipe]);
  // An authored model (GLB) is edited part by part through `model.overrides`; its parts replace the node tree in the viewport.
  const block = useMemo(() => modelBlockOf(recipe, kind), [recipe, kind]);
  const [modelData, setModelData] = useState<{ file: string; parts: ModelParts | null } | null>(null);
  useEffect(() => {
    if (!block) return;
    let live = true;
    void loadModelParts(block.file).then((parts) => live && setModelData({ file: block.file, parts }));
    return () => {
      live = false;
    };
  }, [block?.file]); // eslint-disable-line react-hooks/exhaustive-deps -- only the file decides what to load
  const loaded = block && modelData?.file === block.file ? modelData.parts : null;
  const modelLoading = block !== null && modelData?.file !== block.file;
  const modelFailed = block !== null && !modelLoading && loaded === null;
  const modelNames = useMemo(() => loaded?.parts.map((p) => p.name) ?? [], [loaded]);
  const modelMaterials = useMemo<Record<string, string>>(() => Object.fromEntries(loaded?.parts.map((p) => [p.name, p.material]) ?? []), [loaded]);
  const modelSideOf = useMemo(() => (loaded ? modelSide(loaded) : 1), [loaded]);
  const baked = useMemo(() => (loaded && block ? bakeParts(loaded, block, draft.palette) : null), [loaded, block, draft.palette]);
  const anchors = useMemo(() => (loaded && block ? bakedAnchors(loaded, block) : NO_ANCHORS), [loaded, block]);
  const modelMode = baked !== null;
  /** Selected ids that still exist (node ids, or part names of the model); the last one is the primary (inspector, gizmo). */
  const selection = useMemo(() => picked.filter((id) => (modelMode ? modelNames.includes(id) : nodes.some((n) => n.id === id))), [picked, nodes, modelMode, modelNames]);
  const selected = modelMode ? null : nodes.find((n) => n.id === selection[selection.length - 1]) ?? null;
  const roots = useMemo(() => (modelMode ? [] : effectiveRoots(nodes, selection)), [nodes, selection, modelMode]);
  /** The vertex tool works on the selected mesh node only; it stops when another part is selected. */
  const vertexNode = !modelMode && vertexOn && selected?.primitive === 'mesh' ? selected : null;
  const vertexEdit = useMemo(
    () => (vertexNode ? { id: vertexNode.id, points: vertexWorldPoints(nodes, vertexNode.id), selected: vertexPicked } : null),
    [vertexNode, nodes, vertexPicked],
  );
  const vertexBudget = useMemo(() => (vertexNode && recipe ? meshBudget(recipe, vertexNode.id, draft.palette) : undefined), [vertexNode, recipe, draft.palette]);
  const pickVertex = useCallback(
    (at: number | null, additive: boolean) => setVertexPicked((cur) => (at === null ? (additive ? cur : []) : additive ? (cur.includes(at) ? cur.filter((v) => v !== at) : [...cur, at]) : [at])),
    [],
  );
  const changeModel = useCallback((next: ModelBlock) => history.edit((d) => updateModel(d, index, next)), [history, index]);
  const transformModel = useCallback((ids: string[], delta: GizmoDelta) => block && changeModel(applyDeltaTo(block, ids, delta, modelSideOf)), [block, changeModel, modelSideOf]);
  const pick = useCallback(
    (id: string | null, additive: boolean) =>
      setPicked((cur) => (id === null ? (additive ? cur : []) : additive ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id])),
    [],
  );
  const box = useCallback((ids: string[], additive: boolean) => setPicked((cur) => (additive ? [...cur.filter((x) => !ids.includes(x)), ...ids] : ids)), []);

  const change = useCallback((next: readonly PartNode[]) => history.edit((d) => updateNodes(d, index, () => [...next])), [history, index]);
  /** Applies an edit that may add one part and selects it. */
  const grow = useCallback(
    (next: PartNode[]) => {
      if (next.length === nodes.length && next.every((n, i) => n === nodes[i])) return;
      change(next);
      const added = next.filter((n) => !nodes.some((o) => o.id === n.id)).map((n) => n.id);
      if (added.length > 0) setPicked(added);
    },
    [change, nodes],
  );
  const patchSettings = useCallback((patch: Partial<StageSettings>) => setSettings((s) => ({ ...s, ...patch, snap: { ...s.snap, ...(patch.snap ?? {}) } })), []);
  const view = useCallback((v: Extract<StageRequest, { type: 'view' }>['view']) => setRequest((r) => ({ n: (r?.n ?? 0) + 1, type: 'view', view: v })), []);
  const frame = useCallback((ids: readonly string[] | null) => setRequest((r) => ({ n: (r?.n ?? 0) + 1, type: 'frame', ids })), []);
  /** The same edit on every selected root, one after the other. */
  const eachRoot = useCallback((edit: (list: readonly PartNode[], id: string) => PartNode[]) => change(roots.reduce<PartNode[]>((list, id) => edit(list, id), [...nodes])), [change, nodes, roots]);
  const stageSettings = useMemo<StageSettings>(
    () => (snapOn ? settings : { ...settings, snap: { move: 0, rotate: 0, scale: 0 } }),
    [settings, snapOn],
  );

  /** A new part under the selection (a root when the selection is too deep to take a child). */
  const add = useCallback(
    (primitive: NodePrimitive) => {
      const child = addNode(nodes, primitive, selected?.id ?? null);
      grow(child.length > nodes.length ? child : addNode(nodes, primitive, null));
    },
    [grow, nodes, selected],
  );

  const remove = useCallback(() => {
    if (roots.length === 0) return;
    eachRoot(deleteNode);
    setPicked([]);
  }, [eachRoot, roots]);

  const run = useCallback(
    (cmd: WorkspaceCommand) => {
      switch (cmd.type) {
        case 'tool': return patchSettings({ tool: cmd.tool });
        case 'view': return view(cmd.view);
        case 'delete': return remove();
        case 'duplicate': return roots.length > 0 ? grow(roots.reduce<PartNode[]>((list, id) => duplicateNode(list, id), [...nodes])) : undefined;
        case 'hide':
          if (modelMode && block) return selection.length > 0 ? changeModel(patchOverrides(block, selection, { hidden: !selection.every((id) => overrideOf(block, id).hidden) })) : undefined;
          return selection.length > 0 ? change(selection.reduce<PartNode[]>((list, id) => toggleHidden(list, id), [...nodes])) : undefined;
        case 'showAll':
          if (modelMode && block) return changeModel(patchOverrides(block, Object.keys(block.overrides), { hidden: false }));
          return change(nodes.map((n) => (n.hidden ? { ...n, hidden: false } : n)));
        case 'frame': return frame(selection);
        case 'isolate': return patchSettings({ isolate: !settings.isolate });
        case 'ortho': return patchSettings({ ortho: !settings.ortho });
        case 'snap': return setSnapOn((on) => !on);
        case 'space': return patchSettings({ space: settings.space === 'world' ? 'local' : 'world' });
        case 'undo': return history.undo();
        case 'redo': return history.redo();
        case 'deselect': return selection.length > 0 ? setPicked([]) : help ? setHelp(false) : onClose();
        case 'help': return setHelp((h) => !h);
        case 'nudge': return roots.length > 0 ? eachRoot((list, id) => nudgeNode(list, id, cmd.axis, cmd.dir * (snapOn && settings.snap.move > 0 ? settings.snap.move : NUDGE_METRES))) : undefined;
        case 'selectAll': return setPicked(modelMode ? modelNames : nodes.map((n) => n.id));
      }
    },
    [block, change, changeModel, eachRoot, frame, grow, help, history, modelMode, modelNames, nodes, onClose, patchSettings, remove, roots, selection, settings, snapOn, view],
  );
  useWorkspaceShortcuts(run);

  const header = (
    <header className="flex flex-wrap items-center gap-2 border-b border-white/15 bg-[var(--mw-bg)]/90 px-3 py-2">
      <button type="button" className={`${BUTTON} flex items-center gap-1`} onClick={onClose}>
        <WorkspaceIcon name="close" size={16} />
        {t('workspace.close')}
      </button>
      <h1 className="truncate text-base font-semibold">{t('workspace.title', { name: object?.name ?? kind })}</h1>
      {recipe && (
        <div className="ml-2">
          <ObjectHistoryBar recipe={recipe} opening={history.opening} canUndo={history.canUndo} canRedo={history.canRedo} onUndo={history.undo} onRedo={history.redo} onReset={history.reset} />
        </div>
      )}
      {object && kindRecipe(draft.recipes as never, kind) && (
        <button type="button" className={BUTTON} onClick={() => { update(() => resetBuiltinKind(draft, kind)); onSelectKind(kind); }}>
          {t('parts.resetGenerator')}
        </button>
      )}
      <button type="button" className={`${BUTTON} ml-auto`} aria-pressed={help} onClick={() => setHelp((h) => !h)}>
        {t('workspace.shortcuts')} <kbd className="ml-1 text-xs">?</kbd>
      </button>
    </header>
  );

  if (!object || !recipe) {
    const copyable = object !== null && recipeOf(draft, object) !== null;
    return (
      <div id={WORKSPACE_ID} role="dialog" aria-modal="true" aria-label={t('workspace.title', { name: object?.name ?? kind })} className="fixed inset-0 z-40 flex flex-col bg-[var(--mw-bg)] text-[var(--mw-fg,inherit)]">
        {header}
        <div className="flex flex-1 items-center justify-center p-6">
          <Section title={object?.name ?? kind}>
            <p className="max-w-md text-sm opacity-80">{t(copyable ? 'parts.stockNote' : 'parts.noShape')}</p>
            {copyable && object && (
              <button
                type="button"
                className={`${BUTTON} self-start`}
                onClick={() => {
                  const copy = copyStockAsRecipe(draft, object);
                  if (!copy) return;
                  update(() => copy.template);
                  onSelectKind(copy.kind);
                }}
              >
                {t('parts.customize')}
              </button>
            )}
            {object && isGeneratorKind(object) && (
              <>
                <button
                  type="button"
                  className={`${BUTTON} self-start`}
                  onClick={() => {
                    const baked = copyBuiltinAsMesh(draft, object);
                    if (!baked.ok) return setBakeError(baked.reason);
                    setBakeError(null);
                    update(() => baked.template);
                    onSelectKind(baked.kind);
                  }}
                >
                  {t('parts.toMesh')}
                </button>
                <p className="max-w-md text-xs opacity-70">{t('parts.toMeshNote')}</p>
                {bakeError && <p role="alert" className="text-xs text-[var(--mw-accent)]">{t('parts.toMeshFailed', { reason: bakeError })}</p>}
              </>
            )}
          </Section>
        </div>
      </div>
    );
  }

  return (
    <div id={WORKSPACE_ID} role="dialog" aria-modal="true" aria-label={t('workspace.title', { name: object.name })} className="fixed inset-0 z-40 flex flex-col bg-[var(--mw-bg)]">
      {header}
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.07),transparent_70%)]">
            <StageCanvas
              nodes={nodes}
              palette={draft.palette}
              base={draft.palette.primary}
              accent={draft.palette.accent}
              selection={selection}
              settings={vertexNode ? { ...stageSettings, tool: 'translate' } : stageSettings}
              request={request}
              modelKind={kind}
              modelParts={baked}
              modelAnchors={anchors}
              onModelTransform={transformModel}
              onPick={pick}
              onBox={box}
              onMarquee={() => undefined}
              vertexEdit={vertexEdit}
              onVertexPick={pickVertex}
              onVertexMove={(d) => vertexNode && vertexBudget?.allowed !== false && change(moveNodeVertices(nodes, vertexNode.id, vertexPicked, { x: d[0], y: d[1], z: d[2] }, vertexSettings))}
              onTransform={(next) => change(next)}
              onStats={setStats}
            />
          </div>
          <div className="pointer-events-none absolute inset-0 flex justify-between p-3">
            <div className="pointer-events-auto self-start">
              <WorkspaceToolbar
                tool={settings.tool}
                hasSelection={selection.length > 0}
                full={modelMode || nodes.length >= MAX_NODES}
                onTool={(tool) => patchSettings({ tool })}
                onAdd={add}
                onDuplicate={() => run({ type: 'duplicate' })}
                onDelete={remove}
                onMirror={(axis: Axis) => selected && grow(mirrorNode(nodes, selected.id, axis))}
                onArray={(axis, count, step) => selected && grow(arrayNode(nodes, selected.id, axis, count, step))}
                onRadial={(count) => selected && grow(radialArrayNode(nodes, selected.id, count))}
                onFloor={() => eachRoot(dropToFloor)}
                onCenter={() => eachRoot(centerOnAxis)}
                onReset={(p: TransformPart) => eachRoot((list, id) => resetNodeTransform(list, id, p))}
                onFrame={() => frame(selection)}
              />
            </div>
            <div className="pointer-events-auto self-start">
              <ViewportOptions settings={settings} snapOn={snapOn} onChange={patchSettings} onSnap={setSnapOn} onView={view} onFrame={() => frame(selection)} />
            </div>
          </div>
          {help && <ShortcutHelp onClose={() => setHelp(false)} />}
        </div>
        <aside aria-label={t('workspace.properties')} className="flex w-[min(22rem,45vw)] shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/15 bg-[var(--mw-bg)]/90 p-3">
          <Section title={t('workspace.outliner')}>
            {modelLoading && <p role="status" className="text-xs opacity-70">{t('model.loading')}</p>}
            {modelFailed && <p role="status" className="text-xs opacity-70">{t('model.failed')}</p>}
            {modelMode && block ? (
              <ModelOutliner names={modelNames} block={block} selection={selection} onSelect={pick} onChange={changeModel} />
            ) : (
              <PartOutliner nodes={nodes} selection={selection} onSelect={pick} onChange={change} />
            )}
          </Section>
          {!modelMode && selected?.primitive === 'mesh' && (
            <VertexPanel
              active={vertexNode !== null}
              settings={vertexSettings}
              selectedCount={vertexPicked.length}
              budget={vertexBudget}
              onToggle={() => { setVertexOn((on) => !on); setVertexPicked([]); }}
              onSettings={setVertexSettings}
              onClear={() => setVertexPicked([])}
            />
          )}
          <Section title={t('workspace.budget')}>
            <BudgetMeter draft={draft} recipe={recipe} />
          </Section>
          {modelMode && block ? <ModelSettings block={block} morphNames={loaded?.morphNames ?? []} anchorNames={anchors.map((a) => a.name)} onChange={changeModel} /> : null}
          {modelMode && block && loaded ? <ModelConventions block={block} parts={loaded} onChange={changeModel} /> : null}
          {modelMode && block ? <ModelInspector block={block} selection={selection} materials={modelMaterials} onChange={changeModel} /> : selected ? <PartInspector nodes={nodes} node={selected} onChange={change} /> : <p className="text-sm opacity-70">{t('workspace.noSelection')}</p>}
          <VariantsPanel draft={draft} update={history.edit} index={index} morphNames={modelMode ? loaded?.morphNames : undefined} />
        </aside>
      </div>
      <WorkspaceStatusBar stats={stats} parts={nodes.length} selectedName={selected?.name ?? null} selectedCount={selection.length} tool={settings.tool} snapOn={snapOn} />
    </div>
  );
}

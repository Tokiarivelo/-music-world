'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSession } from '@/features/auth';
import { useT } from '@/i18n';
import { Icon, panelId, tabId, Tabs, type TabOption } from '@/components/ui';
import { GLASS_PILL, SURFACE_PANEL } from '@/lib/glass';
import { readStashedTemplate, UNSAVED_KEY } from '@/lib/template-stash';
import type { Template } from '@/templates/generated';
import { useEditorSource } from '../hooks/use-editor-source';
import { useSaveTemplate } from '../hooks/use-save-template';
import { useTemplateDraft } from '../hooks/use-template-draft';
import { createDraftStore, type DraftStore } from '../store/template-draft.store';
import { EditorActions } from './EditorActions';
import { EditorForm, type EditorGroup } from './EditorForm';
import { StudioThemeHint } from './StudioThemeHint';
import { InventoryPanel } from './InventoryPanel';
import { ObjectCatalog } from './ObjectCatalog';
import { ObjectWorkspace } from './ObjectWorkspace';
import { WorldPreview } from './WorldPreview';

const PANEL_ID = 'editor-panel';
const PAGES_ID = 'editor-pages';
type Page = Exclude<EditorGroup, 'all'>;
/** Inside the shell: the top bar (3.5 rem) is above, and on phones the tab bar (3.5 rem) below. */
const EDITOR_HEIGHT = 'h-[calc(100dvh-7rem)] md:h-[calc(100dvh-3.5rem)]';
const GLASS_BUTTON = `${GLASS_PILL} px-3 py-1 text-sm hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-accent)]`;

function createStore(source: Template): DraftStore {
  const store = createDraftStore(source);
  const unsaved = readStashedTemplate(UNSAVED_KEY); // the document kept across the sign-in round trip
  if (unsaved) store.update(() => unsaved);
  return store;
}

function Editor({ source, projectId }: { source: Template; projectId: string | null }) {
  const t = useT('editor');
  const [store] = useState(() => createStore(source));
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [page, setPage] = useState<Page>('world');
  const state = useTemplateDraft(store);
  const session = useSession();
  const saver = useSaveTemplate(store);
  const pages: TabOption<Page>[] = [
    { value: 'world', label: t('pages.world'), icon: <Icon name="world" size={18} /> },
    { value: 'objects', label: t('pages.objects'), icon: <Icon name="layers" size={18} /> },
    { value: 'music', label: t('pages.music'), icon: <Icon name="analysis" size={18} /> },
  ];
  return (
    <div className={`relative overflow-hidden ${EDITOR_HEIGHT}`}>
      <section className="absolute inset-0 [contain:layout_paint]" aria-label={t('previewLabel')}>
        {selected === null && <WorldPreview state={state} projectId={projectId} />}
        {state.errors.length > 0 && (
          <p className="absolute right-3 top-3 z-10 rounded bg-[var(--mw-bg)]/80 px-3 py-1 text-xs">{t('previewNote')}</p>
        )}
      </section>
      {!open && (
        <button type="button" className={`${GLASS_BUTTON} absolute left-3 top-3 z-30`} aria-expanded={false} aria-controls={PANEL_ID} onClick={() => setOpen(true)}>
          {t('panel.show')}
        </button>
      )}
      <aside
        id={PANEL_ID}
        aria-label={t('panel.label')}
        aria-hidden={!open}
        inert={!open}
        className={`${SURFACE_PANEL} absolute bottom-3 left-3 top-3 z-20 flex w-[min(28rem,calc(100%-1.5rem))] flex-col text-xs transition-transform duration-300 motion-reduce:transition-none ${open ? 'translate-x-0' : '-translate-x-[calc(100%+1rem)]'}`}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <div className="flex items-center justify-between gap-2">
          <Link href="/play/demo" className="text-sm underline">
            {t('back')}
          </Link>
          <button type="button" className={GLASS_BUTTON} aria-expanded={open} aria-controls={PANEL_ID} onClick={() => setOpen(false)}>
            {t('panel.hide')}
          </button>
        </div>
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        <p className="text-sm opacity-80">{t('source', { name: state.source.name })}</p>
        <StudioThemeHint />
        <EditorActions state={state} signedIn={session.user !== null} saver={saver} onReset={store.reset} />
        <div role="tabpanel" id={panelId(PAGES_ID, page)} aria-labelledby={tabId(PAGES_ID, page)} className="flex flex-col gap-3">
          {page === 'objects' && (
            <>
              <InventoryPanel draft={state.draft} selected={selected} onSelect={setSelected} update={store.update} />
              <ObjectCatalog draft={state.draft} onSelect={setSelected} update={store.update} />
            </>
          )}
          <EditorForm group={page} draft={state.draft} errors={state.errors} update={store.update} />
        </div>
        </div>
        <div className="shrink-0 border-t border-[var(--mw-border)]">
          <Tabs variant="pages" tabs={pages} value={page} onChange={setPage} label={t('pages.label')} idBase={PAGES_ID} />
        </div>
      </aside>
      {selected && <ObjectWorkspace key={selected.split(':')[0] === 'recipe' ? 'recipe' : selected} draft={state.draft} update={store.update} kind={selected} onSelectKind={setSelected} onClose={() => setSelected(null)} />}
    </div>
  );
}

/** `/editor?from=<id>&project=<id>`: loads the source, then the form, the live preview and the actions. */
export function EditorShell({ from, projectId }: { from: string | null; projectId: string | null }) {
  const t = useT('editor');
  const source = useEditorSource(from);
  if (source.status === 'ready') return <Editor key={source.source.id} source={source.source} projectId={projectId} />;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      {source.status === 'loading' ? (
        <p role="status">{t('loading')}</p>
      ) : (
        <>
          <p role="alert">{t('loadError')}</p>
          <button type="button" className="rounded-full border border-white/30 px-4 py-2" onClick={source.fallbackToDefault}>
            {t('useDefault')}
          </button>
        </>
      )}
    </div>
  );
}

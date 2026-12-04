'use client';

import { Icon, IconButton, Segmented } from '@/components/ui';
import { useT } from '@/i18n';
import { SongPicker } from './SongPicker';

export type EditorStage = '3d' | '2d';

interface EditorHeaderProps {
  panelId: string;
  panelOpen: boolean;
  onTogglePanel(): void;
  stage: EditorStage;
  onStage(stage: EditorStage): void;
  projectId: string | null;
  onProject(projectId: string | null): void;
}

/** The bar above the stage: the side-panel toggle, the title, the song to hear, and the 3D world / 2D plan switch. */
export function EditorHeader({ panelId, panelOpen, onTogglePanel, stage, onStage, projectId, onProject }: EditorHeaderProps) {
  const t = useT('editor');
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--mw-border)] bg-[var(--mw-surface)] px-3 py-1.5">
      <IconButton label={panelOpen ? t('panel.hide') : t('panel.show')} size="sm" aria-expanded={panelOpen} aria-controls={panelId} onClick={onTogglePanel}>
        <Icon name="sidebar" size={18} />
      </IconButton>
      <h1 className="truncate text-sm font-semibold">{t('title')}</h1>
      <div className="min-w-0 flex-1" />
      <SongPicker projectId={projectId} onChange={onProject} />
      <Segmented
        label={t('stage.label')}
        value={stage}
        onChange={onStage}
        optionLabelClassName="sr-only sm:not-sr-only"
        options={[
          { value: '3d', label: t('stage.3d'), leading: <Icon name="world" size={14} /> },
          { value: '2d', label: t('stage.2d'), leading: <Icon name="map" size={14} /> },
        ]}
      />
    </header>
  );
}

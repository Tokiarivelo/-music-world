'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { Panel, panelId, ResizeHandle, tabId, Tabs, useDockWidth, type TabOption } from '@/components/ui';
import { useDockedWorldTools } from '@/features/world-view';
import { useT } from '@/i18n';
import type { Analysis, Template } from '@/templates/generated';
import type { SongPlayer } from '../hooks/use-song-player';
import { actionForKey, targetInfo } from '../lib/shortcuts';
import { AnalysisTab } from './AnalysisTab';
import { LyricsTab } from './LyricsTab';
import { QueueTab } from './QueueTab';
import { WorldTab } from './WorldTab';

export type DockTab = 'queue' | 'lyrics' | 'world' | 'analysis';

const ID_BASE = 'player-dock';

interface PlayerDockProps {
  player: SongPlayer;
  analysis: Analysis;
  template: Template;
  /** Opens the template picker. */
  onChangeWorld(): void;
  /** Controlled by the page: the toggle button lives in the transport dock. */
  open: boolean;
  onOpenChange(open: boolean): void;
}

/** Right dock of the player: Up next, Lyrics, World, Analysis. `L` toggles the lyrics, Shift+Q the queue. */
export function PlayerDock({ player, analysis, template, onChangeWorld, open, onOpenChange }: PlayerDockProps) {
  const t = useT('player');
  const [tab, setTab] = useState<DockTab>('queue');
  const width = useDockWidth('player');
  useDockedWorldTools();

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const action = actionForKey(event, targetInfo(event.target));
      if (action !== 'lyrics' && action !== 'queue') return;
      event.preventDefault();
      onOpenChange(!(open && tab === action));
      setTab(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, open, onOpenChange]);

  const tabs: TabOption<DockTab>[] = [
    { value: 'queue', label: t('tab.queue') },
    { value: 'lyrics', label: t('tab.lyrics') },
    { value: 'world', label: t('tab.world') },
    { value: 'analysis', label: t('tab.analysis') },
  ];

  return (
    <>
      {open && (
        <div className="absolute inset-x-3 bottom-28 top-36 max-sm:bottom-48 max-sm:top-48 z-20 sm:inset-x-auto sm:right-3 sm:w-[var(--mw-dock-w)]" style={{ "--mw-dock-w": `${width}px` } as CSSProperties}>
          <ResizeHandle workspace="player" label={t('dock.resize')} />
          <Panel
            label={t('dock.label')}
            className="h-full shadow-[var(--mw-shadow-2)]"
            header={<Tabs tabs={tabs} value={tab} onChange={setTab} label={t('dock.tabs')} idBase={ID_BASE} />}
          >
            <div role="tabpanel" id={panelId(ID_BASE, tab)} aria-labelledby={tabId(ID_BASE, tab)}>
              {tab === 'queue' && <QueueTab />}
              {tab === 'lyrics' && <LyricsTab lyrics={analysis.lyrics} clock={player.clock} onSeek={player.seek} />}
              {tab === 'world' && <WorldTab template={template} onChange={onChangeWorld} />}
              {tab === 'analysis' && <AnalysisTab analysis={analysis} />}
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}

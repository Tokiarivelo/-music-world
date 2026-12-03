'use client';

import { useEffect, useState } from 'react';
import { Icon, IconButton, Panel, panelId, tabId, Tabs, type TabOption } from '@/components/ui';
import { useT } from '@/i18n';
import type { Analysis } from '@/templates/generated';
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
  templateName: string;
  /** Opens the template picker. */
  onChangeWorld(): void;
}

/** Right dock of the player: Up next, Lyrics, World, Analysis. `L` toggles the lyrics, Shift+Q the queue. */
export function PlayerDock({ player, analysis, templateName, onChangeWorld }: PlayerDockProps) {
  const t = useT('player');
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DockTab>('queue');

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const action = actionForKey(event, targetInfo(event.target));
      if (action !== 'lyrics' && action !== 'queue') return;
      event.preventDefault();
      setOpen((wasOpen) => !(wasOpen && tab === action));
      setTab(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  const tabs: TabOption<DockTab>[] = [
    { value: 'queue', label: t('tab.queue') },
    { value: 'lyrics', label: t('tab.lyrics') },
    { value: 'world', label: t('tab.world') },
    { value: 'analysis', label: t('tab.analysis') },
  ];

  return (
    <>
      <div className="absolute bottom-28 right-3 z-10 sm:bottom-24">
        <IconButton label={open ? t('dock.close') : t('dock.open')} pressed={open} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="bg-[var(--mw-surface)] shadow-[var(--mw-shadow-1)]">
          <Icon name="queue" />
        </IconButton>
      </div>
      {open && (
        <div className="absolute inset-x-3 bottom-40 top-16 z-20 sm:inset-x-auto sm:right-3 sm:w-80">
          <Panel
            label={t('dock.label')}
            className="h-full shadow-[var(--mw-shadow-2)]"
            header={<Tabs tabs={tabs} value={tab} onChange={setTab} label={t('dock.tabs')} idBase={ID_BASE} />}
          >
            <div role="tabpanel" id={panelId(ID_BASE, tab)} aria-labelledby={tabId(ID_BASE, tab)}>
              {tab === 'queue' && <QueueTab />}
              {tab === 'lyrics' && <LyricsTab lyrics={analysis.lyrics} clock={player.clock} onSeek={player.seek} />}
              {tab === 'world' && <WorldTab templateName={templateName} onChange={onChangeWorld} />}
              {tab === 'analysis' && <AnalysisTab analysis={analysis} />}
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}

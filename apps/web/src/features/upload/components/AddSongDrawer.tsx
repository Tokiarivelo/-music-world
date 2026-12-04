'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Drawer } from '@/components/ui';
import { useT } from '@/i18n';
import { useAddSong } from '../store/add-song.store';
import { UploadPanel } from './UploadPanel';

/** Step 2 holds the 3D carousel (three.js): loaded only when it is shown, so the shell stays light. */
const TemplateChoicePage = dynamic(() => import('./TemplateChoicePage').then((m) => m.TemplateChoicePage), { ssr: false });

/**
 * The Add song drawer of the shell: step 1 uploads and analyses (always mounted, so the upload goes on while the user
 * browses), step 2 picks the world and its plan. The 3D carousel of step 2 is mounted only while it is shown.
 */
export function AddSongDrawer() {
  const t = useT('upload');
  const open = useAddSong((s) => s.open);
  const dropped = useAddSong((s) => s.dropped);
  const closeDrawer = useAddSong((s) => s.closeDrawer);
  const report = useAddSong((s) => s.report);
  const setAnalysedId = useAddSong((s) => s.setAnalysed);
  const [analysed, setAnalysed] = useState<string | null>(null);
  const finish = (): void => {
    setAnalysed(null);
    closeDrawer();
  };
  return (
    <Drawer open={open} onClose={closeDrawer} title={t('drawerTitle')} closeLabel={t('drawerClose')}>
      <div hidden={analysed !== null}>
        <p className="mb-4 text-sm text-[var(--mw-text-muted)]">{t('intro')}</p>
        <UploadPanel initialAudio={dropped} onStatus={report} onAnalysed={(id) => {
            setAnalysed(id);
            setAnalysedId(id);
          }} />
      </div>
      {analysed !== null && open && <TemplateChoicePage projectId={analysed} compact onPlay={finish} />}
    </Drawer>
  );
}

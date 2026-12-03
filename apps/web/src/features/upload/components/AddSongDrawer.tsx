'use client';

import { Drawer } from '@/components/ui';
import { useT } from '@/i18n';
import { useAddSong } from '../store/add-song.store';
import { UploadPanel } from './UploadPanel';

/** The Add song drawer of the shell: always mounted, so an upload goes on while the user browses or closes it. */
export function AddSongDrawer() {
  const t = useT('upload');
  const open = useAddSong((s) => s.open);
  const dropped = useAddSong((s) => s.dropped);
  const closeDrawer = useAddSong((s) => s.closeDrawer);
  const report = useAddSong((s) => s.report);
  return (
    <Drawer open={open} onClose={closeDrawer} title={t('drawerTitle')} closeLabel={t('drawerClose')}>
      <p className="mb-4 text-sm text-[var(--mw-text-muted)]">{t('intro')}</p>
      <UploadPanel initialAudio={dropped} onStatus={report} onDone={closeDrawer} />
    </Drawer>
  );
}

'use client';

import { useState, type DragEvent, type ReactNode } from 'react';
import { useAddSong } from '@/features/upload';
import { useT } from '@/i18n';

const hasFiles = (event: DragEvent): boolean => Array.from(event.dataTransfer?.types ?? []).includes('Files');

/** A song dropped anywhere on the library opens the Add song drawer with that file. */
export function DropZone({ children }: { children: ReactNode }) {
  const t = useT('library');
  const openDrawer = useAddSong((s) => s.openDrawer);
  const [over, setOver] = useState(false);
  return (
    <div
      className="relative"
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setOver(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(false);
        openDrawer(event.dataTransfer.files[0] ?? null);
      }}
    >
      {children}
      {over && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[var(--mw-z-drawer)] flex items-center justify-center border-4 border-dashed border-[var(--mw-primary)] bg-[var(--mw-bg)]/80 text-lg font-semibold"
        >
          {t('drop.hint')}
        </div>
      )}
    </div>
  );
}

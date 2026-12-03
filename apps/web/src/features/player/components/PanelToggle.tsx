'use client';

import { Icon, IconButton } from '@/components/ui';
import { useT } from '@/i18n';

/** Opens the player's side panel (Up next, Lyrics, World, Analysis) from the transport dock. */
export function PanelToggle({ open, onToggle }: { open: boolean; onToggle(): void }) {
  const t = useT('player');
  return (
    <IconButton label={open ? t('dock.close') : t('dock.open')} pressed={open} aria-expanded={open} onClick={onToggle}>
      <Icon name="queue" />
    </IconButton>
  );
}

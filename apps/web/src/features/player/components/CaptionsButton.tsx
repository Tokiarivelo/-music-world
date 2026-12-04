'use client';

import { useSyncExternalStore } from 'react';
import { toggleLayer } from '@/engine/layers';
import { Icon, IconButton } from '@/components/ui';
import { useT } from '@/i18n';
import { layerStore } from '@/xr/layer-store';

const subscribe = (listener: () => void): (() => void) => layerStore.subscribe(listener);
const hiddenNow = () => layerStore.hidden;

/** CC: shows or hides the lyrics over the world (the "Lyrics" layer), next to the keyboard button of the transport bar. */
export function CaptionsButton({ disabled = false }: { disabled?: boolean }) {
  const t = useT('player');
  const hidden = useSyncExternalStore(subscribe, hiddenNow, hiddenNow);
  const on = !disabled && !hidden.has('lyrics');
  return (
    <IconButton
      label={t(disabled ? 'captions.none' : on ? 'captions.hide' : 'captions.show')}
      pressed={on}
      disabled={disabled}
      onClick={() => layerStore.set(toggleLayer(hidden, 'lyrics'))}
    >
      <Icon name="captions" />
    </IconButton>
  );
}

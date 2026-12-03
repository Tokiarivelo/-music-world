'use client';

import { useEffect } from 'react';
import { Icon } from './Icon';
import { TOAST_MS, useToasts, type ToastItem } from './toast.store';
import { FOCUS_RING } from './ui.consts';

function ToastView({ item, closeLabel }: { item: ToastItem; closeLabel: string }) {
  const dismiss = useToasts((s) => s.dismiss);
  useEffect(() => {
    if (item.tone === 'error') return;
    const timer = setTimeout(() => dismiss(item.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [item, dismiss]);
  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex items-center gap-3 rounded-full border border-[var(--mw-border)] bg-[var(--mw-surface)] py-2 pl-4 pr-2 text-sm shadow-[var(--mw-shadow-2)]"
    >
      <span>{item.text}</span>
      <button type="button" aria-label={closeLabel} onClick={() => dismiss(item.id)} className={`inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--mw-surface-2)] ${FOCUS_RING}`}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

/** Bottom-centre stack of toasts, above the dock (z-index `toast`). Mount once, in the root layout. */
export function ToastHost({ closeLabel }: { closeLabel: string }) {
  const items = useToasts((s) => s.items);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-32 z-[var(--mw-z-toast)] flex flex-col items-center gap-2 px-4 md:bottom-20">
      {items.map((item) => (
        <ToastView key={item.id} item={item} closeLabel={closeLabel} />
      ))}
    </div>
  );
}

'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

interface DrawerProps {
  open: boolean;
  onClose(): void;
  /** Visible title, also the accessible name (already translated). */
  title: string;
  /** Label of the close button (already translated). */
  closeLabel: string;
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Side drawer (480 px from the right, full width on phones): modal, focus kept inside, `Esc` closes, focus returns to
 * where it was. Its content stays mounted while closed, so work in progress (an upload) goes on.
 */
export function Drawer({ open, onClose, title, closeLabel, children }: DrawerProps) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [open, onClose]);

  return (
    <div hidden={!open} className="fixed inset-0 z-[var(--mw-z-drawer)]">
      <div aria-hidden="true" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col border-l border-[var(--mw-border)] bg-[var(--mw-surface)] shadow-[var(--mw-shadow-2)]"
      >
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--mw-border)] px-4">
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          <IconButton label={closeLabel} onClick={onClose} size="sm">
            <Icon name="close" size={16} />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

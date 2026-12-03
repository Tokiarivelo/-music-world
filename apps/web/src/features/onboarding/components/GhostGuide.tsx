import Link from 'next/link';
import { Ghost } from '@/components/ui';

interface GhostGuideProps {
  /** Translated message shown next to the ghost. */
  message: string;
  /** Optional next-step link so empty states and hints always offer an action. */
  action?: { label: string; href: string };
  /** Visual tone: 'alert' announces errors with role="alert". */
  variant?: 'hint' | 'empty' | 'alert';
}

/** Small mischievous ghost guide for upload hints, empty states, and playful errors. */
export function GhostGuide({ message, action, variant = 'hint' }: GhostGuideProps) {
  const isAlert = variant === 'alert';
  const boxClass = isAlert
    ? 'border-[var(--mw-accent)]/40 bg-[var(--mw-accent)]/10 text-[var(--mw-accent)]'
    : 'border-[var(--mw-border)] bg-[var(--mw-surface)]';

  return (
    <div
      role={isAlert ? 'alert' : undefined}
      className={`flex items-center gap-3 rounded-2xl border p-3 text-sm sm:p-4 ${boxClass}`}
    >
      <Ghost mood={isAlert ? 'scared' : 'idle'} size={40} />
      <p className="min-w-0 flex-1">{message}</p>
      {action && (
        <Link
          href={action.href}
          className="shrink-0 rounded-full border border-[var(--mw-border-strong)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--mw-surface-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-focus)]"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

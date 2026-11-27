import Link from 'next/link';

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
    : 'border-white/10 bg-white/5';

  return (
    <div
      role={isAlert ? 'alert' : undefined}
      className={`flex items-center gap-3 rounded-2xl border p-3 text-sm sm:p-4 ${boxClass}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 40 40"
        className="mw-ghost-float h-10 w-10 shrink-0 text-[var(--mw-secondary)]"
        fill="none"
      >
        <path
          d="M20 5c-7.18 0-13 5.82-13 13v14.5c0 .9 1.05 1.38 1.74.8l3.56-2.97a1.5 1.5 0 0 1 1.92 0l3.08 2.57a1.5 1.5 0 0 0 1.92 0l3.08-2.57a1.5 1.5 0 0 1 1.92 0l3.56 2.97c.69.58 1.74.1 1.74-.8V18c0-7.18-5.82-13-13-13Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="15.5" cy="17.5" r="2" fill="currentColor" />
        <circle cx="24.5" cy="17.5" r="2" fill="currentColor" />
        <path
          d="M16.5 23c1.1 1.2 2.2 1.7 3.5 1.7s2.4-.5 3.5-1.7"
          stroke="var(--mw-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <p className="min-w-0 flex-1">{message}</p>
      {action && (
        <Link
          href={action.href}
          className="shrink-0 rounded-full border border-white/30 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-accent)]"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

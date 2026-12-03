/** Loading placeholder with the size of the real content (never a spinner). Hidden from assistive technology. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`mw-skeleton rounded-[var(--mw-r-sm)] bg-[var(--mw-surface-2)] ${className}`} />;
}

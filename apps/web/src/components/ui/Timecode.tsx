/** `m:ss` of a time in seconds (never negative). */
export function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface TimecodeProps {
  seconds: number;
  /** Spoken form for screen readers (already translated, e.g. "1 minute 5 seconds"); defaults to the visible text. */
  label?: string;
  className?: string;
}

/** A time in the tabular monospace of the design system, so digits never jump while they change. */
export function Timecode({ seconds, label, className = '' }: TimecodeProps) {
  return (
    <span aria-label={label} className={`font-mono tabular-nums ${className}`}>
      {formatTimecode(seconds)}
    </span>
  );
}

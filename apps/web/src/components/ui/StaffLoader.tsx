import { Ghost } from './Ghost';

const LINES = [0, 1, 2, 3, 4] as const;
const NOTES = [
  { x: 70, line: 1.5 },
  { x: 120, line: 3 },
  { x: 170, line: 2 },
] as const;

/** Loading state of the player: the five staff lines draw themselves, then three notes appear (CSS only, static with reduced motion). */
export function StaffLoader({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 p-4 text-sm text-[var(--mw-text-muted)]">
      <div className="flex items-center gap-2">
      <Ghost mood="loading" size={32} />
      <svg aria-hidden="true" viewBox="0 0 220 60" className="mw-staff-loader h-12 w-56 text-[var(--mw-ghost)]">
        {LINES.map((i) => (
          <line key={i} x1="10" x2="210" y1={10 + i * 10} y2={10 + i * 10} stroke="currentColor" strokeWidth="1.5" className="mw-staff-line" style={{ animationDelay: `${i * 90}ms` }} />
        ))}
        {NOTES.map((n, i) => (
          <ellipse key={n.x} cx={n.x} cy={10 + n.line * 10} rx="6" ry="4.5" fill="var(--mw-primary)" className="mw-staff-note" style={{ animationDelay: `${600 + i * 150}ms` }} />
        ))}
      </svg>
      </div>
      <span>{label}</span>
    </div>
  );
}

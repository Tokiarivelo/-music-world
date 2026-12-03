export type GhostMood = 'idle' | 'listening' | 'asleep' | 'happy' | 'scared' | 'loading';

const BODY_PATH =
  'M20 5c-7.18 0-13 5.82-13 13v14.5c0 .9 1.05 1.38 1.74.8l3.56-2.97a1.5 1.5 0 0 1 1.92 0l3.08 2.57a1.5 1.5 0 0 0 1.92 0l3.08-2.57a1.5 1.5 0 0 1 1.92 0l3.56 2.97c.69.58 1.74.1 1.74-.8V18c0-7.18-5.82-13-13-13Z';

export interface GhostProps {
  /** Pose and animation. Defaults to `idle` (float and blink). */
  mood?: GhostMood;
  /** Side in pixels. */
  size?: number;
  className?: string;
}

/**
 * Mascot drawn for Music World in the spirit of the Kiro ghost (own drawing, not the official logo file).
 * Decorative: the caller gives the meaning in text. Colour comes from `--mw-ghost`; animation is CSS only and
 * stops with reduced motion (see `globals.css`).
 */
export function Ghost({ mood = 'idle', size = 40, className = '' }: GhostProps) {
  const asleep = mood === 'asleep';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      data-mood={mood}
      className={`mw-ghost shrink-0 text-[var(--mw-ghost)] ${className}`}
    >
      <g className="mw-ghost-body">
        <path d={BODY_PATH} fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
        {asleep ? (
          <>
            <path d="M13.5 17.8q2 1.6 4 0M22.5 17.8q2 1.6 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M29 9h4l-4 4h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mw-ghost-z" />
          </>
        ) : (
          <g className="mw-ghost-eyes">
            <ellipse cx="15.5" cy="17.5" rx="2" ry={mood === 'scared' ? 2.8 : 2} fill="currentColor" />
            <ellipse cx="24.5" cy="17.5" rx="2" ry={mood === 'scared' ? 2.8 : 2} fill="currentColor" />
          </g>
        )}
        <path
          d={mood === 'scared' ? 'M16.5 25q3.5-2.2 7 0' : 'M16.5 23c1.1 1.2 2.2 1.7 3.5 1.7s2.4-.5 3.5-1.7'}
          stroke="var(--mw-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

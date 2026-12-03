'use client';

import { useEffect, useRef } from 'react';

export type GhostMood = 'idle' | 'listening' | 'asleep' | 'happy' | 'scared' | 'loading';

const BODY_PATH =
  'M20 5c-7.18 0-13 5.82-13 13v14.5c0 .9 1.05 1.38 1.74.8l3.56-2.97a1.5 1.5 0 0 1 1.92 0l3.08 2.57a1.5 1.5 0 0 0 1.92 0l3.08-2.57a1.5 1.5 0 0 1 1.92 0l3.56 2.97c.69.58 1.74.1 1.74-.8V18c0-7.18-5.82-13-13-13Z';
/** How far the pupils move toward the pointer, in drawing units (the eye is 2 units wide). */
const LOOK_RANGE = 1.4;

export interface GhostProps {
  /** Pose and animation. Defaults to `idle` (float and blink). */
  mood?: GhostMood;
  /** Side in pixels. */
  size?: number;
  /** The eyes follow the pointer (no React render: one listener writes a transform). Off with reduced motion. */
  lookAtPointer?: boolean;
  /** Beat pulse, 0–1 (the caller reads it from the audio clock); drawn as a small swell of the body. */
  pulse?: number;
  className?: string;
}

const reducedMotion = (): boolean =>
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
  (typeof document !== 'undefined' && document.documentElement.dataset.reduceEffects === 'true');

/**
 * Mascot drawn for Music World in the spirit of the Kiro ghost (own drawing, not the official logo file).
 * Decorative: the caller gives the meaning in text. Colour comes from `--mw-ghost`; animation is CSS only and
 * stops with reduced motion or "reduce effects" (see `globals.css`), and so do the pointer look and the pulse.
 */
export function Ghost({ mood = 'idle', size = 40, lookAtPointer = false, pulse = 0, className = '' }: GhostProps) {
  const asleep = mood === 'asleep';
  const svg = useRef<SVGSVGElement>(null);
  const look = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!lookAtPointer || asleep || reducedMotion()) return;
    const onMove = (event: PointerEvent): void => {
      const box = svg.current?.getBoundingClientRect();
      if (!box || !look.current) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const length = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, length / 200) * LOOK_RANGE;
      look.current.setAttribute('transform', `translate(${((dx / length) * reach).toFixed(2)} ${((dy / length) * reach).toFixed(2)})`);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [lookAtPointer, asleep]);

  const swell = pulse > 0 && !reducedMotion() ? 1 + Math.min(1, pulse) * 0.12 : 1;
  return (
    <svg
      ref={svg}
      aria-hidden="true"
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      data-mood={mood}
      className={`mw-ghost shrink-0 text-[var(--mw-ghost)] ${className}`}
    >
      <g transform={swell === 1 ? undefined : `translate(20 22) scale(${swell.toFixed(3)}) translate(-20 -22)`}>
        <g className="mw-ghost-body">
          <path d={BODY_PATH} fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2" />
          {asleep ? (
            <>
              <path d="M13.5 17.8q2 1.6 4 0M22.5 17.8q2 1.6 4 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M29 9h4l-4 4h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="mw-ghost-z" />
            </>
          ) : (
            <g ref={look} data-look>
              <g className="mw-ghost-eyes">
                <ellipse cx="15.5" cy="17.5" rx="2" ry={mood === 'scared' ? 2.8 : 2} fill="currentColor" />
                <ellipse cx="24.5" cy="17.5" rx="2" ry={mood === 'scared' ? 2.8 : 2} fill="currentColor" />
              </g>
            </g>
          )}
          <path
            d={mood === 'scared' ? 'M16.5 25q3.5-2.2 7 0' : 'M16.5 23c1.1 1.2 2.2 1.7 3.5 1.7s2.4-.5 3.5-1.7'}
            stroke="var(--mw-primary)"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}

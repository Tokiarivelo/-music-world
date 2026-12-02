'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n';
import type { PlanId } from '@/engine/base-plan';
import type { Template } from '@/templates/generated';
import { buildMiniature } from '@/xr/miniature/miniature-scene';
import { MiniatureStage } from '@/xr/miniature/miniature-stage';

export interface WorldMiniatureProps {
  template: Template;
  /** Another ground plan than the template's own (the plan picker); null = the plain ring. */
  plan?: PlanId | null;
  className?: string;
}

function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
  } catch {
    return false;
  }
}

const prefersStill = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A world in 3D miniature: it turns by itself, can be turned and zoomed, and cannot be edited. */
export function WorldMiniature({ template, plan, className = '' }: WorldMiniatureProps) {
  const t = useT('world');
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<MiniatureStage | null>(null);
  const [supported] = useState(webglAvailable);
  const [shownKey, setShownKey] = useState('');
  const key = `${template.id}:${plan ?? ''}`;
  const ready = shownKey === key;

  useEffect(() => {
    const el = canvas.current;
    if (!el || !supported) return;
    stage.current = new MiniatureStage(el, { still: prefersStill() });
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, [supported]);

  useEffect(() => {
    if (!supported) return;
    // Built after the paint, so the carousel answers at once and the town follows.
    const id = window.setTimeout(() => {
      stage.current?.setWorld(buildMiniature(template, plan));
      setShownKey(key);
    }, 0);
    return () => window.clearTimeout(id);
  }, [template, plan, supported, key]);

  if (!supported) {
    return (
      <p role="alert" className={`flex items-center justify-center rounded bg-white/5 p-6 text-center text-sm opacity-80 ${className}`}>
        {t('miniature.noWebgl')}
      </p>
    );
  }
  return (
    <div className={`relative overflow-hidden rounded ${className}`}>
      <canvas ref={canvas} role="img" aria-label={t('miniature.alt', { name: template.name })} className="block h-full w-full touch-none cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-[var(--mw-accent)] active:cursor-grabbing" tabIndex={0} />
      {!ready && (
        <p role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm opacity-80">
          {t('miniature.loading')}
        </p>
      )}
      <p className="pointer-events-none absolute bottom-1 left-0 right-0 text-center text-[11px] opacity-70">{t('miniature.hint')}</p>
    </div>
  );
}

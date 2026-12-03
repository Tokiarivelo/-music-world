'use client';

import { useMemo } from 'react';
import { PLAN_IDS, type PlanId } from '@/engine/base-plan';
import { useT } from '@/i18n';
import type { Template } from '@/templates/generated';
import { MiniatureCarousel, type MiniatureItem } from './MiniatureCarousel';

export interface PickerWorld {
  id: string;
  template: Template;
  /** Under the name (author, licence…). */
  caption?: string;
}

export interface WorldPlanPickerProps {
  worlds: readonly PickerWorld[];
  worldId: string;
  onWorld(id: string): void;
  /** The ground plan chosen for the world; null = the plan the world comes with. */
  plan: PlanId | null;
  onPlan(plan: PlanId | null): void;
}

const DEFAULT_ID = 'default';

/**
 * Two independent choices, each a carousel of 3D miniatures (view only): the world (a city, a village, a reef) and the
 * ground plan its objects stand on, drawn with the chosen world. Without a plan choice the world keeps its own.
 */
export function WorldPlanPicker({ worlds, worldId, onWorld, plan, onPlan }: WorldPlanPickerProps) {
  const t = useT('world');
  const world = worlds.find((w) => w.id === worldId) ?? worlds[0];
  const worldItems = useMemo<MiniatureItem[]>(() => worlds.map((w) => ({ id: w.id, name: w.template.name, caption: w.caption, template: w.template })), [worlds]);
  const ownPlan = world?.template.generators?.plan ?? 'ring';
  const planItems = useMemo<MiniatureItem[]>(() => {
    if (!world) return [];
    return [
      { id: DEFAULT_ID, name: t('plan.default'), caption: t('plan.default.hint', { plan: t(`plan.${ownPlan}`) }), template: world.template, plan: undefined },
      ...PLAN_IDS.map((id) => ({ id, name: t(`plan.${id}`), caption: t(`plan.${id}.hint`), template: world.template, plan: id })),
    ];
  }, [world, ownPlan, t]);
  if (!world) return null;
  const worldIndex = Math.max(0, worlds.indexOf(world));
  const planIndex = plan === null ? 0 : 1 + PLAN_IDS.indexOf(plan);
  return (
    <div className="flex flex-col gap-6">
      <section aria-label={t('picker.worldTitle')} className="flex flex-col gap-1">
        <h3 className="font-semibold text-[var(--mw-primary-text)]">{t('picker.worldTitle')}</h3>
        <p className="text-xs opacity-75">{t('picker.worldHint')}</p>
        <MiniatureCarousel items={worldItems} index={worldIndex} onIndex={(i) => onWorld(worldItems[i]!.id)} what={t('picker.worlds')} list />
      </section>
      <section aria-label={t('picker.planTitle')} className="flex flex-col gap-1">
        <h3 className="font-semibold text-[var(--mw-primary-text)]">{t('picker.planTitle')}</h3>
        <p className="text-xs opacity-75">{t('picker.planHint')}</p>
        <MiniatureCarousel items={planItems} index={planIndex} onIndex={(i) => onPlan(i === 0 ? null : PLAN_IDS[i - 1]!)} what={t('picker.plans')} list />
      </section>
    </div>
  );
}

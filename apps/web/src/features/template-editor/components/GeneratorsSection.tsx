'use client';

import type { BridgeSpec, LandNorm, RailSpec, RoadNorm } from '@/engine/city';
import { useId } from 'react';
import { PLAN_IDS, type PlanId } from '@/engine/base-plan';
import { useT } from '@/i18n';
import { CONTROL } from '../consts/ui.consts';
import type { SectionProps } from '../interfaces/section.types';
import { bridgeParamDefs, landParamDefs, railParamDefs, roadParamDefs, withGeneratorValues, withPlan, type GeneratorGroup } from '../lib/generator-params';
import type { ParamDef } from '../lib/param-schema';
import { Section } from './fields/Section';
import { ParamControls } from './ParamControls';

/** Parameters of the generated structures (13-authored-models phase 8): bridges, river and mountains, streets, metro track. */
export function GeneratorsSection({ draft, update }: SectionProps) {
  const t = useT('editor');
  const planId = useId();
  const plan: PlanId = draft.generators?.plan ?? 'ring';
  const groups: { group: GeneratorGroup; title: string; reset: string; defs: ParamDef[] }[] = [
    { group: 'bridge', title: t('generators.bridge'), reset: t('generators.reset'), defs: bridgeParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.bridge.${d.name as keyof BridgeSpec}`) })) },
    { group: 'land', title: t('generators.landTitle'), reset: t('generators.landReset'), defs: landParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.land.${d.name as keyof LandNorm}`) })) },
    { group: 'roads', title: t('generators.roadsTitle'), reset: t('generators.roadsReset'), defs: roadParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.roads.${d.name as keyof RoadNorm}`) })) },
    { group: 'rail', title: t('generators.railTitle'), reset: t('generators.railReset'), defs: railParamDefs().map((d) => ({ ...d, label: t(`generators.rail.${d.name as keyof RailSpec}`) })) },
  ];
  return (
    <>
      <Section title={t('generators.planTitle')}>
        <label htmlFor={planId} className="text-xs opacity-80">{t('generators.plan')}</label>
        <select id={planId} className={CONTROL} value={plan} onChange={(e) => update((d) => ({ ...d, generators: withPlan(d.generators, e.target.value as PlanId) }))}>
          {PLAN_IDS.map((id) => (
            <option key={id} value={id}>{t(`generators.plan.${id}`)}</option>
          ))}
        </select>
        <p className="text-xs opacity-70">{t(`generators.plan.${plan}.hint`)}</p>
      </Section>
      {groups.map(({ group, title, reset, defs }) => (
        <ParamControls
          key={group}
          title={title}
          defs={defs}
          values={(draft.generators?.[group] ?? {}) as Record<string, number>}
          resetLabel={reset}
          onChange={(next) => update((d) => ({ ...d, generators: withGeneratorValues(d.generators, group, defs, next) }))}
        />
      ))}
    </>
  );
}

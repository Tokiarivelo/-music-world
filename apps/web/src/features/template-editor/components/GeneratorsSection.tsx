'use client';

import type { BridgeSpec, LandNorm, RailSpec, RoadNorm } from '@/engine/city';
import { useMemo, useState } from 'react';
import { PLAN_IDS, type PlanId } from '@/engine/base-plan';
import { useT } from '@/i18n';
import { MiniatureCarousel, type MiniatureItem } from '@/features/world-view';
import type { SectionProps } from '../interfaces/section.types';
import { bridgeParamDefs, landParamDefs, railParamDefs, roadParamDefs, withGeneratorValues, withPlan, type GeneratorGroup } from '../lib/generator-params';
import type { ParamDef } from '../lib/param-schema';
import { Section } from './fields/Section';
import { ParamControls } from './ParamControls';

/** Parameters of the generated structures (13-authored-models phase 8): bridges, river and mountains, streets, metro track. */
export function GeneratorsSection({ draft, update }: SectionProps) {
  const t = useT('editor');
  const plan: PlanId = draft.generators?.plan ?? 'ring';
  const [browse, setBrowse] = useState(() => Math.max(0, PLAN_IDS.indexOf(plan)));
  // The six plans drawn with this template's own palette and recipes; the draft is only read.
  // Rebuilt only when what the miniature shows changes (name, palette, land and street values), not on every other edit.
  const look = JSON.stringify([draft.id, draft.palette, draft.generators?.land, draft.generators?.roads, draft.terrain]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `look` stands for the parts of the draft that change the miniature
  const shown = useMemo(() => draft, [look]);
  const planItems = useMemo<MiniatureItem[]>(() => PLAN_IDS.map((id) => ({ id, name: t(`generators.plan.${id}`), caption: t(`generators.plan.${id}.hint`), template: shown, plan: id })), [shown, t]);
  const groups: { group: GeneratorGroup; title: string; reset: string; defs: ParamDef[] }[] = [
    { group: 'bridge', title: t('generators.bridge'), reset: t('generators.reset'), defs: bridgeParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.bridge.${d.name as keyof BridgeSpec}`) })) },
    { group: 'land', title: t('generators.landTitle'), reset: t('generators.landReset'), defs: landParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.land.${d.name as keyof LandNorm}`) })) },
    { group: 'roads', title: t('generators.roadsTitle'), reset: t('generators.roadsReset'), defs: roadParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.roads.${d.name as keyof RoadNorm}`) })) },
    { group: 'rail', title: t('generators.railTitle'), reset: t('generators.railReset'), defs: railParamDefs().map((d) => ({ ...d, label: t(`generators.rail.${d.name as keyof RailSpec}`) })) },
  ];
  return (
    <>
      <Section title={t('generators.planTitle')} help={t('help.plan')}>
        <MiniatureCarousel
          items={planItems}
          index={browse}
          onIndex={setBrowse}
          what={t('generators.planTitle')}
          actions={(item) => (
            <button
              type="button"
              disabled={item.id === plan}
              onClick={() => update((d) => ({ ...d, generators: withPlan(d.generators, item.id as PlanId) }))}
              className="rounded-full bg-[var(--mw-primary)] px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
            >
              {item.id === plan ? t('generators.planCurrent') : t('generators.planUse')}
            </button>
          )}
        />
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

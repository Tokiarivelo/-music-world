'use client';

import type { BridgeSpec, LandNorm } from '@/engine/city';
import { useT } from '@/i18n';
import type { SectionProps } from '../interfaces/section.types';
import { bridgeParamDefs, landParamDefs, withGeneratorValues } from '../lib/generator-params';
import { ParamControls } from './ParamControls';

/** Parameters of the generated structures (13-authored-models phase 8); more generators join here. */
export function GeneratorsSection({ draft, update }: SectionProps) {
  const t = useT('editor');
  const bridgeDefs = bridgeParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.bridge.${d.name as keyof BridgeSpec}`) }));
  const landDefs = landParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.land.${d.name as keyof LandNorm}`) }));
  return (
    <>
      <ParamControls
        title={t('generators.bridge')}
        defs={bridgeDefs}
        values={(draft.generators?.bridge ?? {}) as Record<string, number>}
        resetLabel={t('generators.reset')}
        onChange={(next) => update((d) => ({ ...d, generators: withGeneratorValues(d.generators, 'bridge', bridgeDefs, next) }))}
      />
      <ParamControls
        title={t('generators.landTitle')}
        defs={landDefs}
        values={(draft.generators?.land ?? {}) as Record<string, number>}
        resetLabel={t('generators.landReset')}
        onChange={(next) => update((d) => ({ ...d, generators: withGeneratorValues(d.generators, 'land', landDefs, next) }))}
      />
    </>
  );
}

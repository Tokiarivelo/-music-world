'use client';

import { useT } from '@/i18n';
import type { BridgeSpec } from '@/engine/city';
import type { SectionProps } from '../interfaces/section.types';
import { bridgeParamDefs } from '../lib/generator-params';
import { pruneParams } from '../lib/param-schema';
import { ParamControls } from './ParamControls';

/** Parameters of the generated structures (13-authored-models phase 8); more generators join here. */
export function GeneratorsSection({ draft, update }: SectionProps) {
  const t = useT('editor');
  const defs = bridgeParamDefs(draft.id).map((d) => ({ ...d, label: t(`generators.bridge.${d.name as keyof BridgeSpec}`) }));
  const values = (draft.generators?.bridge ?? {}) as Record<string, number>;
  return (
    <ParamControls
      title={t('generators.bridge')}
      defs={defs}
      values={values}
      resetLabel={t('generators.reset')}
      onChange={(next) =>
        update((d) => {
          const set = pruneParams(defs, next);
          if (Object.keys(set).length === 0) return { ...d, generators: null };
          const bridge = { towerAlong: null, towerAcross: null, towerUp: null, pylonUp: null, pylonWide: null, truss: null, gateAlong: null, gateUp: null, ...set };
          return { ...d, generators: { bridge } };
        })
      }
    />
  );
}

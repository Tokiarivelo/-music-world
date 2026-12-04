'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Icon } from '@/components/ui';
import { useT } from '@/i18n';
import { MAX_ZONES } from '../consts/template-editor.consts';
import type { SectionProps } from '../interfaces/section.types';
import { addZone } from '../lib/editor-model';
import { templateObjects } from '../lib/inventory-model';
import { ZoneEditor } from './ZoneEditor';
import { ZoneMap } from './ZoneMap';
import { Section } from './fields/Section';

export interface ZoneFocusProps {
  /** The zone (index) the user points at or selected, null for none: the stage outlines it on the ground. */
  onZoneFocus?(index: number | null): void;
}

/** The zones of the template: a map of the plate, then one card per zone. Pointing at a card outlines it in the world. */
export function ZonesSection({ onZoneFocus, ...props }: SectionProps & ZoneFocusProps) {
  const t = useT('editor');
  const { draft, update } = props;
  const [pointed, setPointed] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const objects = useMemo(() => templateObjects(draft), [draft]);
  const count = draft.zones.length;
  const focus = pointed ?? selected;
  const active = focus !== null && focus < count ? focus : null;
  useEffect(() => {
    onZoneFocus?.(active);
  }, [active, onZoneFocus]);
  useEffect(() => () => onZoneFocus?.(null), [onZoneFocus]);
  return (
    <Section title={t('section.zones')} help={t('help.zones')} actions={<Badge>{t('zone.count', { count, max: MAX_ZONES })}</Badge>}>
      {count === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-[var(--mw-r-md)] border border-dashed border-[var(--mw-border-strong)] p-3">
          <p className="text-sm font-medium">{t('zone.empty.title')}</p>
          <p className="text-xs text-[var(--mw-text-muted)]">{t('zone.none')}</p>
          <Button size="sm" variant="primary" onClick={() => update((d) => addZone(d))}>
            <Icon name="plus" size={14} />
            {t('zone.add')}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-[var(--mw-text-muted)]">{t('zone.intro')}</p>
          <ZoneMap zones={draft.zones} active={active} />
          <ol className="flex flex-col gap-3">
            {draft.zones.map((zone, index) => (
              <ZoneEditor
                key={index}
                {...props}
                index={index}
                zone={zone}
                objects={objects}
                selected={selected === index}
                onSelect={() => setSelected((s) => (s === index ? null : index))}
                onPoint={(on) => setPointed((p) => (on ? index : p === index ? null : p))}
              />
            ))}
          </ol>
          <Button size="sm" className="self-start" disabled={count >= MAX_ZONES} onClick={() => update((d) => addZone(d))}>
            <Icon name="plus" size={14} />
            {t('zone.add')}
          </Button>
          <p className="text-xs text-[var(--mw-text-muted)]">{t('zone.highlightHint')}</p>
        </>
      )}
    </Section>
  );
}

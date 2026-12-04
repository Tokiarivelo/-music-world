'use client';

import { Icon } from '@/components/ui';
import { useT } from '@/i18n';
import type { SectionProps } from '../interfaces/section.types';
import { EffectsSection } from './EffectsSection';
import { IdentitySection } from './IdentitySection';
import { MappingsSection } from './MappingsSection';
import { PaletteSection } from './PaletteSection';
import { RecipesSection } from './RecipesSection';
import { StaffSection } from './StaffSection';
import { GeneratorsSection } from './GeneratorsSection';
import { TerrainSection } from './TerrainSection';
import { ZonesSection, type ZoneFocusProps } from './ZonesSection';

/** Paths the form has a control for; any other error goes to the form-level alert. */
const FIELD_PREFIXES = ['name', 'palette.', 'terrain.', 'staff.', 'fx.', 'mappings.', 'zones.', 'recipes.'];

function isFieldPath(path: string): boolean {
  return FIELD_PREFIXES.some((p) => path === p || path.startsWith(p));
}

/** Which sections a page of the editor shows (`all` by default, as in the tests). */
export type EditorGroup = 'all' | 'world' | 'music' | 'objects';

export function EditorForm({ group = 'all', onZoneFocus, ...props }: SectionProps & ZoneFocusProps & { group?: EditorGroup }) {
  const show = (g: Exclude<EditorGroup, 'all'>): boolean => group === 'all' || group === g;
  const t = useT('editor');
  const { errors } = props;
  const orphans = [...new Set(errors.filter((e) => !isFieldPath(e.path)).map((e) => e.path || '·'))];
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} noValidate>
      <p role="status" className={`flex items-center gap-1.5 text-xs ${errors.length === 0 ? 'text-[var(--mw-text-muted)]' : 'text-[var(--mw-danger)]'}`}>
        {errors.length === 0 && <Icon name="check" size={14} />}
        {errors.length === 0 ? t('valid') : t('errorCount', { count: errors.length })}
      </p>
      {orphans.length > 0 && (
        <p role="alert" className="text-xs text-[var(--mw-danger)]">
          {t('formError', { fields: orphans.join(', ') })}
        </p>
      )}
      {show('world') && (
        <>
          <IdentitySection {...props} />
          <PaletteSection {...props} />
          <TerrainSection {...props} />
          <GeneratorsSection {...props} />
          <StaffSection {...props} />
          <EffectsSection {...props} />
        </>
      )}
      {show('objects') && <RecipesSection {...props} />}
      {show('music') && (
        <>
          <MappingsSection {...props} />
          <ZonesSection {...props} onZoneFocus={onZoneFocus} />
        </>
      )}
    </form>
  );
}

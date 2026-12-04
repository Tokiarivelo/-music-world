'use client';

import { useState } from 'react';
import { Button, Icon } from '@/components/ui';
import { useT } from '@/i18n';
import { MAX_RECIPES } from '../consts/recipe.consts';
import type { SectionProps } from '../interfaces/section.types';
import { addImportedRecipe } from '../lib/model-import';
import { addRecipe } from '../lib/recipe-model';
import { ImportModelDialog } from './ImportModelDialog';
import { RecipeEditor } from './RecipeEditor';
import { Section } from './fields/Section';

export function RecipesSection(props: SectionProps) {
  const t = useT('editor');
  const { draft, update } = props;
  const [importing, setImporting] = useState(false);
  return (
    <Section title={t('section.recipes')} help={t('help.recipes')}>
      <p className="text-xs text-[var(--mw-text-muted)]">
        {draft.recipes.length === 0 ? t('recipe.none') : t('recipe.count', { count: draft.recipes.length, max: MAX_RECIPES })}
      </p>
      <ol className="flex flex-col gap-3">
        {draft.recipes.map((recipe, index) => (
          <RecipeEditor key={index} {...props} index={index} recipe={recipe} />
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={draft.recipes.length >= MAX_RECIPES} onClick={() => update((d) => addRecipe(d))}>
          <Icon name="plus" size={14} />
          {t('recipe.add')}
        </Button>
        <Button size="sm" variant={draft.recipes.length === 0 ? 'primary' : 'secondary'} disabled={draft.recipes.length >= MAX_RECIPES} onClick={() => setImporting(true)}>
          <Icon name="upload" size={14} />
          {t('import.open')}
        </Button>
      </div>
      {importing && (
        <ImportModelDialog
          onImported={(model) => update((d) => addImportedRecipe(d, model)?.template ?? d)}
          onClose={() => setImporting(false)}
        />
      )}
    </Section>
  );
}

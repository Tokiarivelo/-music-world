'use client';

import { useCallback, useMemo, useState } from 'react';
import type { Template } from '@/templates/generated';
import { BUILTIN_TEMPLATES } from '@/templates/default';

export interface TemplateChoiceState {
  template: Template;
  templates: readonly Template[];
  selectTemplate(id: string): void;
  /** False while the template asked for in the URL is still being loaded: the world waits instead of showing another one first. */
  ready?: boolean;
}

/** The template rendered by the play page and the choices of the VR template picker (07-xr-mode requirement 4.3). */
export function useTemplateChoice(templates: readonly Template[] = BUILTIN_TEMPLATES, preferredId: string | null = null): TemplateChoiceState {
  // `picked` is an explicit choice (the picker, a new generation); until then the template asked for in the URL is shown.
  const [picked, setPicked] = useState<string | null>(null);
  const wanted = picked ?? preferredId;
  const template = useMemo(() => templates.find((t) => t.id === wanted) ?? templates[0]!, [templates, wanted]);
  const selectTemplate = useCallback(
    (id: string) => {
      if (templates.some((t) => t.id === id)) setPicked(id);
    },
    [templates],
  );
  return { template, templates, selectTemplate };
}

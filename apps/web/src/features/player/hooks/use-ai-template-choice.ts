'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { DirectorState } from '@/features/director';
import type { PlanId } from '@/engine/base-plan';
import type { Template } from '@/templates/generated';
import { BUILTIN_TEMPLATES } from '@/templates/default';
import { useTemplateChoice, type TemplateChoiceState } from './use-template-choice';

export interface StoreChoice {
  templates: readonly Template[];
  /** Template id to select once it is available (`?template=<store id>`). */
  requestedTemplateId: string | null;
  /** Ground plan to use (`?plan=<id>`); null = the template's own. */
  requestedPlan?: PlanId | null;
  /** The store has not answered yet for the requested template. */
  loading?: boolean;
}

const NO_STORE: StoreChoice = { templates: [], requestedTemplateId: null };

/** Built-ins, the requested store template, every AI-generated one, then the other store templates (2D page and VR
 * picker); each new generation and the requested store template are selected. A later duplicate id is dropped. */
export function useAiTemplateChoice(director: DirectorState, store: StoreChoice = NO_STORE): TemplateChoiceState {
  const templates = useMemo(() => {
    const seen = new Set<string>();
    // The VR panel shows the first VR_PANEL_TEMPLATE_SLOTS (4): keep the requested store template and the generated
    // ones ahead of the other store templates.
    const requested = store.templates.filter((t) => t.id === store.requestedTemplateId);
    return [...BUILTIN_TEMPLATES, ...requested, ...director.templates, ...store.templates].filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }, [store.templates, store.requestedTemplateId, director.templates]);
  const choice = useTemplateChoice(templates, store.requestedTemplateId, store.requestedPlan ?? null);
  const { selectTemplate } = choice;
  const latestId = director.latest?.template.id ?? null;
  const { results } = director;
  const handledResults = useRef<DirectorState['results'] | null>(null);
  useEffect(() => {
    // Only a new generation selects a template, not a later change of the list (store templates arriving).
    if (latestId === null || handledResults.current === results || store.loading) return;
    const first = handledResults.current === null;
    handledResults.current = results;
    if (first && store.requestedTemplateId !== null) return; // the template asked for in the URL comes first
    selectTemplate(latestId);
  }, [latestId, results, selectTemplate, store.loading, store.requestedTemplateId]);
  // Until the store answered the world waits: no flash of the default template before the requested one.
  const ready = !store.loading;
  return { ...choice, ready };
}

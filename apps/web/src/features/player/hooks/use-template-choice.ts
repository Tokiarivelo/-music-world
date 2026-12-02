'use client';

import { useCallback, useMemo, useState } from 'react';
import { withPlan, type PlanId } from '@/engine/base-plan';
import type { Template } from '@/templates/generated';
import { BUILTIN_TEMPLATES } from '@/templates/default';

export interface TemplateChoiceState {
  template: Template;
  templates: readonly Template[];
  selectTemplate(id: string): void;
  /** The ground plan chosen for the world; null = the plan the template comes with. */
  plan: PlanId | null;
  selectPlan(plan: PlanId | null): void;
  /** False while the template asked for in the URL is still being loaded: the world waits instead of showing another one first. */
  ready?: boolean;
}

/** The template rendered by the play page and the choices of the VR template picker (07-xr-mode requirement 4.3). */
export function useTemplateChoice(templates: readonly Template[] = BUILTIN_TEMPLATES, preferredId: string | null = null, preferredPlan: PlanId | null = null): TemplateChoiceState {
  // `picked` is an explicit choice (the picker, a new generation); until then the template asked for in the URL is shown.
  const [picked, setPicked] = useState<string | null>(null);
  const wanted = picked ?? preferredId;
  const [pickedPlan, setPickedPlan] = useState<{ plan: PlanId | null } | null>(null);
  const plan = pickedPlan ? pickedPlan.plan : preferredPlan;
  const base = useMemo(() => templates.find((t) => t.id === wanted) ?? templates[0]!, [templates, wanted]);
  // The world and the plan are two choices: the plan only replaces the template's own ground plan.
  const template = useMemo(() => withPlan(base, plan), [base, plan]);
  const selectPlan = useCallback((next: PlanId | null) => setPickedPlan({ plan: next }), []);
  const selectTemplate = useCallback(
    (id: string) => {
      if (templates.some((t) => t.id === id)) setPicked(id);
    },
    [templates],
  );
  return { template, templates, selectTemplate, plan, selectPlan };
}

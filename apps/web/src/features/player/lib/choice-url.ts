import type { PlanId } from '@/engine/base-plan';

/** The address with the chosen world and ground plan as `?template=` and `?plan=`; a null plan drops the parameter. Pure. */
export function choiceSearch(search: string, templateId: string, plan: PlanId | null): string {
  const params = new URLSearchParams(search);
  params.set('template', templateId);
  if (plan) params.set('plan', plan);
  else params.delete('plan');
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Keeps the choice in the address (no navigation, no reload) so the page can be shared or reloaded as it is. */
export function writeChoiceToUrl(templateId: string, plan: PlanId | null): void {
  if (typeof window === 'undefined') return;
  const { pathname, search, hash } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${choiceSearch(search, templateId, plan)}${hash}`);
}

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import neon from '@/templates/default/neon-nocturne.json';
import { I18nProvider } from '@/i18n';
import { TemplateSchema, type Template } from '@/templates/generated';
import { GeneratorsSection } from './GeneratorsSection';

afterEach(cleanup);
const draft = TemplateSchema.parse(neon);

describe('GeneratorsSection plan carousel (14-base-plans 2.4)', () => {
  it('browses the plans and applies the shown one on request', () => {
    const update = vi.fn();
    render(<I18nProvider locale="en"><GeneratorsSection draft={draft} errors={[]} update={update} /></I18nProvider>);
    expect(screen.getByText('Ring (default)')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Current ground plan' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Hamlet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use this ground plan' }));
    expect(update).toHaveBeenCalledTimes(1);
    const next = (update.mock.calls[0]![0] as (d: Template) => Template)(draft);
    expect(next.generators?.plan).toBe('hamlet');
  });

  it('starts on the plan the template already has', () => {
    const t = { ...draft, generators: { bridge: null, land: null, roads: null, rail: null, plan: 'citadel' as const } };
    render(<I18nProvider locale="en"><GeneratorsSection draft={t} errors={[]} update={() => undefined} /></I18nProvider>);
    expect(screen.getByText('Citadel')).toBeTruthy();
  });
});

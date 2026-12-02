import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { NEON_NOCTURNE } from '@/templates/default';
import { TemplatePickerDialog } from './TemplatePickerDialog';

afterEach(cleanup);

const OTHER = { ...NEON_NOCTURNE, id: 'other', name: 'Other world' };

describe('TemplatePickerDialog', () => {
  it('selects the picked template, replays the song and closes', () => {
    const selectTemplate = vi.fn();
    const onReplay = vi.fn();
    const onClose = vi.fn();
    const selectPlan = vi.fn();
    const choice = { template: NEON_NOCTURNE, templates: [NEON_NOCTURNE, OTHER], selectTemplate, plan: null, selectPlan };
    render(<I18nProvider locale="en"><TemplatePickerDialog choice={choice} onReplay={onReplay} onClose={onClose} /></I18nProvider>);
    const worlds = screen.getByRole('region', { name: /Worlds/ });
    fireEvent.click(within(worlds).getByRole('button', { name: 'Next' }));
    const plans = screen.getByRole('region', { name: /Ground plans/ });
    fireEvent.click(within(plans).getByRole('button', { name: 'Show Hamlet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply and play again' }));
    expect(selectTemplate).toHaveBeenCalledWith('other');
    expect(selectPlan).toHaveBeenCalledWith('hamlet');
    expect(onReplay).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes on Escape without changing anything', () => {
    const selectTemplate = vi.fn();
    const onClose = vi.fn();
    const choice = { template: NEON_NOCTURNE, templates: [NEON_NOCTURNE], selectTemplate, plan: null, selectPlan: vi.fn() };
    render(<I18nProvider locale="en"><TemplatePickerDialog choice={choice} onReplay={vi.fn()} onClose={onClose} /></I18nProvider>);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(selectTemplate).not.toHaveBeenCalled();
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { TemplatePickerDialog } from './TemplatePickerDialog';

afterEach(cleanup);

const OTHER = { ...NEON_NOCTURNE, id: 'other', name: 'Other world' };

describe('TemplatePickerDialog', () => {
  it('selects the picked template, replays the song and closes', () => {
    const selectTemplate = vi.fn();
    const onReplay = vi.fn();
    const onClose = vi.fn();
    const choice = { template: NEON_NOCTURNE, templates: [NEON_NOCTURNE, OTHER], selectTemplate };
    render(<TemplatePickerDialog choice={choice} onReplay={onReplay} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /Other world/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply and play again' }));
    expect(selectTemplate).toHaveBeenCalledWith('other');
    expect(onReplay).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes on Escape without changing anything', () => {
    const selectTemplate = vi.fn();
    const onClose = vi.fn();
    const choice = { template: NEON_NOCTURNE, templates: [NEON_NOCTURNE], selectTemplate };
    render(<TemplatePickerDialog choice={choice} onReplay={vi.fn()} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(selectTemplate).not.toHaveBeenCalled();
  });
});

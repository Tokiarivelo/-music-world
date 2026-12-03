import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { Timeline } from './Timeline';

afterEach(cleanup);

const props = {
  time: 12,
  duration: 60,
  sections: [
    { start: 0, end: 30, label: 'verse' as const },
    { start: 30, end: 60, label: 'chorus' as const },
  ],
  energy: [
    { time: 0, value: 0.2 },
    { time: 30, value: 0.9 },
  ],
  chords: [{ time: 40, duration: 4, label: 'Am' }],
};

describe('Timeline', () => {
  it('seeks with the range input and speaks the position', () => {
    const onSeek = vi.fn();
    render(
      <I18nProvider locale="en">
        <Timeline {...props} onSeek={onSeek} />
      </I18nProvider>,
    );
    const slider = screen.getByRole('slider', { name: 'Song position' });
    expect(slider.getAttribute('aria-valuetext')).toBe('0:12 of 1:00');
    fireEvent.change(slider, { target: { value: '33' } });
    expect(onSeek).toHaveBeenCalledWith(33);
  });

  it('shows time, section and chord under the pointer', () => {
    const { container } = render(
      <I18nProvider locale="en">
        <Timeline {...props} onSeek={() => undefined} />
      </I18nProvider>,
    );
    const lane = container.firstElementChild as HTMLElement;
    lane.getBoundingClientRect = () => ({ left: 0, width: 600, top: 0, height: 32, right: 600, bottom: 32, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerMove(lane, { clientX: 420 });
    expect(screen.getByText('0:42')).toBeTruthy();
    expect(screen.getByText('chorus')).toBeTruthy();
    expect(screen.getByText('Am')).toBeTruthy();
  });

  it('theme kiro: the ghost is the playhead, with a note trail while it plays', () => {
    const { container, rerender } = render(
      <I18nProvider locale="en">
        <Timeline {...props} onSeek={() => undefined} ghost="listening" />
      </I18nProvider>,
    );
    const head = container.querySelector('[data-ghost-playhead]') as HTMLElement;
    expect(head.style.left).toBe('20%');
    expect(head.querySelector('svg')?.getAttribute('data-mood')).toBe('listening');
    expect(head.textContent).toContain('♫');
    rerender(
      <I18nProvider locale="en">
        <Timeline {...props} onSeek={() => undefined} ghost="asleep" />
      </I18nProvider>,
    );
    expect(container.querySelector('[data-ghost-playhead] svg')?.getAttribute('data-mood')).toBe('asleep');
    expect(container.querySelector('[data-ghost-playhead]')?.textContent).not.toContain('♫');
  });
});

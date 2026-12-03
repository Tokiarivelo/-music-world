import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Ghost } from './Ghost';

afterEach(cleanup);

describe('Ghost', () => {
  it('is decorative and idle by default', () => {
    const { container } = render(<Ghost />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('data-mood')).toBe('idle');
    expect(container.querySelector('.mw-ghost-eyes')).not.toBeNull();
  });

  it('closes its eyes when asleep', () => {
    const { container } = render(<Ghost mood="asleep" size={64} />);
    expect(container.querySelector('.mw-ghost-eyes')).toBeNull();
    expect(container.querySelector('.mw-ghost-z')).not.toBeNull();
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('64');
  });
});

describe('Ghost look and pulse', () => {
  it('turns its eyes toward the pointer and swells with the beat', () => {
    const { container } = render(<Ghost mood="listening" lookAtPointer pulse={1} />);
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 40, right: 40, bottom: 40, x: 0, y: 0, toJSON: () => ({}) });
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 420, clientY: 20 }) as PointerEvent);
    expect(container.querySelector('[data-look]')?.getAttribute('transform')).toMatch(/^translate\(1\.40? /);
    expect(svg.firstElementChild?.getAttribute('transform')).toContain('scale(1.120)');
  });

  it('stays still with "reduce effects"', () => {
    document.documentElement.dataset.reduceEffects = 'true';
    const { container } = render(<Ghost mood="listening" lookAtPointer pulse={1} />);
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 420, clientY: 20 }) as PointerEvent);
    expect(container.querySelector('[data-look]')?.getAttribute('transform')).toBeNull();
    expect(container.querySelector('svg')!.firstElementChild?.getAttribute('transform')).toBeNull();
    delete document.documentElement.dataset.reduceEffects;
  });
});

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

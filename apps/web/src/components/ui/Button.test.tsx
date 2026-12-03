import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { Icon, ICON_NAMES } from './Icon';
import { Skeleton } from './Skeleton';

afterEach(cleanup);

describe('Button', () => {
  it('is a non-submitting button by default and calls onClick', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    const button = screen.getByRole('button', { name: 'Go' });
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is disabled and aria-busy while busy', () => {
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('uses the theme tokens, never a hex colour', () => {
    render(<Button variant="primary">Play</Button>);
    const classes = screen.getByRole('button').className;
    expect(classes).toContain('var(--mw-primary)');
    expect(classes).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});

describe('IconButton', () => {
  it('is named by its label and exposes toggle state', () => {
    render(
      <IconButton label="Shuffle" pressed>
        <Icon name="play" />
      </IconButton>,
    );
    const button = screen.getByRole('button', { name: 'Shuffle' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('title')).toBe('Shuffle');
  });
});

describe('Icon', () => {
  it('is decorative for every name', () => {
    for (const name of ICON_NAMES) {
      const { container, unmount } = render(<Icon name={name} />);
      expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      unmount();
    }
  });
});

describe('Skeleton', () => {
  it('is hidden from assistive technology', () => {
    const { container } = render(<Skeleton className="h-4 w-20" />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});

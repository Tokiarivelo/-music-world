import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GhostGuide } from './GhostGuide';

afterEach(cleanup);

describe('GhostGuide', () => {
  it('renders a decorative ghost icon, message, and optional next-step link', () => {
    const { container } = render(
      <GhostGuide
        message="Boo! Your stage is empty."
        action={{ label: 'Open the demo world', href: '/play/demo' }}
      />,
    );
    expect(screen.getByText('Boo! Your stage is empty.')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Open the demo world' });
    expect(link.getAttribute('href')).toBe('/play/demo');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('uses role="alert" when variant is alert', () => {
    render(<GhostGuide variant="alert" message="Boo! This song hid from us." />);
    expect(screen.getByRole('alert').textContent).toContain('Boo! This song hid from us.');
  });
});

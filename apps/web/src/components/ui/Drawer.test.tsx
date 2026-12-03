import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

afterEach(cleanup);

describe('Drawer', () => {
  it('is a labelled modal dialog that closes on Escape and keeps focus inside', () => {
    const onClose = vi.fn();
    render(
      <Drawer open onClose={onClose} title="Add a song" closeLabel="Close">
        <button type="button">Inside</button>
      </Drawer>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Add a song' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
    const inside = screen.getByRole('button', { name: 'Inside' });
    inside.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps its content mounted but hidden while closed', () => {
    render(
      <Drawer open={false} onClose={() => undefined} title="Add a song" closeLabel="Close">
        <p>Work in progress</p>
      </Drawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Work in progress', { selector: 'p' })).toBeTruthy();
  });
});

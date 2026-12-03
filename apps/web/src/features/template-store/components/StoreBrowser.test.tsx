import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQueue } from '@/features/queue';
import { I18nProvider } from '@/i18n';
import { NEON_NOCTURNE } from '@/templates/default';
import { stored } from '../test-fixtures';
import { StoreBrowser } from './StoreBrowser';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(() => {
  useQueue.setState({ current: null, upNext: [], history: [] });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1024'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const AI = stored({
  id: 'ai-1',
  template: { ...NEON_NOCTURNE, id: 'ai-mock-1-abcdef12', name: 'Glass <b>Night</b>', meta: { generatedBy: { provider: 'mock', model: 'm', promptVersion: 'v' } } },
  thumbnailUrl: '/api/templates/ai-1/thumbnail?v=abc',
});
const FEATURED = stored({ id: 'f-1', featured: true, author: { displayName: 'Music World' }, template: { ...NEON_NOCTURNE, id: 'nn-f', name: 'Neon Nocturne' } });

const grid = () => within(screen.getByRole('list', { name: 'All the worlds shown' }));

const renderStore = (list: Parameters<typeof StoreBrowser>[0]['list'], signedIn = false) =>
  render(
    <I18nProvider locale="en">
      <StoreBrowser signedIn={signedIn} list={list} />
    </I18nProvider>,
  );

describe('StoreBrowser', () => {
  it('lists worlds as text, shows the selected one in the inspector, and pages', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ items: [FEATURED, AI], nextCursor: 'next' })
      .mockResolvedValueOnce({ items: [stored({ id: 'old', template: { ...NEON_NOCTURNE, id: 'old-t', name: 'Old' } })], nextCursor: null });
    renderStore(list);
    const tile = await screen.findByRole('list', { name: 'All the worlds shown' }).then(() => grid().findByRole('button', { name: 'Show Glass <b>Night</b>' })); // text, never HTML
    const inspector = screen.getByRole('complementary', { name: 'Selected world' });
    expect(within(inspector).getByText('Launch template')).toBeTruthy();
    expect(within(inspector).getByRole('link', { name: 'Use this template' }).getAttribute('href')).toBe('/play/demo?template=f-1');
    fireEvent.click(tile);
    expect(within(inspector).getByText('AI-generated (mock)')).toBeTruthy();
    expect(within(inspector).getByRole('img', { name: 'Preview of Glass <b>Night</b>' }).getAttribute('src')).toBe('/api/templates/ai-1/thumbnail?v=abc');
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByRole('list', { name: 'All the worlds shown' }).then(() => grid().findByRole('button', { name: 'Show Old' }));
    expect(list).toHaveBeenLastCalledWith('next', 24);
  });

  it('filters by category and search, and applies a world to the current song', async () => {
    useQueue.setState({ current: { id: 'p1', title: 'Daft Punk - One More Time.mp3', templateRef: null, planRef: 'hamlet' } });
    renderStore(vi.fn(async () => ({ items: [FEATURED, AI], nextCursor: null })));
    await screen.findByRole('list', { name: 'All the worlds shown' }).then(() => grid().findByRole('button', { name: 'Show Neon Nocturne' }));
    fireEvent.click(screen.getByRole('button', { name: /Made by AI/ }));
    expect(grid().queryByRole('button', { name: 'Show Neon Nocturne' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /All worlds/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search worlds' }), { target: { value: 'glass' } });
    await waitFor(() => expect(grid().queryByRole('button', { name: 'Show Neon Nocturne' })).toBeNull());
    const inspector = screen.getByRole('complementary', { name: 'Selected world' });
    expect(within(inspector).getByRole('link', { name: 'Apply to “One More Time”' }).getAttribute('href')).toBe('/play/p1?template=ai-1&plan=hamlet');
  });

  it('shows an empty store with the editor link', async () => {
    renderStore(vi.fn(async () => ({ items: [], nextCursor: null })));
    expect(await screen.findByText('No worlds have materialized here yet. Open the template editor to craft the first one!')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open template editor' }).getAttribute('href')).toBe('/editor');
  });
});

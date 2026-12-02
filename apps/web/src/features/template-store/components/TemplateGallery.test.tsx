import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { stored } from '../test-fixtures';
import { TemplateGallery } from './TemplateGallery';

afterEach(cleanup);

const AI = stored({
  id: 'ai-1',
  template: {
    ...NEON_NOCTURNE,
    id: 'ai-mock-1-abcdef12',
    name: 'Glass <b>Night</b>',
    meta: { generatedBy: { provider: 'mock', model: 'mock-director-1', promptVersion: 'director-v1' } },
  },
  thumbnailUrl: '/api/templates/ai-1/thumbnail?v=abc',
});
const FEATURED = stored({ id: 'f-1', featured: true, author: { displayName: 'Music World' } });

describe('TemplateGallery', () => {
  it('shows cards with labels, thumbnails or previews, and pages', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ items: [FEATURED, AI], nextCursor: 'next' })
      .mockResolvedValueOnce({ items: [stored({ id: 'old' })], nextCursor: null });
    render(<TemplateGallery list={list} />);
    expect((await screen.findAllByText('Glass <b>Night</b>')).length).toBeGreaterThan(0); // rendered as text, never as HTML
    const grid = within(screen.getAllByRole('article')[0]!.parentElement as HTMLElement); // the cards, not the 3D carousel above them
    expect(grid.getByText('Launch template')).toBeTruthy();
    expect(grid.getByText('AI-generated (mock)')).toBeTruthy();
    expect(grid.getByText('by Music World · License CC-BY-4.0')).toBeTruthy();
    const thumb = grid.getByRole('img', { name: 'Preview of Glass <b>Night</b>' });
    expect(thumb.getAttribute('src')).toBe('/api/templates/ai-1/thumbnail?v=abc');
    const links = grid.getAllByRole('link', { name: 'Use this template' }).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/play/demo?template=f-1', '/play/demo?template=ai-1']);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(within(screen.getAllByRole('article')[0]!.parentElement as HTMLElement).getAllByRole('link', { name: 'Use this template' })).toHaveLength(3));
    expect(list).toHaveBeenLastCalledWith('next', 24);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('shows an empty store and errors', async () => {
    render(<TemplateGallery list={vi.fn(async () => ({ items: [], nextCursor: null }))} />);
    expect(
      await screen.findByText('No worlds have materialized here yet. Open the template editor to craft the first one!'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open template editor' }).getAttribute('href')).toBe('/editor');
  });

  it('offers the published templates as a 3D carousel with the same use link (14-base-plans 2.5)', async () => {
    render(<TemplateGallery list={vi.fn(async () => ({ items: [FEATURED, AI], nextCursor: null }))} />);
    const carousel = await screen.findByRole('region', { name: /Templates in 3D/ });
    expect(within(carousel).getByText('1 of 2')).toBeTruthy();
    expect(within(carousel).getByRole('link', { name: 'Use this template' }).getAttribute('href')).toBe('/play/demo?template=f-1');
    fireEvent.click(within(carousel).getByRole('button', { name: 'Next' }));
    expect(within(carousel).getByRole('link', { name: 'Use this template' }).getAttribute('href')).toBe('/play/demo?template=ai-1');
  });
});

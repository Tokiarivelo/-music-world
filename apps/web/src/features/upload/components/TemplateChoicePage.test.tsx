import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stored } from '@/features/template-store/test-fixtures';
import { TemplateChoicePage } from './TemplateChoicePage';

const push = vi.fn();
const add = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/playlist', () => ({
  usePlaylist: () => ({ ready: true, entries: [
      { id: 'p1', title: 'My song' },
      { id: 'p2', title: 'Other song', key: 'A minor', tempoBpm: 90, durationSec: 61 },
      { id: 'demo', title: 'Demo' },
    ], add }),
}));
vi.mock('@/features/player', () => ({
  getProjectAnalysis: () => Promise.resolve({ durationSec: 125, tempoBpm: 120.4, key: 'C major' }),
}));
vi.mock('@/features/template-store', async () => {
  const real = await vi.importActual<typeof import('@/features/template-store/components/TemplateThumbnail')>(
    '@/features/template-store/components/TemplateThumbnail',
  );
  return {
    TemplateThumbnail: real.TemplateThumbnail,
    useGallery: () => ({
      status: 'ready',
      errorKey: null,
      hasMore: false,
      loadMore: vi.fn(),
      items: [stored({ id: 'store-1', template: { ...stored().template, name: 'Ghost Town' }, thumbnailUrl: '/api/templates/store-1/thumbnail' })],
    }),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TemplateChoicePage', () => {
  it('shows the kept song metadata and the two carousels: worlds and ground plans', async () => {
    render(<TemplateChoicePage projectId="p1" />);
    expect(await screen.findByText(/C major · 120 BPM · 2:05/)).toBeTruthy();
    expect(screen.getAllByText('My song').length).toBeGreaterThan(0);
    const worlds = screen.getByRole('region', { name: /Worlds/ });
    expect(within(worlds).getAllByText('Neon Nocturne (default)').length).toBeGreaterThan(0);
    expect(within(worlds).getByRole('list', { name: /All/ })).toBeTruthy();
    expect(within(worlds).getByText('1 of 2')).toBeTruthy();
    expect(screen.getByRole('region', { name: /Ground plans/ })).toBeTruthy();
    await waitFor(() => expect(add).toHaveBeenCalledWith('p1', 'My song', { durationSec: 125, key: 'C major', tempoBpm: 120.4 }));
  });

  it('lists the analysed songs on the left and switches song with a link', () => {
    render(<TemplateChoicePage projectId="p1" />);
    const other = screen.getByRole('link', { name: /Other song/ });
    expect(other.getAttribute('href')).toBe('/choose/p2');
    expect(screen.getByText('A minor · 90 BPM · 1:01')).toBeTruthy();
    expect(screen.getByRole('link', { name: /My song/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: /Demo/ })).toBeNull();
  });

  it('plays with the default world, or the chosen world, each with its own plan unless one is picked', async () => {
    render(<TemplateChoicePage projectId="p1" />);
    const play = await screen.findByRole('button', { name: 'Play in 3D' });
    await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(play);
    expect(push).toHaveBeenLastCalledWith('/play/p1');
    fireEvent.click(within(screen.getByRole('region', { name: /Worlds/ })).getByRole('button', { name: 'Next' }));
    fireEvent.click(play);
    expect(push).toHaveBeenLastCalledWith('/play/p1?template=store-1');
    expect(add).toHaveBeenLastCalledWith('p1', 'My song', { templateRef: 'store-1', planRef: null });
    fireEvent.click(within(screen.getByRole('region', { name: /Ground plans/ })).getByRole('button', { name: 'Show Citadel' }));
    fireEvent.click(play);
    expect(push).toHaveBeenLastCalledWith('/play/p1?template=store-1&plan=citadel');
    expect(add).toHaveBeenLastCalledWith('p1', 'My song', { templateRef: 'store-1', planRef: 'citadel' });
    fireEvent.click(within(screen.getByRole('region', { name: /Ground plans/ })).getByRole('button', { name: 'Show The world\'s own plan' }));
    fireEvent.click(play);
    expect(push).toHaveBeenLastCalledWith('/play/p1?template=store-1');
  });

  it('compact (Add song drawer): no song list, play calls onPlay then opens the world', async () => {
    const onPlay = vi.fn();
    render(<TemplateChoicePage projectId="p1" compact onPlay={onPlay} />);
    expect(screen.queryByRole('link', { name: /Other song/ })).toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    await screen.findByText(/C major · 120 BPM · 2:05/);
    fireEvent.click(screen.getByRole('button', { name: /Play|Build|Create/ }));
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/play/p1');
  });
});

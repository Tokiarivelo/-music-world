import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../lib/fake-audio-context';
import type { PlayerContext } from '../hooks/use-song-player';
import { PlayerProvider, usePlayerSource, useSharedPlayer, type PlayerSource } from './PlayerProvider';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

class FakePlayerContext extends FakeAudioContext implements PlayerContext {
  closed = false;
  async resume() {}
  async close() {
    this.closed = true;
  }
}

const source = (id: string, duration: number): PlayerSource => ({
  id,
  title: id,
  templateRef: null,
  planRef: null,
  loadBuffer: async () => ({ duration }),
});

describe('PlayerProvider (ui-redesign U3)', () => {
  it('keeps the song playing after the play page is gone, and swaps it for the next page', async () => {
    const ctx = new FakePlayerContext();
    const songs = { a: source('a', 30), b: source('b', 50) };
    const seen: { shared?: ReturnType<typeof useSharedPlayer>; page?: ReturnType<typeof usePlayerSource> } = {};

    function Page({ id }: { id: 'a' | 'b' }) {
      seen.page = usePlayerSource(songs[id]);
      return null;
    }
    function Shared() {
      seen.shared = useSharedPlayer();
      return null;
    }
    let show: (page: 'a' | 'b' | null) => void = () => undefined;
    function App() {
      const [page, setPage] = useState<'a' | 'b' | null>('a');
      show = setPage;
      return (
        <PlayerProvider createContext={() => ctx}>
          {page && <Page id={page} />}
          <Shared />
        </PlayerProvider>
      );
    }
    render(<App />);
    await waitFor(() => expect(seen.page?.ready).toBe(true));
    act(() => seen.page!.toggle());
    expect(seen.shared?.source?.id).toBe('a');

    act(() => show(null));
    ctx.advance(3);
    expect(seen.shared!.player.clock.isPlaying()).toBe(true);
    expect(seen.shared!.player.clock.now()).toBeCloseTo(3, 6);

    act(() => show('b'));
    // Until the shared player holds b, the page sees an idle player (no play of a is counted for b).
    expect(seen.page?.run).toBe(0);
    await waitFor(() => expect(seen.page?.duration).toBe(50));
    expect(seen.shared?.source?.id).toBe('b');
    expect(seen.page?.playing).toBe(false);
    expect(ctx.closed).toBe(false);
  });

  it('fails loudly without the provider', () => {
    const wrapper = ({ children }: { children: ReactNode }) => <>{children}</>;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => usePlayerSource(source('a', 1)), { wrapper })).toThrow(/PlayerProvider/);
  });
});

import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FakeAudioContext } from "../lib/fake-audio-context";
import { useSongPlayer, type PlayerContext } from "./use-song-player";

class FakePlayerContext extends FakeAudioContext implements PlayerContext {
  resumed = 0;
  closed = false;
  async resume() {
    this.resumed++;
  }
  async close() {
    this.closed = true;
  }
}

function setup() {
  const ctx = new FakePlayerContext();
  const deps = {
    createContext: () => ctx,
    loadBuffer: async () => ({ duration: 24 }),
  };
  const hook = renderHook(() => useSongPlayer(deps));
  return { ctx, hook };
}

describe("useSongPlayer (task 5, requirement 5.2)", () => {
  it("exposes a stable clock that reads 0 until the song is ready", async () => {
    const { hook } = setup();
    const clock = hook.result.current.clock;
    expect(clock.now()).toBe(0);
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.clock).toBe(clock);
    expect(hook.result.current.duration).toBe(24);
  });

  it("plays, pauses and seeks exactly on the audio clock", async () => {
    const { ctx, hook } = setup();
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    const { clock } = hook.result.current;
    act(() => hook.result.current.toggle());
    expect(hook.result.current.playing).toBe(true);
    expect(ctx.resumed).toBe(1);
    ctx.advance(2.5);
    expect(clock.now()).toBeCloseTo(2.5, 12);
    act(() => hook.result.current.toggle());
    ctx.advance(10);
    expect(clock.now()).toBeCloseTo(2.5, 12); // paused: the world freezes
    act(() => hook.result.current.seek(12.25));
    expect(clock.now()).toBe(12.25);
    act(() => hook.result.current.seekBy(-5));
    expect(clock.now()).toBeCloseTo(7.25, 12);
    act(() => hook.result.current.seekBy(-50));
    expect(clock.now()).toBe(0);
  });

  it("closes the audio context on unmount", async () => {
    const { ctx, hook } = setup();
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    hook.unmount();
    expect(ctx.closed).toBe(true);
  });

  it("stops the audio when the page is left while playing (I1 requirement 3)", async () => {
    const { clock, ctx, hook } = (() => {
      const r = setup();
      return { ...r, clock: () => r.hook.result.current.clock };
    })();
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    const c = clock();
    act(() => hook.result.current.toggle());
    expect(c.isPlaying()).toBe(true);
    hook.unmount();
    expect(c.isPlaying()).toBe(false);
    expect(ctx.closed).toBe(true);
  });

  it("counts a new run on Play from the start or after the end, not on resume", async () => {
    const { ctx, hook } = setup();
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.run).toBe(0);
    act(() => hook.result.current.toggle()); // first Play
    expect(hook.result.current.run).toBe(1);
    ctx.advance(5);
    act(() => hook.result.current.toggle()); // pause
    act(() => hook.result.current.toggle()); // resume at 5 s: same run
    expect(hook.result.current.run).toBe(1);
    ctx.advance(30); // the song (24 s) ends
    act(() => hook.result.current.toggle()); // Play after the end
    expect(hook.result.current.run).toBe(2);
  });
});

describe("useSongPlayer song change and volume (ui-redesign U3)", () => {
  it("swaps the song in the same audio context, keeps the clock, resets the run and keeps the volume", async () => {
    const ctx = new FakePlayerContext();
    let created = 0;
    const hook = renderHook(
      ({ key, duration }: { key: string; duration: number }) =>
        useSongPlayer({
          createContext: () => {
            created++;
            return ctx;
          },
          loadBuffer: async () => ({ duration }),
          sourceKey: key,
        }),
      { initialProps: { key: "a", duration: 24 } },
    );
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    const clock = hook.result.current.clock;
    act(() => hook.result.current.setVolume?.(0.5));
    act(() => hook.result.current.toggle());
    expect(hook.result.current.run).toBe(1);
    const firstSource = ctx.sources.at(-1)!;

    hook.rerender({ key: "b", duration: 40 });
    expect(firstSource.stopped).toBe(true);
    await waitFor(() => expect(hook.result.current.duration).toBe(40));
    expect(hook.result.current.run).toBe(0);
    expect(hook.result.current.playing).toBe(false);
    expect(hook.result.current.clock).toBe(clock);
    expect(clock.now()).toBe(0);
    expect(hook.result.current.volume).toBe(0.5);
    expect(created).toBe(1);
    expect(ctx.closed).toBe(false);
  });
});

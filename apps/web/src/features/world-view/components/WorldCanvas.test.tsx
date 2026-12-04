import { cleanup, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const created: {
  dispose: ReturnType<typeof vi.fn>;
  setZoneHighlight: ReturnType<typeof vi.fn>;
  showDropMarker: ReturnType<typeof vi.fn>;
  planPointAt: ReturnType<typeof vi.fn>;
}[] = [];
vi.mock("@/xr/world-host", () => ({
  createMusicWorld: vi.fn(async () => {
    const handle = {
      dispose: vi.fn(),
      isVRSupported: async () => false,
      load: vi.fn(),
      setControls: vi.fn(),
      setPaletteOverride: vi.fn(),
      setLightLevel: vi.fn(),
      setHiddenLayers: vi.fn(),
      setLayout: vi.fn(),
      setAuroraSky: vi.fn(),
      setWeather: vi.fn(),
      setSky: vi.fn(),
      setDome: vi.fn(),
      setEditMode: vi.fn(),
      setEdits: vi.fn(),
      setScore: vi.fn(),
      onNoteEvent: () => () => undefined,
      editCommand: vi.fn(),
      activity: vi.fn(() => null),
      onSessionChange: () => () => undefined,
      onNavigationChange: () => () => undefined,
      setCameraMode: vi.fn(),
      setViewPreset: vi.fn(),
      resetView: vi.fn(),
      setZoneHighlight: vi.fn(),
      showDropMarker: vi.fn(),
      planPointAt: vi.fn(() => ({ x: 12.5, z: -200 })),
    };
    created.push(handle);
    return handle;
  }),
}));

// The keep-alive has its own tests (`xr/world-keepalive.test.ts`): here a left page destroys its world at once.
vi.mock("@/xr/world-keepalive", async () => {
  const host = await import("@/xr/world-host");
  return {
    acquireWorld: (container: HTMLDivElement) => host.createMusicWorld(container),
    releaseWorld: (handle: { dispose(): void }) => handle.dispose(),
  };
});

import { createMusicWorld } from "@/xr/world-host";
import WorldCanvas from "./WorldCanvas";

afterEach(() => {
  cleanup();
  created.length = 0;
  vi.mocked(createMusicWorld).mockClear();
});

describe("WorldCanvas lifecycle (I1 requirement 3)", () => {
  it("disposes the world on unmount, also when unmounted before it was created", async () => {
    const first = render(<WorldCanvas />);
    await waitFor(() => expect(created).toHaveLength(1));
    first.unmount();
    first.unmount();
    expect(created[0]?.dispose).toHaveBeenCalledTimes(1);

    const early = render(<WorldCanvas />);
    early.unmount(); // leaves the page before createMusicWorld resolved
    await waitFor(() => expect(created).toHaveLength(2));
    await waitFor(() => expect(created[1]?.dispose).toHaveBeenCalledTimes(1));
  });

  it("creates exactly one world per mount", async () => {
    const view = render(<WorldCanvas />);
    await waitFor(() => expect(created).toHaveLength(1));
    view.unmount();
    render(<WorldCanvas />);
    await waitFor(() => expect(created).toHaveLength(2));
    expect(createMusicWorld).toHaveBeenCalledTimes(2);
    expect(created[0]?.dispose).toHaveBeenCalledTimes(1);
    expect(created[1]?.dispose).not.toHaveBeenCalled();
  });
});

/** A drag event carrying `types` and a payload (jsdom has no DataTransfer). */
function dragEvent(kind: "dragOver" | "drop" | "dragLeave", target: Element, payload: string | null) {
  const dataTransfer = {
    types: payload === null ? ["text/plain"] : ["application/x-mw-object"],
    getData: (type: string) => (type === "application/x-mw-object" ? (payload ?? "") : ""),
    dropEffect: "none",
  };
  const event = createEvent[kind](target);
  Object.defineProperties(event, { dataTransfer: { value: dataTransfer }, clientX: { value: 40 }, clientY: { value: 50 } });
  fireEvent(target, event);
  return event;
}

describe("WorldCanvas object drop", () => {
  it("shows the marker on dragover, and drops at plate metres clamped to +-64", async () => {
    const onObjectDrop = vi.fn();
    render(<WorldCanvas onObjectDrop={onObjectDrop} />);
    await waitFor(() => expect(created).toHaveLength(1));
    const canvas = screen.getByRole("img");
    const over = dragEvent("dragOver", canvas, '{"kind":"tree"}');
    expect(over.defaultPrevented).toBe(true);
    expect(created[0]!.showDropMarker).toHaveBeenLastCalledWith({ x: 40, y: 50 });
    dragEvent("drop", canvas, '{"kind":"tree"}');
    expect(created[0]!.showDropMarker).toHaveBeenLastCalledWith(null);
    expect(onObjectDrop).toHaveBeenCalledExactlyOnceWith({ kind: "tree", x: 12.5, z: -64 });
  });

  it("ignores other payloads, and accepts nothing without onObjectDrop", async () => {
    const onObjectDrop = vi.fn();
    render(<WorldCanvas onObjectDrop={onObjectDrop} />);
    await waitFor(() => expect(created).toHaveLength(1));
    const canvas = screen.getByRole("img");
    expect(dragEvent("dragOver", canvas, null).defaultPrevented).toBe(false);
    dragEvent("drop", canvas, "not json");
    dragEvent("drop", canvas, '{"kind":7}');
    expect(onObjectDrop).not.toHaveBeenCalled();
    cleanup();
    created.length = 0;
    render(<WorldCanvas />);
    await waitFor(() => expect(created).toHaveLength(1));
    expect(dragEvent("dragOver", screen.getByRole("img"), '{"kind":"tree"}').defaultPrevented).toBe(false);
  });
});

describe("WorldCanvas zone highlight", () => {
  const zone = { xMin: -1, xMax: 0, zMin: -1, zMax: 1, color: "#22d3ee" };

  it("draws the zone, redraws it by value, and removes it on null and on unmount", async () => {
    const view = render(<WorldCanvas highlightZone={zone} />);
    await waitFor(() => expect(created).toHaveLength(1));
    const handle = created[0]!;
    await waitFor(() => expect(handle.setZoneHighlight).toHaveBeenLastCalledWith(zone));
    const calls = handle.setZoneHighlight.mock.calls.length;
    view.rerender(<WorldCanvas highlightZone={{ ...zone }} />);
    expect(handle.setZoneHighlight.mock.calls.length).toBe(calls);
    view.rerender(<WorldCanvas highlightZone={null} />);
    expect(handle.setZoneHighlight).toHaveBeenLastCalledWith(null);
    view.rerender(<WorldCanvas highlightZone={zone} />);
    expect(handle.setZoneHighlight).toHaveBeenLastCalledWith(zone);
    view.unmount();
    expect(handle.setZoneHighlight).toHaveBeenLastCalledWith(null);
  });
});

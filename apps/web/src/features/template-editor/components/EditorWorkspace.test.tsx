import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveMapDraft } from '@/features/map-creator';
import { OBJECT_DRAG_TYPE } from '@/features/world-view';
import { NEON_NOCTURNE } from '@/templates/default';
import { EditorShell } from './EditorShell';

const player = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
const nav = vi.hoisted(() => ({ replace: vi.fn() }));
const session = vi.hoisted(() => ({ user: null as null | { id: string; displayName: string } }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: nav.replace, push: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/features/player', () => ({
  PreviewPlayback: (props: Record<string, unknown>) => {
    player.props = props;
    return null;
  },
}));
vi.mock('@/features/auth', () => ({
  AUTH_ROUTES: { signIn: '/sign-in', afterSignIn: '/templates' },
  useSession: () => ({ status: 'ready', user: session.user, signOut: () => undefined }),
}));
vi.mock('@/features/template-store', () => ({
  getStoreTemplate: vi.fn(async () => Promise.reject(new Error('404'))),
  createStoreTemplate: vi.fn(),
  updateStoreTemplate: vi.fn(),
  publishStoreTemplate: vi.fn(),
  uploadThumbnail: vi.fn(),
  renderThumbnail: vi.fn(),
}));

beforeEach(() => {
  session.user = null;
  player.props = {};
});
afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  window.localStorage.clear();
  nav.replace.mockReset();
});

async function open(props: { from?: string | null; open?: string | null; projectId?: string | null } = {}) {
  render(<EditorShell from={props.from ?? null} open={props.open ?? null} projectId={props.projectId ?? null} />);
  await screen.findByLabelText('Template name');
}

const dropOf = (kind: string, x: number, y: number) => ({
  clientX: x,
  clientY: y,
  dataTransfer: { types: [OBJECT_DRAG_TYPE], getData: (type: string) => (type === OBJECT_DRAG_TYPE ? JSON.stringify({ kind }) : ''), dropEffect: 'none' },
});

function planCanvas(): HTMLCanvasElement {
  const canvas = screen.getByRole('application');
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 640, right: 640, bottom: 640, x: 0, y: 0, toJSON: () => ({}) });
  return canvas as HTMLCanvasElement;
}

describe('editor workspace: stage', () => {
  it('shows the 3D world with Explore and Walk only, and switches to the 2D plan', async () => {
    await open();
    expect(player.props.navModes).toEqual(['explore', 'walk']);
    expect(typeof player.props.onObjectDrop).toBe('function');
    expect(screen.queryByRole('application')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '2D plan' }));
    expect(screen.getByRole('application')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '3D world' }));
    expect(screen.queryByRole('application')).toBeNull();
  });

  it('places the dropped object, with the chosen appear mode, from the 3D world', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Map' }));
    fireEvent.click(screen.getByRole('radio', { name: 'With the notes' }));
    const onDrop = player.props.onObjectDrop as (d: { kind: string; x: number; z: number }) => void;
    act(() => onDrop({ kind: 'tree', x: 4, z: -3 })); // the world calls this outside of React's event system
    expect(await screen.findByText('Object o1')).toBeTruthy();
    expect(screen.getByText(/4\.0, -3\.0 · notes/)).toBeTruthy();
    const group = screen.getAllByRole('radiogroup', { name: 'Appears' });
    expect(within(group[group.length - 1]!).getByRole('radio', { name: 'With the notes' }).getAttribute('aria-checked')).toBe('true');
  });

  it('places a card dropped on the 2D plan and selects it, and undoes it', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Map' }));
    fireEvent.click(screen.getByRole('radio', { name: '2D plan' }));
    fireEvent.drop(planCanvas(), dropOf('bush', 320, 320));
    expect(await screen.findByText('Object o1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Nothing placed yet')).toBeTruthy();
  });

  it('"Place on the world" opens the plan with the place tool for that object', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Objects' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Place .* on the world$/ })[0]!);
    expect(screen.getByRole('application')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Map' }));
    expect(screen.getByRole('radio', { name: 'Place' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('editor workspace: panel, zones, song', () => {
  it('hides the side panel from the header, keeps it across a reload, and exposes aria-expanded', async () => {
    await open();
    const toggle = screen.getByRole('button', { name: 'Hide panel' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('editor-panel');
    fireEvent.click(toggle);
    expect(window.localStorage.getItem('mw.editor.panel')).toBe('0');
    cleanup();
    await open();
    expect(screen.getByRole('button', { name: 'Show panel' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('outlines the zone of a card on the world while the pointer is on it', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Music' }));
    if (screen.queryAllByRole('button', { name: /^Remove zone/ }).length === 0) fireEvent.click(screen.getAllByRole('button', { name: 'Add a zone' })[0]!);
    const cards = screen.getAllByRole('listitem').filter((li) => li.getAttribute('aria-label') !== null); // the zone cards
    expect(cards.length).toBeGreaterThan(0);
    expect(player.props.highlightZone ?? null).toBeNull();
    fireEvent.mouseEnter(cards[0]!);
    await waitFor(() => expect(player.props.highlightZone).toMatchObject({ color: expect.stringContaining('hsl') }));
    fireEvent.mouseLeave(cards[0]!);
    await waitFor(() => expect(player.props.highlightZone ?? null).toBeNull());
  });

  it('offers only the demo song (and import) when signed out, and follows a chosen project in the URL', async () => {
    await open({ projectId: '0190-abc' });
    const picker = screen.getByLabelText('Song') as HTMLSelectElement;
    expect(picker.value).toBe('0190-abc');
    expect(player.props.projectId).toBe('0190-abc');
    fireEvent.change(picker, { target: { value: '' } });
    expect(nav.replace).toHaveBeenCalledWith('/editor', { scroll: false });
    expect(player.props.projectId).toBeNull();
  });
});

describe('editor workspace: browser draft and reopening', () => {
  it('restores the document kept in this browser and lets the user start over', async () => {
    saveMapDraft({ ...NEON_NOCTURNE, id: 'kept', name: 'Kept in browser' }, null);
    await open();
    expect((screen.getByLabelText('Template name') as HTMLInputElement).value).toBe('Kept in browser');
    expect(screen.getByText('Draft restored from this browser.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await waitFor(() => expect((screen.getByLabelText('Template name') as HTMLInputElement).value).toBe('Neon Nocturne (copy)'));
  });

  it('keeps a template that was asked for over the browser draft', async () => {
    saveMapDraft({ ...NEON_NOCTURNE, id: 'kept', name: 'Kept in browser' }, null);
    await open({ from: 'neon-nocturne' });
    expect((screen.getByLabelText('Template name') as HTMLInputElement).value).toBe('Neon Nocturne (copy)');
  });
});

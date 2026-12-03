import type { PlanId } from '@/engine/base-plan';

/** A song in the queue: enough to open its play route (see `playPath`). */
export interface QueueItem {
  readonly id: string;
  readonly title: string;
  readonly templateRef: string | null;
  readonly planRef: PlanId | null;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface QueueState {
  readonly current: QueueItem | null;
  readonly upNext: readonly QueueItem[];
  readonly history: readonly QueueItem[];
  readonly shuffle: boolean;
  readonly repeat: RepeatMode;
}

export const EMPTY_QUEUE: QueueState = { current: null, upNext: [], history: [], shuffle: false, repeat: 'off' };
export const QUEUE_MAX = 200;

const without = (list: readonly QueueItem[], id: string): QueueItem[] => list.filter((i) => i.id !== id);

/** Picks an index in `[0, n)`; injected so the model stays pure and testable. */
export type Pick = (n: number) => number;

/** The song that is now playing. The previous one goes to the history; the song leaves the up-next list. */
export function setCurrent(state: QueueState, item: QueueItem): QueueState {
  if (state.current?.id === item.id) return { ...state, current: item };
  const history = state.current ? [...without(state.history, state.current.id), state.current] : state.history;
  return { ...state, current: item, upNext: without(state.upNext, item.id), history: without(history, item.id).slice(-QUEUE_MAX) };
}

/** "Play next": the song goes first in the up-next list (moved there if it was already queued). */
export function playNext(state: QueueState, item: QueueItem): QueueState {
  if (state.current?.id === item.id) return state;
  return { ...state, upNext: [item, ...without(state.upNext, item.id)].slice(0, QUEUE_MAX), history: without(state.history, item.id) };
}

/** "Add to queue": the song goes last, unless it is already queued or playing. */
export function enqueue(state: QueueState, item: QueueItem): QueueState {
  if (state.current?.id === item.id || state.upNext.some((i) => i.id === item.id)) return state;
  return { ...state, upNext: [...state.upNext, item].slice(0, QUEUE_MAX), history: without(state.history, item.id) };
}

export function removeFromQueue(state: QueueState, id: string): QueueState {
  return { ...state, upNext: without(state.upNext, id), history: without(state.history, id) };
}

export const setShuffle = (state: QueueState, shuffle: boolean): QueueState => ({ ...state, shuffle });
export const setRepeat = (state: QueueState, repeat: RepeatMode): QueueState => ({ ...state, repeat });

/** The song after the current one. `repeat: one` keeps it, `all` starts the list again, `off` ends. */
export function advance(state: QueueState, pick: Pick): { state: QueueState; item: QueueItem | null } {
  if (state.repeat === 'one' && state.current) return { state, item: state.current };
  let pool = state.upNext;
  let history = state.history;
  if (pool.length === 0 && state.repeat === 'all') {
    pool = history;
    history = [];
  }
  if (pool.length === 0) return { state, item: null };
  const index = state.shuffle ? Math.min(pool.length - 1, Math.max(0, pick(pool.length))) : 0;
  const item = pool[index]!;
  const rest = pool.filter((_, i) => i !== index);
  const trail = state.current ? [...history, state.current] : history;
  return { state: { ...state, current: item, upNext: rest, history: trail.slice(-QUEUE_MAX) }, item };
}

/** The song before the current one (the one played last); null when there is none (the caller restarts the song). */
export function back(state: QueueState): { state: QueueState; item: QueueItem | null } {
  const item = state.history[state.history.length - 1];
  if (!item) return { state, item: null };
  const upNext = state.current ? [state.current, ...state.upNext] : state.upNext;
  return { state: { ...state, current: item, history: state.history.slice(0, -1), upNext }, item };
}

/** Every song the queue knows, each once: used to check that no move loses or duplicates one. */
export const queueIds = (state: QueueState): string[] => [
  ...state.history.map((i) => i.id),
  ...(state.current ? [state.current.id] : []),
  ...state.upNext.map((i) => i.id),
];

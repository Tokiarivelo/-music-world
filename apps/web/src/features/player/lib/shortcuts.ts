export type ShortcutAction =
  | 'toggle'
  | 'seekBack'
  | 'seekForward'
  | 'seekBackLong'
  | 'seekForwardLong'
  | 'mute'
  | 'fullscreen'
  | 'next'
  | 'previous'
  | 'lyrics'
  | 'help'
  | 'volumeUp'
  | 'volumeDown'
  | 'queue';

export interface KeyInfo {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

export interface TargetInfo {
  tag: string;
  /** `type` of an input (a range slider keeps the arrow keys global). */
  inputType?: string;
  editable?: boolean;
}

const TEXT_FIELDS = new Set(['TEXTAREA', 'SELECT']);

/** What the key press landed on, from the event target. */
export function targetInfo(target: EventTarget | null): TargetInfo {
  const el = typeof HTMLElement !== 'undefined' && target instanceof HTMLElement ? target : null;
  return {
    tag: el?.tagName ?? 'BODY',
    inputType: typeof HTMLInputElement !== 'undefined' && el instanceof HTMLInputElement ? el.type : undefined,
    editable: el?.isContentEditable === true,
  };
}

/** Which player command a key press means, or null. Letters are `Shift+N` / `Shift+P` for the queue, as `N` is the explore view; `L` lyrics, `Shift+Q` queue (`Q` alone is a walk key). */
export function actionForKey(e: KeyInfo, target: TargetInfo): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (target.editable || TEXT_FIELDS.has(target.tag)) return null;
  const textInput = target.tag === 'INPUT' && target.inputType !== 'range' && target.inputType !== 'checkbox' && target.inputType !== 'radio';
  if (textInput) return null;
  const onControl = target.tag === 'INPUT' || target.tag === 'BUTTON';
  if (e.key === '?' && !e.repeat) return 'help'; // `?` means nothing to a button or a slider
  if (e.key === 'ArrowLeft') return e.shiftKey ? 'seekBackLong' : 'seekBack';
  if (e.key === 'ArrowRight') return e.shiftKey ? 'seekForwardLong' : 'seekForward';
  if (e.key === 'ArrowUp' && target.inputType !== 'range') return 'volumeUp';
  if (e.key === 'ArrowDown' && target.inputType !== 'range') return 'volumeDown';
  if (e.repeat || onControl) return null;
  if (e.key === ' ') return 'toggle';
  if (e.shiftKey && e.key === 'N') return 'next';
  if (e.shiftKey && e.key === 'P') return 'previous';
  if (e.shiftKey && e.key === 'Q') return 'queue';
  if (!e.shiftKey && (e.key === 'l' || e.key === 'L')) return 'lyrics';
  if (!e.shiftKey && (e.key === 'm' || e.key === 'M')) return 'mute';
  if (!e.shiftKey && (e.key === 'f' || e.key === 'F')) return 'fullscreen';
  return null;
}

/** The keys listed by the help sheet, in reading order (`labelKey` is in the `player` namespace). */
export const SHORTCUT_SHEET: readonly { keys: readonly string[]; labelKey: string }[] = [
  { keys: ['Space'], labelKey: 'keys.toggle' },
  { keys: ['←', '→'], labelKey: 'keys.seek' },
  { keys: ['Shift', '← →'], labelKey: 'keys.seekLong' },
  { keys: ['↑', '↓'], labelKey: 'keys.volume' },
  { keys: ['M'], labelKey: 'keys.mute' },
  { keys: ['Shift', 'N'], labelKey: 'keys.next' },
  { keys: ['Shift', 'P'], labelKey: 'keys.previous' },
  { keys: ['L'], labelKey: 'keys.lyrics' },
  { keys: ['Shift', 'Q'], labelKey: 'keys.queue' },
  { keys: ['F'], labelKey: 'keys.fullscreen' },
  { keys: ['N'], labelKey: 'keys.explore' },
  { keys: ['G'], labelKey: 'keys.walk' },
  { keys: ['?'], labelKey: 'keys.help' },
];

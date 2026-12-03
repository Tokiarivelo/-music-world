export type ShortcutAction =
  | 'toggle'
  | 'seekBack'
  | 'seekForward'
  | 'seekBackLong'
  | 'seekForwardLong'
  | 'mute'
  | 'fullscreen'
  | 'next'
  | 'previous';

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

/** Which player command a key press means, or null. Letters are `Shift+N` / `Shift+P` for the queue, as `N` is the explore view. */
export function actionForKey(e: KeyInfo, target: TargetInfo): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (target.editable || TEXT_FIELDS.has(target.tag)) return null;
  const textInput = target.tag === 'INPUT' && target.inputType !== 'range' && target.inputType !== 'checkbox' && target.inputType !== 'radio';
  if (textInput) return null;
  const onControl = target.tag === 'INPUT' || target.tag === 'BUTTON';
  if (e.key === 'ArrowLeft') return e.shiftKey ? 'seekBackLong' : 'seekBack';
  if (e.key === 'ArrowRight') return e.shiftKey ? 'seekForwardLong' : 'seekForward';
  if (e.repeat || onControl) return null;
  if (e.key === ' ') return 'toggle';
  if (e.shiftKey && e.key === 'N') return 'next';
  if (e.shiftKey && e.key === 'P') return 'previous';
  if (!e.shiftKey && (e.key === 'm' || e.key === 'M')) return 'mute';
  if (!e.shiftKey && (e.key === 'f' || e.key === 'F')) return 'fullscreen';
  return null;
}

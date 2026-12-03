import { describe, expect, it } from 'vitest';
import { actionForKey, type KeyInfo } from './shortcuts';

const key = (k: string, over: Partial<KeyInfo> = {}): KeyInfo => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, ...over });
const body = { tag: 'BODY' };

describe('actionForKey', () => {
  it('maps the player keys on the page', () => {
    expect(actionForKey(key(' '), body)).toBe('toggle');
    expect(actionForKey(key('ArrowLeft'), body)).toBe('seekBack');
    expect(actionForKey(key('ArrowRight', { shiftKey: true }), body)).toBe('seekForwardLong');
    expect(actionForKey(key('m'), body)).toBe('mute');
    expect(actionForKey(key('f'), body)).toBe('fullscreen');
    expect(actionForKey(key('N', { shiftKey: true }), body)).toBe('next');
    expect(actionForKey(key('P', { shiftKey: true }), body)).toBe('previous');
    expect(actionForKey(key('l'), body)).toBe('lyrics');
    expect(actionForKey(key('?', { shiftKey: true }), body)).toBe('help');
    expect(actionForKey(key('ArrowUp'), body)).toBe('volumeUp');
    expect(actionForKey(key('ArrowDown'), { tag: 'INPUT', inputType: 'range' })).toBeNull();
    expect(actionForKey(key('Q', { shiftKey: true }), body)).toBe('queue');
    expect(actionForKey(key('q'), body)).toBeNull();
  });

  it('leaves N alone (explore view) and ignores modified keys', () => {
    expect(actionForKey(key('n'), body)).toBeNull();
    expect(actionForKey(key('m', { ctrlKey: true }), body)).toBeNull();
    expect(actionForKey(key('f', { metaKey: true }), body)).toBeNull();
  });

  it('never acts while typing, but keeps the arrows on the seek slider and buttons', () => {
    expect(actionForKey(key(' '), { tag: 'INPUT', inputType: 'text' })).toBeNull();
    expect(actionForKey(key('ArrowLeft'), { tag: 'INPUT', inputType: 'number' })).toBeNull();
    expect(actionForKey(key('ArrowLeft'), { tag: 'INPUT', inputType: 'range' })).toBe('seekBack');
    expect(actionForKey(key('ArrowRight'), { tag: 'BUTTON' })).toBe('seekForward');
    expect(actionForKey(key(' '), { tag: 'BUTTON' })).toBeNull();
    expect(actionForKey(key('?', { shiftKey: true }), { tag: 'BUTTON' })).toBe('help');
    expect(actionForKey(key('?', { shiftKey: true }), { tag: 'INPUT', inputType: 'text' })).toBeNull();
    expect(actionForKey(key('m'), { tag: 'DIV', editable: true })).toBeNull();
    expect(actionForKey(key('ArrowLeft'), { tag: 'TEXTAREA' })).toBeNull();
  });

  it('does not repeat one-shot commands', () => {
    expect(actionForKey(key(' ', { repeat: true }), body)).toBeNull();
    expect(actionForKey(key('ArrowLeft', { repeat: true }), body)).toBe('seekBack');
  });
});

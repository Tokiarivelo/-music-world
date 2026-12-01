import { describe, expect, it } from 'vitest';
import { BUILDING_VARIANTS } from '@/engine/city';
import { BUILTIN_KINDS } from '../consts/template-editor.consts';
import { EDITABILITY, editabilityOf, notYetEditable } from './editability';

describe('editability table', () => {
  it('maps every builtin kind to a route', () => {
    for (const k of BUILTIN_KINDS) expect(editabilityOf(k), k).not.toBeNull();
  });

  it('maps every building variant and engine patch', () => {
    for (const v of BUILDING_VARIANTS) expect(editabilityOf(`building.${v}`), v).not.toBeNull();
    expect(editabilityOf('patch.coral')).not.toBeNull();
    for (const id of ['scaffold', 'crane', 'signals', 'streets', 'lakes', 'bridges']) expect(editabilityOf(id), id).not.toBeNull();
  });

  it('has unique ids and a known route', () => {
    const ids = EDITABILITY.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of EDITABILITY) expect(['recipe', 'generator', 'model']).toContain(e.route);
  });

  it('lists what is not editable yet', () => {
    expect(notYetEditable().map((e) => e.id)).toContain('spike');
    expect(notYetEditable().every((e) => e.state === 'not-yet')).toBe(true);
  });
});

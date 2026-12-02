import { describe, expect, it } from 'vitest';
import { choiceSearch } from './choice-url';

describe('choiceSearch', () => {
  it('sets the template and the plan and keeps the other parameters', () => {
    expect(choiceSearch('?x=1', 'abc', 'citadel')).toBe('?x=1&template=abc&plan=citadel');
  });
  it('replaces earlier values and drops the plan when null', () => {
    expect(choiceSearch('?template=old&plan=ring', 'abc', null)).toBe('?template=abc');
  });
});

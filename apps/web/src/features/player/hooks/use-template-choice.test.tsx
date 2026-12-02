import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { useTemplateChoice } from './use-template-choice';

const OTHER = { ...NEON_NOCTURNE, id: 'other', name: 'Other', generators: { bridge: null, land: null, roads: null, rail: null, plan: 'hamlet' as const } };

describe('useTemplateChoice: the world and the plan are two choices (14-base-plans 3.1)', () => {
  it('keeps the world own plan until a plan is picked', () => {
    const { result } = renderHook(() => useTemplateChoice([NEON_NOCTURNE, OTHER], 'other'));
    expect(result.current.plan).toBeNull();
    expect(result.current.template.generators?.plan).toBe('hamlet');
  });

  it('a picked plan replaces only the plan, whatever the world', () => {
    const { result } = renderHook(() => useTemplateChoice([NEON_NOCTURNE, OTHER], 'other'));
    act(() => result.current.selectPlan('citadel'));
    expect(result.current.template.id).toBe('other');
    expect(result.current.template.generators?.plan).toBe('citadel');
    act(() => result.current.selectTemplate(NEON_NOCTURNE.id));
    expect(result.current.template.id).toBe(NEON_NOCTURNE.id);
    expect(result.current.template.generators?.plan).toBe('citadel'); // the plan stays while the world changes
    act(() => result.current.selectPlan('ring'));
    expect(result.current.template.generators?.plan ?? null).toBeNull();
    act(() => result.current.selectPlan(null));
    expect(result.current.plan).toBeNull();
  });

  it('starts from the plan asked for in the URL', () => {
    const { result } = renderHook(() => useTemplateChoice([NEON_NOCTURNE, OTHER], 'other', 'bastion'));
    expect(result.current.template.generators?.plan).toBe('bastion');
  });
});

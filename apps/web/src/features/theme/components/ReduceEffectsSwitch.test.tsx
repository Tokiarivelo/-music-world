import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useEffectsPrefs } from '../store/effects.store';
import { EffectsRoot } from './EffectsRoot';
import { ReduceEffectsSwitch } from './ReduceEffectsSwitch';

beforeEach(() => {
  useEffectsPrefs.setState({ reduced: false });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.reduceEffects;
});

describe('Reduce effects', () => {
  it('the switch turns the html flag and useReducedMotion on and off', () => {
    render(
      <I18nProvider locale="en">
        <EffectsRoot />
        <ReduceEffectsSwitch />
      </I18nProvider>,
    );
    const motion = renderHook(() => useReducedMotion());
    const toggle = screen.getByRole('switch', { name: 'Reduce effects' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset.reduceEffects).toBe('true');
    motion.rerender();
    expect(motion.result.current).toBe(true);
    fireEvent.click(toggle);
    expect(document.documentElement.dataset.reduceEffects).toBeUndefined();
  });

  it('follows the system setting too', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    expect(renderHook(() => useReducedMotion()).result.current).toBe(true);
  });
});

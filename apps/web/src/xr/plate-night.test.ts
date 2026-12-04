import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { NEON_NOCTURNE } from '@/templates/default';
import { environmentColors, plateNightColors } from './palette';

const luminance = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const distance = (a: Color, b: Color): number => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

describe('plateNightColors (default look, reference image)', () => {
  const palette = NEON_NOCTURNE.palette;
  const night = plateNightColors(palette);
  const background = new Color(palette.background);

  it('the zenith is the template background, #07051a', () => {
    expect(night.zenith.getHexString()).toBe(background.getHexString());
    expect(`#${night.zenith.getHexString()}`).toBe('#07051a');
  });

  it('the horizon is a faint glow, much closer to the background than the generic violet sky', () => {
    const generic = environmentColors(palette);
    expect(distance(night.horizon, background)).toBeLessThan(distance(generic.horizon, background) / 3);
    expect(luminance(night.horizon)).toBeLessThan(0.02);
    expect(luminance(night.mid)).toBeLessThan(luminance(night.horizon));
  });

  it('the far ground and hills around the plate stay near-black blue, darker than the generic ground', () => {
    const generic = environmentColors(palette);
    expect(luminance(night.ground)).toBeLessThan(luminance(generic.ground));
    expect(luminance(night.ground)).toBeLessThan(0.006);
    expect(night.ground.b).toBeGreaterThan(night.ground.r); // blue, not violet-red
    expect(luminance(night.hillsNear)).toBeLessThan(luminance(generic.hillsNear));
  });
});

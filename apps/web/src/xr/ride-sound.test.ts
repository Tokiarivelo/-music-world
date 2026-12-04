import { describe, expect, it } from 'vitest';
import { RIDE_SOUND_FULL_SPEED, RideSound, rideSoundAt } from './ride-sound';

describe('ride sound (R10)', () => {
  it('is silent when off or standing, grows with speed and stays within 0..1', () => {
    for (const kind of ['rail', 'road', 'water', 'air'] as const) {
      expect(rideSoundAt(kind, 5, false)).toEqual({ rumble: 0, rush: 0 });
      let last = rideSoundAt(kind, 0, true);
      for (let v = 0.1; v < 8; v += 0.1) {
        const l = rideSoundAt(kind, v, true);
        expect(l.rumble).toBeGreaterThanOrEqual(last.rumble);
        expect(l.rush).toBeGreaterThanOrEqual(last.rush);
        expect(l.rumble).toBeLessThanOrEqual(1);
        expect(l.rush).toBeLessThanOrEqual(1);
        last = l;
      }
      expect(rideSoundAt(kind, RIDE_SOUND_FULL_SPEED * 3, true)).toEqual(rideSoundAt(kind, RIDE_SOUND_FULL_SPEED, true));
    }
  });

  it('wheels rumble, wind and water rush', () => {
    expect(rideSoundAt('rail', 2, true).rumble).toBeGreaterThan(rideSoundAt('rail', 2, true).rush);
    expect(rideSoundAt('air', 2, true).rush).toBeGreaterThan(rideSoundAt('air', 2, true).rumble);
    expect(rideSoundAt('water', 0, true).rumble).toBeGreaterThan(0); // the sea is heard when standing still
  });

  it('does nothing without an AudioContext', () => {
    const sound = new RideSound();
    expect(() => sound.update(rideSoundAt('rail', 2, true), true, true)).not.toThrow();
    sound.dispose();
  });
});

/**
 * Where each note is drawn right now, when that is not where the engine puts it (the ring staff of a base plan and the
 * aurora sky move the glyphs). The staff view writes it on every redraw; the note editor reads it so a click lands on
 * the glyph the viewer sees. View state only: nothing here feeds `worldStateAt`.
 */
import type { Vec3 } from '@/engine/types';

class ShownNotesStore {
  private readonly at = new Map<number, Vec3>();

  clear(): void {
    this.at.clear();
  }

  set(index: number, position: Vec3): void {
    this.at.set(index, { x: position.x, y: position.y, z: position.z });
  }

  /** The drawn position of a note, or `undefined` when it is drawn where the engine says. */
  get(index: number): Vec3 | undefined {
    return this.at.get(index);
  }
}

export const shownNotes = new ShownNotesStore();

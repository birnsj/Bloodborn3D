import { getStructuralComponent } from '../../geometry/surfaces.js';
import { applyUvSurfaceComponentPatch } from './componentPropertyCommands.js';

/**
 * One undo step for a UV edit mode gesture (a drag or an arrow press).
 * Works on any structural component (Brush, ConvexBrush, Ramp, Stair, Column, Arch, CurvedWall) and on
 * several actors at once (Object target with a multi-selection).
 *
 * `entries[i].before / after` are `{ uv, faceUVs }` snapshots. The edit is applied live while dragging, so
 * the editor records this command without calling do(); redo re-applies `after`.
 */
export class SetStructuralUvCommand {
  /**
   * @param {{ world: object, entries: { actorId: string, before: object, after: object }[], label?: string }} args
   */
  constructor({ world, entries, label = 'Edit UV' }) {
    this.world = world;
    this.entries = structuredClone(entries);
    this.label = label;
  }

  do() {
    this._apply('after');
  }

  undo() {
    this._apply('before');
  }

  _apply(which) {
    for (const entry of this.entries) {
      const comp = getStructuralComponent(this.world.getActor(entry.actorId));
      if (!comp) continue;
      applyUvSurfaceComponentPatch(comp, structuredClone(entry[which]));
    }
  }
}

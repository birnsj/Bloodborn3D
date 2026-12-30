import { describe, expect, it } from 'vitest';
import { clonePrefabSockets, createPrefabSocket } from '../prefabs/prefabSockets.js';
import {
  createPrefabEditorUndoState,
  notePrefabSocketEdit,
  redoPrefabEditor,
  undoPrefabEditor,
} from '../editor/prefabs/prefabEditorUndo.js';

describe('prefab editor sockets', () => {
  it('adds and moves a socket through undo and redo', () => {
    const history = createPrefabEditorUndoState();
    let live = [];
    const added = createPrefabSocket({ id: 'sock_grip', name: 'Grip', parentId: 'tpl_grip' });
    notePrefabSocketEdit(history, live, [added]);
    live = clonePrefabSockets([added]);
    expect(live).toHaveLength(1);

    const moved = clonePrefabSockets([{
      ...added,
      position: { x: 1.5, y: -2, z: 0.4 },
      rotation: { x: 0, y: 15, z: 0 },
    }]);
    notePrefabSocketEdit(history, live, moved);
    live = moved;
    expect(live[0].position.x).toBe(1.5);
    expect(live[0].rotation.y).toBe(15);

    undoPrefabEditor(history, { setSockets: (next) => { live = next; } });
    expect(live[0].position.x).toBe(0);
    undoPrefabEditor(history, { setSockets: (next) => { live = next; } });
    expect(live).toEqual([]);

    redoPrefabEditor(history, { setSockets: (next) => { live = next; } });
    expect(live[0].id).toBe('sock_grip');
    redoPrefabEditor(history, { setSockets: (next) => { live = next; } });
    expect(live[0].position.x).toBe(1.5);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';
import { getChildren, getWorldTransform } from '../core/hierarchy.js';
import { promptCreateFolderFromSelection } from '../editor/promptCreateFolder.js';

/**
 * Minimal harness mirroring createFolderFromSelection’s command path
 * without spinning up the full EditorProvider.
 */
async function runCreateFolderFromSelection() {
  const { assignActorsToCell, createCellActor } = await import('../editor/cellFactory.js');
  const {
    AddActorsCommand,
    ReparentActorsCommand,
    CompositeCommand,
  } = await import('../editor/history/commands.js');

  const world = new World({ name: 'F', schemaVersion: 2 });
  const a = new Actor({
    id: 'a',
    name: 'Wall A',
    transform: new Transform({ position: { x: 100, y: 0, z: 0 } }),
    components: [new BrushComponent({ size: { x: 20, y: 300, z: 100 } })],
  });
  const b = new Actor({
    id: 'b',
    name: 'Wall B',
    transform: new Transform({ position: { x: 300, y: 0, z: 0 } }),
    components: [new BrushComponent({ size: { x: 20, y: 300, z: 100 } })],
  });
  world.addActor(a);
  world.addActor(b);
  const beforeA = getWorldTransform(a, world).position;
  const beforeB = getWorldTransform(b, world).position;

  const cell = createCellActor({
    name: 'Room',
    position: { x: 200, y: 0, z: 0 },
    gridSize: 25,
    snapY: true,
  });
  world.addActor(cell);
  const assign = assignActorsToCell(world, ['a', 'b'], cell.id);
  for (const change of assign.changes) {
    const actor = world.getActor(change.actorId);
    actor.parentId = change.before.parentId;
    actor.transform.copyFrom(change.before.transform);
  }
  world.removeActor(cell.id);

  const history = new HistoryStack();
  history.execute(new CompositeCommand({
    commands: [
      new AddActorsCommand({ world, actorsJson: [cell.toJSON()], label: 'Create folder' }),
      new ReparentActorsCommand({ world, changes: assign.changes, label: 'Add to Folder' }),
    ],
    label: 'Create folder from selection',
  }));

  const folder = world.actors.find((x) => x.getComponent('Cell'));
  expect(folder?.name).toBe('Room');
  expect(getChildren(folder.id, world).map((c) => c.id).sort()).toEqual(['a', 'b']);
  expect(getWorldTransform(world.getActor('a'), world).position).toEqual(beforeA);
  expect(getWorldTransform(world.getActor('b'), world).position).toEqual(beforeB);

  history.undo();
  expect(world.actors.some((x) => x.getComponent('Cell'))).toBe(false);
  expect(world.getActor('a').parentId).toBeNull();
  expect(world.getActor('b').parentId).toBeNull();
}

describe('createFolderFromSelection', () => {
  it('creates a folder, parents the selection, preserves world poses, and undoes', async () => {
    await runCreateFolderFromSelection();
  });
});

describe('promptCreateFolderFromSelection', () => {
  it('asks for a name then creates', async () => {
    const create = vi.fn(() => ({ id: 'f1' }));
    const result = await promptCreateFolderFromSelection(
      vi.fn(async () => '  Hall  '),
      create,
    );
    expect(create).toHaveBeenCalledWith('Hall');
    expect(result).toEqual({ id: 'f1' });
  });

  it('asks with the Add to New Folder title', async () => {
    const prompt = vi.fn(async () => 'Hall');
    await promptCreateFolderFromSelection(prompt, vi.fn(() => ({ id: 'f1' })));
    expect(prompt).toHaveBeenCalledWith('Folder name', {
      title: 'Add to New Folder',
      initialValue: 'Folder',
    });
  });

  it('cancels cleanly', async () => {
    const create = vi.fn();
    expect(await promptCreateFolderFromSelection(vi.fn(async () => null), create)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});

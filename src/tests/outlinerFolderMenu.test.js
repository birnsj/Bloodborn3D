import { describe, expect, it, vi } from 'vitest';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { CellComponent } from '../components/CellComponent.js';
import {
  buildFolderMoveMenuItems,
  moveSelectionRootsTo,
  outlinerFolderMoveTargets,
  outlinerFolderPath,
  outlinerFolderToReveal,
  selectionMoveRootIds,
} from '../editor/outlinerFolderMenu.js';

function actor(id, name, components, extra = {}) {
  return new Actor({ id, name, transform: new Transform({}), components, ...extra });
}

function makeWorld() {
  const world = new World({ name: 'Folders', schemaVersion: 2 });
  world.addActor(actor('room', 'Room', [new CellComponent({})]));
  world.addActor(actor('props', 'Props', [new CellComponent({})], { parentId: 'room' }));
  world.addActor(actor('crate', 'Crate', [new BrushComponent({ size: { x: 10, y: 10, z: 10 } })], { parentId: 'props' }));
  world.addActor(actor('hall', 'Hall', [new CellComponent({})]));
  world.addActor(actor('floor', 'Floor', [new BrushComponent({ size: { x: 40, y: 4, z: 40 } })]));
  return world;
}

describe('outliner folder menu', () => {
  it('moves only selection roots, so a folder keeps the children selected with it', () => {
    const world = makeWorld();
    expect(selectionMoveRootIds(['props', 'crate', 'floor'], world).sort()).toEqual(['floor', 'props']);
  });

  it('names a nested folder by its folder path and finds the folder to reveal', () => {
    const world = makeWorld();
    expect(outlinerFolderPath(world.getActor('props'), world)).toBe('Room / Props');
    expect(outlinerFolderToReveal(world.getActor('crate'), world)).toBe('props');
    expect(outlinerFolderToReveal(world.getActor('props'), world)).toBe('props');
    expect(outlinerFolderToReveal(world.getActor('floor'), world)).toBeNull();
  });

  it('omits a folder that would cycle and disables the folder the selection is already in', () => {
    const world = makeWorld();
    const targets = outlinerFolderMoveTargets(world, ['room']);
    expect(targets.map((row) => row.id).sort()).toEqual(['hall']);
    const crateTargets = outlinerFolderMoveTargets(world, ['crate']);
    expect(crateTargets.find((row) => row.id === 'props')?.disabled).toBe(true);
    expect(crateTargets.find((row) => row.id === 'hall')?.disabled).toBe(false);
  });

  it('reparents the roots and restores the previous selection', () => {
    const selectActors = vi.fn();
    const reparentSelected = vi.fn();
    moveSelectionRootsTo(['crate'], 'hall', {
      selectActors,
      reparentSelected,
      restoreIds: ['crate', 'floor'],
    });
    expect(selectActors.mock.calls).toEqual([[['crate']], [['crate', 'floor']]]);
    expect(reparentSelected).toHaveBeenCalledWith('hall');
  });

  it('offers Level root and the folders that can take the selection', () => {
    const world = makeWorld();
    const item = buildFolderMoveMenuItems({
      world,
      rootIds: ['crate'],
      selectActors: () => {},
      reparentSelected: () => {},
    });
    expect(item.label).toBe('Move to Folder');
    expect(item.submenu.map((row) => row.label)).toEqual([
      'Level root',
      undefined,
      'Hall',
      'Room',
      'Room / Props',
    ]);
    expect(item.submenu.find((row) => row.label === 'Room / Props').disabled).toBe(true);
  });
});

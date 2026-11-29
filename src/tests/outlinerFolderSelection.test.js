import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { createCellActor } from '../editor/cellFactory.js';
import {
  folderHierarchyIds,
  unparentMenuLabel,
} from '../editor/outlinerFolderSelection.js';

describe('folderHierarchyIds', () => {
  it('puts the folder last so it stays selection primary', () => {
    const world = new World({ name: 'F', schemaVersion: 2 });
    const folder = createCellActor({ name: 'Room' });
    folder.id = 'folder';
    const child = new Actor({ id: 'lamp', name: 'Lamp', parentId: 'folder', components: [] });
    const grand = new Actor({ id: 'bulb', name: 'Bulb', parentId: 'lamp', components: [] });
    world.addActor(folder);
    world.addActor(child);
    world.addActor(grand);

    const ids = folderHierarchyIds(folder, world);
    expect(ids[ids.length - 1]).toBe('folder');
    expect(ids).toEqual(expect.arrayContaining(['lamp', 'bulb', 'folder']));
    expect(ids).toHaveLength(3);
  });

  it('returns only the folder when it has no children', () => {
    const world = new World({ name: 'Empty', schemaVersion: 2 });
    const folder = createCellActor({ name: 'Empty' });
    folder.id = 'empty';
    world.addActor(folder);
    expect(folderHierarchyIds(folder, world)).toEqual(['empty']);
  });
});

describe('unparentMenuLabel', () => {
  it('says Remove from Folder when the parent is a Folder', () => {
    const world = new World({ name: 'L', schemaVersion: 2 });
    const folder = createCellActor({ name: 'Room' });
    folder.id = 'folder';
    const child = new Actor({ id: 'lamp', name: 'Lamp', parentId: 'folder', components: [] });
    world.addActor(folder);
    world.addActor(child);
    expect(unparentMenuLabel(child, world)).toBe('Remove from Folder');
  });

  it('says Unparent when the parent is a normal actor or missing', () => {
    const world = new World({ name: 'L2', schemaVersion: 2 });
    const parent = new Actor({ id: 'prop', name: 'Prop', components: [] });
    const child = new Actor({ id: 'decal', name: 'Decal', parentId: 'prop', components: [] });
    world.addActor(parent);
    world.addActor(child);
    expect(unparentMenuLabel(child, world)).toBe('Unparent');
    expect(unparentMenuLabel(parent, world)).toBe('Unparent');
  });
});

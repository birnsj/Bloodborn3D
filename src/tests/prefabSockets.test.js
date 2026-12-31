import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import {
  createEmptyPrefabDefinition,
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../prefabs/PrefabDefinition.js';
import {
  applyInstanceEdit,
  createPrefabInstance,
  prefabInstanceForDisk,
  resolvePrefabInstance,
} from '../prefabs/prefabInstance.js';
import {
  findGripSocket,
  normalizePrefabSockets,
} from '../prefabs/prefabSockets.js';
import { findWeaponDefinitionForClip } from '../prefabs/weaponClipLookup.js';
import { buildPrefabEditorSaveDefinition } from '../editor/prefabs/prefabEditorDraft.js';
import { World } from '../core/World.js';

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

describe('prefab sockets', () => {
  it('normalizes missing sockets to an empty list and drops bad entries', () => {
    expect(normalizePrefabSockets(null)).toEqual([]);
    expect(normalizePrefabDefinition({ id: 'prefab_a', name: 'A' }).sockets).toEqual([]);
    expect(createEmptyPrefabDefinition({ id: 'prefab_b' }).sockets).toEqual([]);
    const sockets = normalizePrefabSockets([
      { id: 'sock_a', name: 'Grip', position: { x: 1 } },
      { id: 'sock_a', name: 'Dup' },
      { name: 'No id' },
    ]);
    expect(sockets).toHaveLength(1);
    expect(sockets[0].position).toEqual({ x: 1, y: 0, z: 0 });
    expect(sockets[0].scale).toEqual({ x: 1, y: 1, z: 1 });
    const withBone = normalizePrefabSockets([
      { id: 'sock_hand', name: 'Hand', bone: 'RightHand' },
      { id: 'sock_missing', name: 'Missing', bone: 'GoneBone' },
    ]);
    expect(withBone[0].bone).toBe('RightHand');
    expect(withBone[1].bone).toBe('GoneBone');
  });

  it('lets a child replace the parent socket list', () => {
    const parent = normalizePrefabDefinition({
      id: 'prefab_weapon',
      name: 'Weapon',
      actors: [{ id: 'tpl_grip', name: 'Grip', parentId: null, components: [] }],
      sockets: [{ id: 'sock_parent', name: 'Grip', parentId: 'tpl_grip' }],
    });
    const child = createPrefabInstance(parent, { id: 'prefab_child', name: 'Child' });
    expect(resolvePrefabInstance(child, parent).definition.sockets.map((s) => s.id)).toEqual(['sock_parent']);
    const edited = applyInstanceEdit(
      resolvePrefabInstance(child, parent).definition,
      {
        ...resolvePrefabInstance(child, parent).definition,
        sockets: [{ id: 'sock_child', name: 'Muzzle', parentId: null }],
      },
      parent,
    );
    expect(edited.overrides.sockets.map((s) => s.id)).toEqual(['sock_child']);
    expect(resolvePrefabInstance(edited, parent).definition.sockets[0].name).toBe('Muzzle');
    expect(prefabInstanceForDisk(edited).sockets).toEqual([]);
  });

  it('ships Blockout Pistol Grip, Muzzle, Mag, and Aim sockets', () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    expect(weapon.sockets).toEqual([]);
    const resolved = resolvePrefabInstance(blockout, weapon).definition;
    expect(resolved.sockets.map((s) => s.name)).toEqual(['Grip', 'Muzzle', 'Mag', 'Aim']);
    expect(findGripSocket(resolved.sockets)?.id).toBe('sock_blockout_grip');
    expect(findWeaponDefinitionForClip('anim_blockout_pistol_fire', [weapon, resolved])?.id)
      .toBe('prefab_weapon_pistol_blockout');
    const dup = prefabDefinitionForDuplicate(resolved);
    expect(dup.sockets).toHaveLength(4);
  });

  it('saves editor sockets onto a standalone prefab and a child override', () => {
    const world = new World({ name: 'Prefab', schemaVersion: 2 });
    const sockets = [{
      id: 'sock_muzzle',
      name: 'Muzzle',
      parentId: null,
      position: { x: 0, y: 1, z: -8 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }];
    const standalone = buildPrefabEditorSaveDefinition({
      raw: { id: 'prefab_gun', name: 'Gun' },
      effective: { id: 'prefab_gun', name: 'Gun', actors: [], sockets: [] },
      world,
      name: 'Gun',
      sockets,
    });
    expect(standalone.sockets[0].id).toBe('sock_muzzle');

    const parent = normalizePrefabDefinition({ id: 'prefab_parent', name: 'Parent', sockets: [] });
    const child = createPrefabInstance(parent, { id: 'prefab_child', name: 'Child' });
    const savedChild = buildPrefabEditorSaveDefinition({
      raw: child,
      effective: resolvePrefabInstance(child, parent).definition,
      world,
      name: 'Child',
      parentId: parent.id,
      parentDef: parent,
      sockets,
    });
    expect(savedChild.overrides.sockets[0].name).toBe('Muzzle');
  });
});

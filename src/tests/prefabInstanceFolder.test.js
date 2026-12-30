import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prefabInstanceFolder } from '../assets/prefabInstanceFolder.js';
import { folderForKind } from '../assets/AssetRegistry.js';
import {
  createPrefabInstance,
  resolvePrefabInstance,
} from '../prefabs/prefabInstance.js';
import { PLAYER_PREFAB_ID } from '../prefabs/playerPrefab.js';
import { WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
} from '../../vite-plugins/assetFileApi.js';
import { createPrefabAsset } from '../../vite-plugins/assetResourceOps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('prefab instance folder', () => {
  it('defaults Engine Content parents to Project Content/Prefabs', () => {
    expect(prefabInstanceFolder({ parentFolder: 'Engine Content/Prefabs' }))
      .toBe('Project Content/Prefabs');
    expect(prefabInstanceFolder({ parentFolder: 'Engine Content/Prefabs/Weapons' }))
      .toBe(folderForKind('prefab'));
  });

  it('keeps Project Content parent folders and explicit Engine Content destinations', () => {
    expect(prefabInstanceFolder({ parentFolder: 'Project Content/Prefabs' }))
      .toBe('Project Content/Prefabs');
    expect(prefabInstanceFolder({ parentFolder: 'Project Content/Prefabs/Combat' }))
      .toBe('Project Content/Prefabs/Combat');
    expect(prefabInstanceFolder({
      parentFolder: 'Engine Content/Prefabs',
      folder: 'Engine Content/Prefabs',
    })).toBe('Engine Content/Prefabs');
    expect(prefabInstanceFolder({})).toBe('Project Content/Prefabs');
  });
});

describe('prefab instance create destination', () => {
  let dir = null;

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fsp.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  async function freshRoot() {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bb-prefab-instance-folder-'));
    __testSetAssetRoots(dir);
    await fsp.mkdir(path.join(dir, 'Project Content', 'Prefabs'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'Engine Content', 'Prefabs'), { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] })}\n`,
    );
  }

  it('writes an Engine parent instance to Project Content unless an Engine folder is given', async () => {
    await freshRoot();
    const parent = await createPrefabAsset({
      id: 'prefab_engine_parent',
      name: 'Engine Parent',
      folder: 'Engine Content/Prefabs',
      actors: [],
    });
    const child = createPrefabInstance(parent.definition, {
      id: 'prefab_engine_child',
      name: 'Engine Child',
    });
    const created = await createPrefabAsset({
      ...child,
      folder: prefabInstanceFolder({ parentFolder: parent.asset.folder }),
    });
    expect(created.asset.folder).toBe('Project Content/Prefabs');
    expect(created.asset.path).toBe('Project Content/Prefabs/prefab_engine_child.json');
    expect(created.definition.parentId).toBe('prefab_engine_parent');
    expect(created.definition.overrides).toEqual({});

    const parentDisk = JSON.parse(await fsp.readFile(
      path.join(dir, 'Engine Content/Prefabs/prefab_engine_parent.json'),
      'utf8',
    ));
    expect(parentDisk.parentId).toBeNull();
    expect(parentDisk.id).toBe('prefab_engine_parent');
    expect(parent.asset.folder).toBe('Engine Content/Prefabs');

    const explicit = await createPrefabAsset({
      ...createPrefabInstance(parent.definition, {
        id: 'prefab_engine_explicit',
        name: 'Explicit Engine Child',
      }),
      folder: prefabInstanceFolder({
        parentFolder: parent.asset.folder,
        folder: 'Engine Content/Prefabs',
      }),
    });
    expect(explicit.asset.folder).toBe('Engine Content/Prefabs');
    expect(explicit.definition.parentId).toBe('prefab_engine_parent');
  });

  it('keeps a Project Content parent instance in the parent folder', async () => {
    await freshRoot();
    await fsp.mkdir(path.join(dir, 'Project Content', 'Prefabs', 'Combat'), { recursive: true });
    const parent = await createPrefabAsset({
      id: 'prefab_project_parent',
      name: 'Project Parent',
      folder: 'Project Content/Prefabs/Combat',
      actors: [],
    });
    const created = await createPrefabAsset({
      ...createPrefabInstance(parent.definition, {
        id: 'prefab_project_child',
        name: 'Project Child',
      }),
      folder: prefabInstanceFolder({ parentFolder: parent.asset.folder }),
    });
    expect(created.asset.folder).toBe('Project Content/Prefabs/Combat');
    const resolved = resolvePrefabInstance(created.definition, parent.definition).definition;
    expect(resolved.parentId).toBe('prefab_project_parent');
  });
});

describe('shipped Engine Content parents stay put', () => {
  it('leaves Player and Weapon in Engine Content', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
    const player = registry.assets.find((asset) => asset.id === PLAYER_PREFAB_ID);
    const weapon = registry.assets.find((asset) => asset.id === WEAPON_PREFAB_ID);
    expect(player?.folder).toBe('Engine Content/Prefabs');
    expect(weapon?.folder).toBe('Engine Content/Prefabs/Weapons');
    expect(prefabInstanceFolder({ parentFolder: player.folder })).toBe('Project Content/Prefabs');
    expect(prefabInstanceFolder({ parentFolder: weapon.folder })).toBe('Project Content/Prefabs');
    const playerDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets', player.path), 'utf8'));
    const refs = extractAssetReferences(
      { id: 'prefab_player_child', parentId: PLAYER_PREFAB_ID, overrides: {} },
      { ownerId: 'prefab_player_child', ownerKind: 'prefab' },
    );
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`)).toEqual([`parentId:${PLAYER_PREFAB_ID}`]);
    expect(playerDoc.id).toBe(PLAYER_PREFAB_ID);
  });
});

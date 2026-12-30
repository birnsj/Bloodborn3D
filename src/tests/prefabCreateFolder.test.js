import { afterEach, describe, expect, it } from 'vitest';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
} from '../../vite-plugins/assetFileApi.js';
import { createPrefabAsset } from '../../vite-plugins/assetResourceOps.js';
import { folderForKind } from '../assets/AssetRegistry.js';

describe('prefab create folder', () => {
  let dir = null;

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fsp.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  async function freshRoot() {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bb-prefab-folder-'));
    __testSetAssetRoots(dir);
    await fsp.mkdir(path.join(dir, 'Project Content', 'Prefabs'), { recursive: true });
    await fsp.mkdir(path.join(dir, 'Engine Content', 'Prefabs'), { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] })}\n`,
    );
  }

  it('writes a new prefab without a folder under Project Content/Prefabs', async () => {
    await freshRoot();
    const created = await createPrefabAsset({
      id: 'prefab_from_selection',
      name: 'From Selection',
      actors: [],
    });
    expect(created.asset.folder).toBe(folderForKind('prefab'));
    expect(created.asset.path).toBe('Project Content/Prefabs/prefab_from_selection.json');
    const disk = JSON.parse(await fsp.readFile(path.join(dir, created.asset.path), 'utf8'));
    expect(disk.name).toBe('From Selection');
  });

  it('keeps an explicit Engine Content folder', async () => {
    await freshRoot();
    const created = await createPrefabAsset({
      id: 'prefab_engine_keep',
      name: 'Engine Prefab',
      folder: 'Engine Content/Prefabs',
      actors: [],
    });
    expect(created.asset.folder).toBe('Engine Content/Prefabs');
    expect(created.asset.path).toBe('Engine Content/Prefabs/prefab_engine_keep.json');
  });
});

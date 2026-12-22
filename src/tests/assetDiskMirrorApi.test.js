import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  scanAssetDiskTree,
  importTextureBuffer,
  readRegistry,
} from '../../vite-plugins/assetFileApi.js';

/** 1×1 PNG */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('asset disk mirror API', () => {
  let dir = null;

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  it('scans Controllers and skips previews', async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-assets-'));
    __testSetAssetRoots(dir);
    // Trigger ensure via scan (creates Controllers JSON + kind dirs).
    const inv = await scanAssetDiskTree();
    expect(inv.folders).toContain('Engine Content/Controllers');
    expect(inv.files.some((f) => f.includes('controller_firstPerson'))).toBe(true);
    expect(inv.folders).not.toContain('previews');

    await fs.mkdir(path.join(dir, 'previews'), { recursive: true });
    await fs.writeFile(path.join(dir, 'previews', 'x.png'), Buffer.from([1, 2, 3]));
    const again = await scanAssetDiskTree();
    expect(again.files.every((f) => !f.startsWith('previews/'))).toBe(true);
  });

  it('registers Levels JSON files as Content Browser level assets on sync', async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-assets-'));
    __testSetAssetRoots(dir);
    await fs.mkdir(path.join(dir, 'Project Content', 'Levels'), { recursive: true });
    await fs.mkdir(path.join(dir, 'Engine Content', 'Levels', 'tutorials'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'Project Content', 'Levels', 'demo.json'),
      `${JSON.stringify({ schemaVersion: 2, name: 'Demo', actors: [] }, null, 2)}\n`,
    );
    await fs.writeFile(
      path.join(dir, 'Engine Content', 'Levels', 'tutorials', 'intro.json'),
      `${JSON.stringify({ schemaVersion: 2, name: 'Intro', actors: [] }, null, 2)}\n`,
    );
    await fs.mkdir(path.join(dir, 'Levels'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'Levels', 'untitled.json'),
      `${JSON.stringify({ schemaVersion: 2, name: 'Untitled', actors: [] }, null, 2)}\n`,
    );
    await fs.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] }, null, 2)}\n`,
    );

    const { ensureLevelAssets } = await import('../assets/levelAssets.js');
    const inv = await scanAssetDiskTree();
    expect(inv.folders).toContain('Project Content/Levels');
    expect(inv.folders).toContain('Engine Content/Levels/tutorials');
    expect(inv.files).toContain('Project Content/Levels/demo.json');
    expect(inv.files).toContain('Engine Content/Levels/tutorials/intro.json');

    const synced = ensureLevelAssets({
      schemaVersion: 1,
      folders: [],
      assets: [],
    }, inv.files);
    const levels = synced.assets.filter((a) => a.kind === 'level');
    expect(levels).toHaveLength(2);
    expect(levels.map((a) => a.path).sort()).toEqual([
      'Engine Content/Levels/tutorials/intro.json',
      'Project Content/Levels/demo.json',
    ]);
    expect(synced.folders).toEqual(expect.arrayContaining([
      'Project Content/Levels',
      'Engine Content/Levels/tutorials',
    ]));
    expect(synced.assets.some((a) => String(a.path).startsWith('Levels/'))).toBe(false);

    const diskSynced = await readRegistry({ syncDisk: true });
    expect(diskSynced.folders).not.toContain('Levels');
    expect(diskSynced.assets.some((a) => String(a.path).startsWith('Levels/'))).toBe(false);
  });

  it('imports textures into the target Content Browser folder', async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-assets-'));
    __testSetAssetRoots(dir);
    const result = await importTextureBuffer(PNG, 'wall.png', {
      folder: 'Textures/Walls',
      name: 'Wall',
    });
    expect(result.ok).toBe(true);
    expect(result.asset.folder).toBe('Textures/Walls');
    expect(result.asset.path.startsWith('Textures/Walls/')).toBe(true);
    await fs.access(path.join(dir, ...result.asset.path.split('/')));
  });
});

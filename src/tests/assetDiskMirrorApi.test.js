import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  scanAssetDiskTree,
  importTextureBuffer,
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
    expect(inv.folders).toContain('Controllers');
    expect(inv.files.some((f) => f.includes('controller_firstPerson'))).toBe(true);
    expect(inv.folders).not.toContain('previews');

    await fs.mkdir(path.join(dir, 'previews'), { recursive: true });
    await fs.writeFile(path.join(dir, 'previews', 'x.png'), Buffer.from([1, 2, 3]));
    const again = await scanAssetDiskTree();
    expect(again.files.every((f) => !f.startsWith('previews/'))).toBe(true);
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

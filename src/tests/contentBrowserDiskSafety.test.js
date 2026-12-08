import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testInternals,
  __testResetAssetRoots,
  __testSetAssetRoots,
  importTextureBuffer,
} from '../../vite-plugins/assetFileApi.js';
import { resolveSafeLevelPath } from '../../vite-plugins/levelFileApi.js';
import {
  applyFolderOp,
  importFolderForKind,
  isValidFolderName,
  pruneGhostFolders,
} from '../assets/contentFolders.js';
import { isProtectedDiskContentFolder } from '../assets/assetDiskLayout.js';
import { levelAssetIdFromRel } from '../assets/levelAssets.js';
import { ensurePlayControllerAssets } from '../assets/playControllerAssets.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('content browser disk safety', () => {
  let dir = null;
  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  async function freshRoot() {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-cb-safety-'));
    __testSetAssetRoots(dir);
    await fs.mkdir(path.join(dir, 'Project Content', 'Textures'), { recursive: true });
    await fs.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] })}\n`,
    );
    return dir;
  }

  describe('kind-bucket casing', () => {
    it('aligns the first path segment to the directory that already exists', async () => {
      await freshRoot();
      await fs.mkdir(path.join(dir, 'Project Content'), { recursive: true });
      expect(__testInternals.alignKindRootCase('Project Content/Textures/Walls/x.png'))
        .toBe('Project Content/Textures/Walls/x.png');
      expect(__testInternals.alignKindRootCase('Characters/x.png')).toBe('Characters/x.png');
    });

    it('imports into Project Content/Textures by default', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'b.png', { folder: 'Project Content/Textures' });
      expect(asset.path).toMatch(/^Project Content\/Textures\//);
      expect(asset.folder).toBe('Project Content/Textures');
    });
  });

  describe('move-asset', () => {
    it('moves the file on disk and updates path + folder together', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'a.png', { name: 'A' });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      const res = await __testInternals.applyFolderOpWithDisk({
        type: 'move-asset',
        assetId: asset.id,
        folder: 'Project Content/Textures/Walls',
      });
      expect(res.ok).toBe(true);
      const moved = res.assets.find((a) => a.id === asset.id);
      expect(moved.folder).toBe('Project Content/Textures/Walls');
      expect(moved.path).toMatch(/^Project Content\/Textures\/Walls\//i);
      await fs.access(path.join(dir, ...moved.path.split('/')));
      await expect(fs.access(path.join(dir, ...asset.path.split('/')))).rejects.toThrow();
    });

    it('renaming a subfolder under a kind bucket remaps asset paths and keeps disk casing', async () => {
      await freshRoot();
      const { asset } = await importTextureBuffer(PNG, 'a.png', {
        name: 'A',
        folder: 'Project Content/Textures/Walls',
      });
      expect(asset.path).toMatch(/^Project Content\/Textures\/Walls\//);
      const res = await __testInternals.applyFolderOpWithDisk({
        type: 'rename',
        path: 'Project Content/Textures/Walls',
        name: 'Bricks',
      });
      expect(res.ok).toBe(true);
      const moved = res.assets.find((a) => a.id === asset.id);
      expect(moved.path).toMatch(/^Project Content\/Textures\/Bricks\//);
      await fs.access(path.join(dir, ...moved.path.split('/')));
    });

    it('nesting a folder under another remaps descendant paths and keeps asset ids', async () => {
      await freshRoot();
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Walls',
      });
      await __testInternals.applyFolderOpWithDisk({
        type: 'create',
        parent: 'Project Content/Textures',
        name: 'Sets',
      });
      const { asset } = await importTextureBuffer(PNG, 'nest.png', {
        name: 'Nest',
        folder: 'Project Content/Textures/Walls',
      });
      const oldPath = asset.path;
      const res = await __testInternals.applyFolderOpWithDisk({
        type: 'move',
        path: 'Project Content/Textures/Walls',
        parent: 'Project Content/Textures/Sets',
      });
      expect(res.ok).toBe(true);
      expect(res.path).toBe('Project Content/Textures/Sets/Walls');
      const moved = res.assets.find((a) => a.id === asset.id);
      expect(moved.id).toBe(asset.id);
      expect(moved.folder).toBe('Project Content/Textures/Sets/Walls');
      expect(moved.path).toMatch(/^Project Content\/Textures\/Sets\/Walls\//i);
      await fs.access(path.join(dir, ...moved.path.split('/')));
      await expect(fs.access(path.join(dir, ...oldPath.split('/')))).rejects.toThrow();
    });

    it('refuses to move level assets and built-in controllers', () => {
      const registry = {
        folders: ['Levels', 'Controllers', 'Other'],
        folderMeta: {},
        assets: [
          { id: 'level_x', kind: 'level', path: 'Levels/x.json', folder: 'Levels' },
          { id: 'controller_firstPerson', kind: 'controller', path: 'Controllers/controller_firstPerson.json', folder: 'Controllers', meta: { builtin: true } },
        ],
      };
      expect(applyFolderOp(registry, { type: 'move-asset', assetId: 'level_x', folder: 'Other' }).ok).toBe(false);
      expect(applyFolderOp(registry, { type: 'move-asset', assetId: 'controller_firstPerson', folder: 'Other' }).ok).toBe(false);
    });

    it('refuses when the destination already has a file with that name', () => {
      const registry = {
        folders: ['Textures', 'Textures/A'],
        folderMeta: {},
        assets: [
          { id: 't1', kind: 'texture', path: 'Textures/same.png', folder: 'Textures' },
          { id: 't2', kind: 'texture', path: 'Textures/A/same.png', folder: 'Textures/A' },
        ],
      };
      const res = applyFolderOp(registry, { type: 'move-asset', assetId: 't1', folder: 'Textures/A' });
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/already exists/i);
    });
  });

  describe('folder names and ghost folders', () => {
    it('rejects Windows-reserved, file-like and trailing-dot names', () => {
      for (const bad of ['con', 'NUL', 'com1', 'photo.png', 'model.glb', 'x.', 'x ', '', '..']) {
        expect(isValidFolderName(bad)).toBe(false);
      }
      expect(isValidFolderName('Walls')).toBe(true);
      expect(isValidFolderName('Stone Walls')).toBe(true);
    });

    it('prunes folders that are neither on disk nor hold assets', () => {
      const out = pruneGhostFolders(
        ['Textures', 'Textures/Gone', 'Textures/Real', 'Textures/HasAsset'],
        {
          diskFolders: ['Textures', 'Textures/Real'],
          folderMeta: {},
          assets: [{ id: 'a', kind: 'texture', folder: 'Textures/HasAsset', path: 'Textures/HasAsset/a.png' }],
        },
      );
      expect(out).toContain('Textures/Real');
      expect(out).toContain('Textures/HasAsset');
      expect(out).not.toContain('Textures/Gone');
    });

    it('protects Levels/tutorials and kind roots from disk ops', () => {
      expect(isProtectedDiskContentFolder('Levels/tutorials')).toBe(true);
      expect(isProtectedDiskContentFolder('levels/Tutorials/sub')).toBe(true);
      expect(isProtectedDiskContentFolder('Levels/mine')).toBe(false);
    });
  });

  describe('level ids', () => {
    it('keeps unambiguous ids and disambiguates lossy ones', () => {
      expect(levelAssetIdFromRel('test-room.json')).toBe('level_test-room');
      expect(levelAssetIdFromRel('tutorials/empty.json')).toBe('level_tutorials__empty');
      const a = levelAssetIdFromRel('my level.json');
      const b = levelAssetIdFromRel('my_level.json');
      expect(a).not.toBe(b);
      expect(levelAssetIdFromRel('t/x.json')).not.toBe(levelAssetIdFromRel('t__x.json'));
      expect(levelAssetIdFromRel('my level.json')).toBe(a);
    });

    it('does not change any id already shipped in registry.json', async () => {
      const raw = await fs.readFile(
        path.resolve(import.meta.dirname, '../../public/assets/registry.json'),
        'utf8',
      );
      const levels = JSON.parse(raw).assets.filter((x) => x.kind === 'level');
      expect(levels.length).toBeGreaterThan(0);
      for (const lv of levels) {
        const inside = String(lv.path || '')
          .replace(/^(?:Project|Engine) Content\/Levels\//i, '')
          .replace(/^Levels\//i, '');
        expect(levelAssetIdFromRel(inside)).toBe(lv.id);
      }
    });
  });

  describe('controllers', () => {
    it('ignores a client-supplied id and builtin flag on create', async () => {
      await freshRoot();
      const res = await __testInternals.createControllerAsset({
        id: 'controller_firstPerson',
        builtin: true,
        name: 'Mine',
        folder: '../escape',
      });
      expect(res.asset.id).not.toBe('controller_firstPerson');
      expect(res.asset.meta.builtin).not.toBe(true);
      expect(res.asset.path.startsWith('..')).toBe(false);
    });

    it('keeps a renamed built-in name across ensurePlayControllerAssets', () => {
      const first = ensurePlayControllerAssets({ folders: [], folderMeta: {}, assets: [] });
      const renamed = {
        ...first,
        assets: first.assets.map((a) => (a.id === 'controller_firstPerson' ? { ...a, name: 'My FPS' } : a)),
      };
      const again = ensurePlayControllerAssets(renamed);
      expect(again.assets.find((a) => a.id === 'controller_firstPerson').name).toBe('My FPS');
    });

    it('adopts controller JSON files that exist only on disk', async () => {
      await freshRoot();
      const created = await __testInternals.createControllerAsset({ name: 'Orphan' });
      await __testInternals.mutateRegistry((reg) => {
        reg.assets = reg.assets.filter((a) => a.id !== created.asset.id);
      });
      const synced = await __testInternals.readRegistry({ syncDisk: true });
      expect(synced.assets.some((a) => a.id === created.asset.id)).toBe(true);
    });
  });

  describe('import target folder', () => {
    it('uses the open folder only when it is under the kind root', () => {
      expect(importFolderForKind('Textures/Walls', 'Textures')).toBe('Textures/Walls');
      expect(importFolderForKind('textures/Walls', 'Textures')).toBe('textures/Walls');
      expect(importFolderForKind('Materials', 'Textures')).toBe(null);
      expect(importFolderForKind('Meshes/Props', 'Textures')).toBe(null);
      expect(importFolderForKind('', 'Meshes')).toBe(null);
    });
  });

  describe('level file names', () => {
    it('allows nested names but still rejects traversal', () => {
      expect(() => resolveSafeLevelPath('tutorials/empty.json')).not.toThrow();
      for (const bad of ['../x.json', 'a/../x.json', '/abs.json', 'a\\b.json', 'x.txt', '.json', 'a//b.json', 'a/.json']) {
        expect(() => resolveSafeLevelPath(bad)).toThrow(/Invalid|Missing/);
      }
    });
  });
});

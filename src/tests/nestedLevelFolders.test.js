/**
 * Levels in subfolders of Levels/ are listed, packaged and kept as the Starting Map
 * by their path inside Levels/. Academy tutorials stay out of the default list.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { __testSetLevelsDir, levelFileApiPlugin } from '../../vite-plugins/levelFileApi.js';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  applyFolderOpWithDisk,
} from '../../vite-plugins/assetRegistryCore.js';
import { buildDependencyGraph, createDependencyIndex } from '../assets/assetDependencies.js';
import { planGamePackage } from '../assets/gamePackagePlan.js';
import { resolveLastLoadedLevel } from '../editor/recentLevels.js';
import { startDevApi } from './helpers/devApiHarness.js';

let dir = null;
let api = null;

const abs = (rel) => path.join(dir, ...rel.split('/'));
async function put(rel, data = {}) {
  await fs.mkdir(path.dirname(abs(rel)), { recursive: true });
  await fs.writeFile(abs(rel), JSON.stringify(data));
}

afterEach(async () => {
  await api?.close();
  __testSetLevelsDir(null);
  __testResetAssetRoots();
  if (dir) await fs.rm(dir, { recursive: true, force: true });
  dir = null;
  api = null;
  globalThis.localStorage = undefined;
});

const tmp = async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-nested-')); };

describe('level list', () => {
  it('includes subfolders by relative path and leaves tutorials to the recursive list', async () => {
    await tmp();
    for (const name of ['crypt.json', 'Dungeons/crypt.json', 'Dungeons/Deep/vault.json', 'tutorials/first.json']) {
      await put(name);
    }
    await put('Dungeons/crypt.checklist');
    __testSetLevelsDir(dir);
    api = await startDevApi(levelFileApiPlugin());

    const listed = (await api.request('/api/levels')).json.levels;
    expect(listed).toEqual(['Dungeons/Deep/vault.json', 'Dungeons/crypt.json', 'crypt.json']);
    expect((await api.request('/api/levels?recursive=1')).json.levels).toContain('tutorials/first.json');
  });

  it('restores the last level from a subfolder, not its namesake', () => {
    const store = new Map([['bloodbound.editor.recentLevels.v1', JSON.stringify(['Dungeons/crypt.json'])]]);
    globalThis.localStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    };
    const available = ['crypt.json', 'Dungeons/crypt.json'];
    expect(resolveLastLoadedLevel(available, { fallback: 'crypt.json' })).toBe('Dungeons/crypt.json');
  });
});

describe('level folder rename and move', () => {
  const ROOT = 'Project Content/Levels';

  async function project(startingMap, extra = []) {
    await tmp();
    __testSetAssetRoots(dir);
    await put(`${ROOT}/Dungeons/crypt.json`);
    for (const rel of extra) await put(rel);
    await fs.mkdir(abs(`${ROOT}/Archive`), { recursive: true });
    await put('game-settings.json', { startingMap });
    await put('registry.json', {
      schemaVersion: 1,
      folders: [ROOT, `${ROOT}/Dungeons`, `${ROOT}/Archive`],
      folderMeta: {},
      assets: [],
    });
  }
  const startingMap = async () => JSON.parse(await fs.readFile(abs('game-settings.json'), 'utf8')).startingMap;

  it('repoints the Starting Map when its folder is renamed or moved', async () => {
    await project('Dungeons/crypt.json');
    await applyFolderOpWithDisk({ type: 'rename', path: `${ROOT}/Dungeons`, name: 'Caves' });
    expect(await startingMap()).toBe('Caves/crypt.json');
    await applyFolderOpWithDisk({ type: 'move', path: `${ROOT}/Caves`, parent: `${ROOT}/Archive` });
    expect(await startingMap()).toBe('Archive/Caves/crypt.json');
  });

  it('leaves the Starting Map alone when another Levels root still holds that path', async () => {
    await project('Dungeons/crypt.json', ['Engine Content/Levels/Dungeons/crypt.json']);
    await applyFolderOpWithDisk({ type: 'rename', path: `${ROOT}/Dungeons`, name: 'Caves' });
    expect(await startingMap()).toBe('Dungeons/crypt.json');
  });
});

describe('packaging a level in a subfolder', () => {
  it('takes the exact path, not the first map with the same name', () => {
    const level = (id, file) => ({
      id, kind: 'level', name: 'crypt', folder: 'Project Content/Levels',
      path: `Project Content/Levels/${file}`, meta: { levelFile: file },
    });
    const registry = { assets: [level('level_Dungeons__crypt', 'Dungeons/crypt.json'), level('level_crypt', 'crypt.json')] };
    const index = createDependencyIndex(buildDependencyGraph({ registry, documents: [] }));
    const entry = (ref) => planGamePackage({
      registry, index, fileInfo: () => ({ size: 1 }), listFiles: () => [], entryLevels: [ref],
    }).files.map((file) => file.path).filter((file) => file.includes('/Levels/'));

    expect(entry('crypt.json')).toEqual(['assets/Project Content/Levels/crypt.json']);
    expect(entry('Dungeons/crypt')).toEqual(['assets/Project Content/Levels/Dungeons/crypt.json']);
  });
});

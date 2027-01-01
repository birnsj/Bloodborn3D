/**
 * A level chosen in the file browser maps to the level name the server will actually load or save.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  __testSetLevelsDir,
  levelFileApiPlugin,
  levelNameFromAbsolutePath,
  levelPickMismatch,
  setLevelsAssetsRoot,
} from '../../vite-plugins/levelFileApi.js';
import { startDevApi } from './helpers/devApiHarness.js';

describe('level pick paths', () => {
  it('levelNameFromAbsolutePath maps assets Levels paths to short names', () => {
    const assets = path.resolve('D:/BloodBound3D/public/assets');
    setLevelsAssetsRoot(assets);
    __testSetLevelsDir(null);
    const projectLevel = path.join(assets, 'Project Content', 'Levels', 'hall.json');
    expect(levelNameFromAbsolutePath(projectLevel)).toBe('hall.json');
    const tutorial = path.join(assets, 'Engine Content', 'Levels', 'tutorials', 'empty.json');
    expect(levelNameFromAbsolutePath(tutorial)).toBe('tutorials/empty.json');
    expect(levelNameFromAbsolutePath(path.join(assets, 'Textures', 'x.json'))).toBe(null);
  });

  describe('the chosen file must resolve to the same file the editor will load / save', () => {
    let tmp = null;

    afterEach(async () => {
      __testSetLevelsDir(null);
      if (tmp) await fs.rm(tmp, { recursive: true, force: true });
      tmp = null;
    });

    async function makeAssets() {
      tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-level-pick-'));
      const project = path.join(tmp, 'Project Content', 'Levels');
      const engine = path.join(tmp, 'Engine Content', 'Levels');
      await fs.mkdir(project, { recursive: true });
      await fs.mkdir(engine, { recursive: true });
      setLevelsAssetsRoot(tmp);
      return { project, engine };
    }

    it('accepts a new file in the folder the server would write to', async () => {
      const { project } = await makeAssets();
      const target = path.join(project, 'hall.json');
      expect(await levelPickMismatch(levelNameFromAbsolutePath(target), target)).toBe(null);
    });

    it('refuses a new acceptance-* file in Project Content (server would save it to Engine Content)', async () => {
      const { project } = await makeAssets();
      const target = path.join(project, 'acceptance-foo.json');
      const name = levelNameFromAbsolutePath(target);
      expect(name).toBe('acceptance-foo.json');
      const message = await levelPickMismatch(name, target);
      expect(message).toContain('Engine Content/Levels');
    });

    it('refuses a new ordinary file in Engine Content (server would save it to Project Content)', async () => {
      const { engine } = await makeAssets();
      const target = path.join(engine, 'hall.json');
      const message = await levelPickMismatch(levelNameFromAbsolutePath(target), target);
      expect(message).toContain('Project Content/Levels');
    });

    it('pick-save keeps the subfolder and reports whether the file exists', async () => {
      const { project } = await makeAssets();
      const api = await startDevApi(levelFileApiPlugin());
      const target = path.join(project, 'Dungeons', 'crypt.json');
      const pick = () => api.request('/api/levels?action=pick-save', {
        method: 'POST',
        body: { path: target },
      });
      try {
        expect((await pick()).json).toMatchObject({ name: 'Dungeons/crypt.json', exists: false });
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, '{}');
        expect((await pick()).json).toMatchObject({ name: 'Dungeons/crypt.json', exists: true });
      } finally {
        await api.close();
      }
    });

    it('accepts an existing file where it lives, and refuses a shadowed same-named copy', async () => {
      const { project, engine } = await makeAssets();
      await fs.writeFile(path.join(project, 'hall.json'), '{}');
      await fs.writeFile(path.join(engine, 'hall.json'), '{}');
      const inProject = path.join(project, 'hall.json');
      const inEngine = path.join(engine, 'hall.json');
      expect(await levelPickMismatch('hall.json', inProject)).toBe(null);
      expect(await levelPickMismatch('hall.json', inEngine)).toContain('Project Content/Levels');
    });
  });
});

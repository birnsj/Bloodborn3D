/**
 * Create Project: Engine kit copy, empty Project Content, registry + active root switch.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import { Writable } from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  isUnderEngineContent,
} from '../assets/projectEngineContent.js';
import {
  __testResetAssetRoots,
  getActiveAssetsDir,
  setActiveAssetsDir,
} from '../../vite-plugins/assetFileApi.js';
import { setLevelsAssetsRoot } from '../../vite-plugins/levelFileApi.js';
import {
  __testResetProjectArtRoot,
  getActiveProjectArtDir,
  setActiveProjectArtDir,
} from '../../vite-plugins/projectArtApi.js';
import { setSkySceneAssetsRoot } from '../../vite-plugins/skySceneFileApi.js';
import {
  DEFAULT_ASSETS_DIR,
  DEFAULT_PROJECT_ART_DIR,
  ENGINE_KIT_DIR,
  TOOL_ROOT,
  __testResetProjectsWorkspace,
  __testSetProjectsWorkspace,
  createProject,
  getActiveProject,
  isAllowedProjectParentDir,
  listProjects,
  openProjectFromChosenPath,
  setActiveDefaultProject,
  setActiveProjectByDir,
  setActiveProjectBySlug,
  slugifyProjectName,
  registerProjectRootsApplicator,
} from '../../vite-plugins/projectWorkspace.js';
import {
  __testActiveAssetsMiddleware,
  wireProjectRootsApplicator,
} from '../../vite-plugins/projectsApi.js';
import { pickFolderDialog } from '../../vite-plugins/pickFolder.js';

// Each createProject copies the whole Engine Content kit (over 100 MB), so these need far more than
// the default 5 s when the rest of the suite is running.
describe('create project workspace', { timeout: 60_000 }, () => {
  let tmpRoot = null;

  beforeEach(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-projects-'));
    const projectsDir = path.join(tmpRoot, 'projects');
    const activeFile = path.join(tmpRoot, 'active-project.json');
    await fs.mkdir(projectsDir, { recursive: true });
    registerProjectRootsApplicator((descriptor) => {
      setActiveAssetsDir(descriptor.assetsDir, { allowDefault: true });
      setLevelsAssetsRoot(descriptor.assetsDir);
      setSkySceneAssetsRoot(descriptor.assetsDir);
      setActiveProjectArtDir(descriptor.projectArtDir);
    });
    __testSetProjectsWorkspace({ projectsDir, activeFile });
  });

  afterEach(async () => {
    __testResetProjectsWorkspace();
    __testResetAssetRoots();
    __testResetProjectArtRoot();
    wireProjectRootsApplicator();
    if (tmpRoot) {
      // Windows can report ENOTEMPTY for a moment while copied files are still being released.
      await fs.rm(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      tmpRoot = null;
    }
  });

  it('slugifies project names and reserves bloodbound', () => {
    expect(slugifyProjectName('My Cool Game!')).toBe('my-cool-game');
    expect(slugifyProjectName('  ')).toBe('');
  });

  it('rejects reserved parents under the tool public/assets tree', () => {
    expect(isAllowedProjectParentDir(DEFAULT_ASSETS_DIR)).toBe(false);
    expect(isAllowedProjectParentDir(path.join(tmpRoot, 'elsewhere'))).toBe(true);
  });

  it('creates under a chosen parent folder outside projects/', async () => {
    const customParent = path.join(tmpRoot, 'custom-games');
    await fs.mkdir(customParent, { recursive: true });
    const project = await createProject({ name: 'Outside', parentDir: customParent });
    expect(project.projectDir).toBe(path.join(customParent, 'outside'));
    await expect(fs.access(path.join(project.projectDir, 'project.json'))).resolves.toBeUndefined();
    await setActiveDefaultProject();
    await setActiveProjectByDir(project.projectDir);
    expect(getActiveProject().slug).toBe('outside');
    expect(path.resolve(getActiveProject().projectDir)).toBe(path.resolve(project.projectDir));
  });

  it('pickFolderDialog returns the path from the native runner', async () => {
    const chosen = await pickFolderDialog({
      platform: 'win32',
      run: async () => ({ code: 0, stdout: 'D:\\Games\\My Games\n', stderr: '' }),
    });
    expect(chosen).toBe('D:\\Games\\My Games');
    const cancelled = await pickFolderDialog({
      platform: 'win32',
      run: async () => ({ code: 0, stdout: '', stderr: '' }),
    });
    expect(cancelled).toBeNull();
  });

  it('creates Engine Content + empty Project Content and switches active roots', async () => {
    const project = await createProject({ name: 'Blank Demo' });
    expect(project.isDefault).toBe(false);
    expect(project.slug).toBe('blank-demo');
    expect(project.name).toBe('Blank Demo');

    const engineDir = path.join(project.assetsDir, ENGINE_CONTENT_ROOT);
    const projectContentDir = path.join(project.assetsDir, PROJECT_CONTENT_ROOT);
    await expect(fs.access(engineDir)).resolves.toBeUndefined();
    await expect(fs.access(path.join(engineDir, 'Controllers'))).resolves.toBeUndefined();
    await expect(fs.access(path.join(projectContentDir, 'Textures'))).resolves.toBeUndefined();
    await expect(fs.access(path.join(project.projectDir, 'project.json'))).resolves.toBeUndefined();
    await expect(fs.access(path.join(project.assetsDir, 'game-settings.json'))).resolves.toBeUndefined();
    const gameSettings = JSON.parse(
      await fs.readFile(path.join(project.assetsDir, 'game-settings.json'), 'utf8'),
    );
    expect(gameSettings.startingMap).toBeNull();
    await expect(fs.access(path.join(project.projectArtDir, '.bb-art', 'library.json'))).resolves.toBeUndefined();

    async function collectFiles(dir, base = '') {
      const out = [];
      let entries = [];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return out;
      }
      for (const ent of entries) {
        const rel = base ? `${base}/${ent.name}` : ent.name;
        if (ent.isDirectory()) out.push(...await collectFiles(path.join(dir, ent.name), rel));
        else out.push(rel);
      }
      return out;
    }
    expect(await collectFiles(projectContentDir)).toEqual([]);

    const kitFiles = (await collectFiles(ENGINE_KIT_DIR)).sort();
    const copiedEngine = (await collectFiles(engineDir)).sort();
    expect(kitFiles.length).toBeGreaterThan(3);
    expect(copiedEngine).toEqual(kitFiles);

    const registry = JSON.parse(await fs.readFile(path.join(project.assetsDir, 'registry.json'), 'utf8'));
    expect(Array.isArray(registry.assets)).toBe(true);
    expect(registry.assets.length).toBeGreaterThan(3);
    expect(registry.assets.some((a) => a.kind === 'material')).toBe(true);
    expect(registry.assets.some((a) => a.kind === 'level')).toBe(true);
    expect(registry.assets.filter((a) => a.kind === 'controller')).toHaveLength(3);
    for (const asset of registry.assets) {
      expect(
        isUnderEngineContent(asset.path) || isUnderEngineContent(asset.folder),
        `expected engine path: ${asset.path}`,
      ).toBe(true);
      expect(String(asset.path || '')).not.toMatch(/^Project Content\//);
    }

    expect(getActiveProject().slug).toBe('blank-demo');
    expect(path.resolve(getActiveAssetsDir())).toBe(path.resolve(project.assetsDir));
    expect(path.resolve(getActiveProjectArtDir())).toBe(path.resolve(project.projectArtDir));

    const listed = await listProjects();
    expect(listed.some((p) => p.slug === 'blank-demo' && p.active)).toBe(true);
    expect(listed.some((p) => p.isDefault)).toBe(true);

    await setActiveDefaultProject();
    expect(getActiveProject().isDefault).toBe(true);
    expect(path.resolve(getActiveAssetsDir())).toBe(path.resolve(DEFAULT_ASSETS_DIR));
    expect(path.resolve(getActiveProjectArtDir())).toBe(path.resolve(DEFAULT_PROJECT_ART_DIR));

    await setActiveProjectBySlug('blank-demo');
    expect(getActiveProject().slug).toBe('blank-demo');
  });

  it('rejects reserved and duplicate names', async () => {
    await expect(createProject({ name: 'BloodBound' })).rejects.toMatchObject({ code: 'NAME_RESERVED' });
    await createProject({ name: 'Once' });
    await expect(createProject({ name: 'Once' })).rejects.toMatchObject({ code: 'PROJECT_EXISTS' });
  });

  it('keeps the original createdAt when a known project is opened again', async () => {
    const project = await createProject({ name: 'Stamped' });
    const knownFile = path.join(tmpRoot, 'known-projects.json');
    const first = JSON.parse(await fs.readFile(knownFile, 'utf8')).projects
      .find((p) => p.slug === 'stamped');
    expect(first.createdAt).toBeGreaterThan(0);

    await setActiveDefaultProject();
    await new Promise((resolve) => { setTimeout(resolve, 15); });
    await setActiveProjectByDir(project.projectDir);

    const again = JSON.parse(await fs.readFile(knownFile, 'utf8')).projects
      .filter((p) => p.slug === 'stamped');
    expect(again).toHaveLength(1);
    expect(again[0].createdAt).toBe(first.createdAt);
  });

  it('opens BloodBound from the tool folder, public/, or public/assets', async () => {
    await createProject({ name: 'Other Game' });
    expect(getActiveProject().slug).toBe('other-game');

    await setActiveProjectByDir(TOOL_ROOT);
    expect(getActiveProject().isDefault).toBe(true);
    expect(path.resolve(getActiveAssetsDir())).toBe(path.resolve(DEFAULT_ASSETS_DIR));

    await setActiveProjectBySlug('other-game');
    await openProjectFromChosenPath(path.join(TOOL_ROOT, 'public'));
    expect(getActiveProject().isDefault).toBe(true);

    await setActiveProjectBySlug('other-game');
    await openProjectFromChosenPath(DEFAULT_ASSETS_DIR);
    expect(getActiveProject().isDefault).toBe(true);
  });

  it('serves /assets from the active project directory', async () => {
    const project = await createProject({ name: 'Serve Me' });
    const controllerDir = path.join(project.assetsDir, ENGINE_CONTENT_ROOT, 'Controllers');
    const controllerFiles = await fs.readdir(controllerDir);
    const sample = controllerFiles.find((f) => f.endsWith('.json'));
    expect(sample).toBeTruthy();

    const urlPath = `/assets/${ENGINE_CONTENT_ROOT}/Controllers/${encodeURIComponent(sample)}`;
    const middleware = __testActiveAssetsMiddleware();
    const chunks = [];
    const res = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(Buffer.from(chunk));
        cb();
      },
    });
    res.statusCode = 0;
    res.setHeader = () => {};

    await new Promise((resolve, reject) => {
      res.on('finish', resolve);
      middleware(
        { url: urlPath, method: 'GET' },
        res,
        () => reject(new Error('fell through to next()')),
      );
    });

    expect(res.statusCode).toBe(200);
    const disk = await fs.readFile(path.join(controllerDir, sample));
    expect(Buffer.concat(chunks).equals(disk)).toBe(true);
  });
});

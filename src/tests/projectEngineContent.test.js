import { describe, expect, it } from 'vitest';
import {
  CONTENT_SCOPE_ENGINE,
  CONTENT_SCOPE_PROJECT,
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  classifyContentScope,
  remapContentAssetPath,
  remapContentFolder,
} from '../assets/projectEngineContent.js';
import {
  ENGINE_LEVELS_FOLDER,
  PROJECT_LEVELS_FOLDER,
  levelDiskPathCandidates,
  levelPublicUrl,
  preferredLevelsFolderForName,
} from '../assets/levelRoots.js';
import { filterFoldersForEngineVisibility, isEngineContentFolder } from '../assets/contentFolders.js';

describe('projectEngineContent classifier', () => {
  it('classifies controllers, skyboxes, lensflares as engine', () => {
    expect(classifyContentScope({ kind: 'controller', folder: 'Controllers', path: 'Controllers/a.json' }))
      .toBe(CONTENT_SCOPE_ENGINE);
    expect(classifyContentScope({ kind: 'skybox', folder: 'Skyboxes', path: 'Skyboxes/a.json' }))
      .toBe(CONTENT_SCOPE_ENGINE);
    expect(classifyContentScope({ kind: 'lensflare', folder: 'Lensflares', path: 'Lensflares/a.json' }))
      .toBe(CONTENT_SCOPE_ENGINE);
  });

  it('sends gothic mansion and sandbox levels to project; tutorials/acceptance to engine', () => {
    expect(classifyContentScope({
      kind: 'level',
      name: 'acceptance-gothic-mansion',
      path: 'Levels/acceptance-gothic-mansion.json',
      folder: 'Levels',
    })).toBe(CONTENT_SCOPE_PROJECT);
    expect(classifyContentScope({
      kind: 'level',
      name: 'test-room',
      path: 'Levels/test-room.json',
      folder: 'Levels',
    })).toBe(CONTENT_SCOPE_PROJECT);
    expect(classifyContentScope({
      kind: 'level',
      name: 'empty',
      path: 'Levels/tutorials/empty.json',
      folder: 'Levels/tutorials',
    })).toBe(CONTENT_SCOPE_ENGINE);
    expect(classifyContentScope({
      kind: 'level',
      name: 'acceptance-lighting',
      path: 'Levels/acceptance-lighting.json',
      folder: 'Levels',
    })).toBe(CONTENT_SCOPE_ENGINE);
  });

  it('keeps Starburst Flare Copy in project', () => {
    expect(classifyContentScope({
      kind: 'lensflare',
      name: 'Starburst Flare Copy',
      path: 'Lensflares/starburst-copy.json',
      folder: 'Lensflares',
    })).toBe(CONTENT_SCOPE_PROJECT);
  });

  it('remaps folders and flat kind-bucket paths under content roots', () => {
    expect(remapContentFolder('Textures/Walls', CONTENT_SCOPE_PROJECT))
      .toBe(`${PROJECT_CONTENT_ROOT}/Textures/Walls`);
    expect(remapContentFolder('Controllers', CONTENT_SCOPE_ENGINE))
      .toBe(`${ENGINE_CONTENT_ROOT}/Controllers`);
    expect(remapContentAssetPath('textures/a.png', 'Textures', `${PROJECT_CONTENT_ROOT}/Textures`))
      .toBe(`${PROJECT_CONTENT_ROOT}/Textures/a.png`);
    expect(remapContentAssetPath(
      'Controllers/controller_firstPerson.json',
      'Controllers',
      `${ENGINE_CONTENT_ROOT}/Controllers`,
    )).toBe(`${ENGINE_CONTENT_ROOT}/Controllers/controller_firstPerson.json`);
  });
});

describe('levelRoots', () => {
  it('prefers Engine for tutorials/acceptance and Project for game levels', () => {
    expect(preferredLevelsFolderForName('tutorials/empty.json')).toBe(ENGINE_LEVELS_FOLDER);
    expect(preferredLevelsFolderForName('acceptance-lighting.json')).toBe(ENGINE_LEVELS_FOLDER);
    expect(preferredLevelsFolderForName('acceptance-gothic-mansion.json')).toBe(PROJECT_LEVELS_FOLDER);
    expect(preferredLevelsFolderForName('test-room')).toBe(PROJECT_LEVELS_FOLDER);
  });

  it('builds preferred public URLs under content roots', () => {
    expect(levelPublicUrl('test-room')).toBe('/assets/Project%20Content/Levels/test-room.json');
    expect(levelPublicUrl('tutorials/empty.json')).toBe('/assets/Engine%20Content/Levels/tutorials/empty.json');
    expect(levelDiskPathCandidates('test-room')[0]).toBe(`${PROJECT_LEVELS_FOLDER}/test-room.json`);
  });
});

describe('shipped BloodBound content roots', () => {
  it('keeps registry folders and assets under Project Content or Engine Content', async () => {
    const { readFileSync } = await import('node:fs');
    const registry = JSON.parse(readFileSync(new URL('../../public/assets/registry.json', import.meta.url), 'utf8'));
    const roots = [...new Set((registry.folders || []).filter((f) => !String(f).includes('/')))];
    expect(roots.sort()).toEqual(['Engine Content', 'Project Content']);
    const stray = (registry.assets || []).filter((asset) => {
      const folder = String(asset.folder || '');
      const path = String(asset.path || '');
      const underRoot = (value) => value === 'Project Content' || value.startsWith('Project Content/')
        || value === 'Engine Content' || value.startsWith('Engine Content/');
      return (folder && !underRoot(folder)) || (path && !path.startsWith('previews/') && !underRoot(path));
    });
    expect(stray.map((a) => a.id)).toEqual([]);
  });
});

describe('Engine Content visibility filter', () => {
  it('hides Engine Content branches when toggled off', () => {
    const folders = [
      'Project Content',
      'Project Content/Meshes',
      'Engine Content',
      'Engine Content/Controllers',
    ];
    expect(isEngineContentFolder('Engine Content/Controllers')).toBe(true);
    expect(filterFoldersForEngineVisibility(folders, false)).toEqual([
      'Project Content',
      'Project Content/Meshes',
    ]);
    expect(filterFoldersForEngineVisibility(folders, true)).toEqual(folders);
  });
});

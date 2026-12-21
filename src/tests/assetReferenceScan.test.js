/**
 * Disk scanner behind /api/asset-references: always reflects the project on disk, tolerates broken
 * documents, and is scoped to the roots it is given (project switch).
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';
import { GAME_SETTINGS_NODE_ID, createDependencyIndex } from '../assets/assetDependencies.js';
import { GAME_SETTINGS_REL } from '../core/gameSettings.js';

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-refs-'));
  dirs.push(d);
  return d;
}
function write(root, rel, value) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}
afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop(), { recursive: true, force: true });
});

function projectOf(name, usesMaterial = 'mat_a') {
  const root = tmp();
  const registry = {
    assets: [
      { id: 'tex_a', kind: 'texture', name: 'A', folder: 'Project Content/Textures', path: 'Project Content/Textures/a.png' },
      { id: 'mat_a', kind: 'material', name: 'Mat A', folder: 'Project Content/Materials', path: 'Project Content/Materials/mat_a.json' },
      { id: 'level_main', kind: 'level', name: 'main', folder: 'Project Content/Levels', path: 'Project Content/Levels/main.json', meta: { levelFile: 'main.json' } },
    ],
  };
  write(root, 'Project Content/Materials/mat_a.json', { id: 'mat_a', baseColorMapId: 'tex_a' });
  write(root, 'Project Content/Levels/main.json', { actors: [{ components: [{ materialId: usesMaterial }] }] });
  write(root, GAME_SETTINGS_REL, { startingMap: 'main.json' });
  return { root, registry, name };
}

describe('scanAssetReferences', () => {
  it('builds the graph from the files on disk', async () => {
    const { root, registry } = projectOf('p');
    const index = createDependencyIndex(await scanAssetReferences({ registry, assetsDir: root }));
    expect(index.referencersOf('tex_a').map((r) => r.id)).toEqual(['mat_a']);
    expect(index.referencersOf('mat_a').map((r) => r.id)).toEqual(['level_main']);
    expect(index.referencersOf('level_main').map((r) => r.id)).toEqual([GAME_SETTINGS_NODE_ID]);
  });

  it('reflects an edit on the next scan without any stored index', async () => {
    const { root, registry } = projectOf('p');
    write(root, 'Project Content/Levels/main.json', { actors: [{ components: [{ materialId: 'mat_gone' }] }] });
    const index = createDependencyIndex(await scanAssetReferences({ registry, assetsDir: root }));
    expect(index.usageCount('mat_a')).toBe(0);
    expect(index.missingOf('level_main').map((m) => m.id)).toEqual(['mat_gone']);
  });

  it('is scoped to the project it is given', async () => {
    const a = projectOf('a', 'mat_a');
    const b = projectOf('b', 'mat_other');
    const ia = createDependencyIndex(await scanAssetReferences({ registry: a.registry, assetsDir: a.root }));
    const ib = createDependencyIndex(await scanAssetReferences({ registry: b.registry, assetsDir: b.root }));
    expect(ia.usageCount('mat_a')).toBe(1);
    expect(ib.usageCount('mat_a')).toBe(0);
  });

  it('keeps going when a document is missing or not JSON, and says so', async () => {
    const { root, registry } = projectOf('p');
    write(root, 'Project Content/Materials/mat_a.json', '{ not json');
    fs.rmSync(path.join(root, 'Project Content/Levels/main.json'));
    const graph = await scanAssetReferences({ registry, assetsDir: root });
    // (normalizeRegistry also adds the built-in play controllers, whose files this temp project lacks.)
    const ids = graph.unreadable.map((u) => u.id);
    expect(ids).toContain('level_main');
    expect(ids).toContain('mat_a');
    expect(graph.nodes.map((n) => n.id)).toContain('tex_a');
  });

  it('refuses registry paths that escape the project root', async () => {
    const { root, registry } = projectOf('p');
    const outside = tmp();
    write(outside, 'secret.json', { materialId: 'tex_a' });
    registry.assets.push({ id: 'mat_evil', kind: 'material', name: 'evil', folder: 'Project Content/Materials', path: `../${path.basename(outside)}/secret.json` });
    const graph = await scanAssetReferences({ registry, assetsDir: root });
    expect(graph.unreadable.map((u) => u.id)).toContain('mat_evil');
    expect(createDependencyIndex(graph).dependenciesOf('mat_evil')).toEqual([]);
  });

  it('follows a skybox to its sky scene and reads characters and animations', async () => {
    const root = tmp();
    const registry = {
      assets: [
        { id: 'sky_a', kind: 'skybox', name: 'Sky', folder: 'Engine Content/Skyboxes', path: 'Engine Content/Skyboxes/sky_a.json' },
        { id: 'mesh_a', kind: 'mesh', name: 'Cloud', folder: 'Engine Content/Meshes', path: 'Engine Content/Meshes/mesh_a.glb' },
      ],
    };
    write(root, 'Engine Content/Skyboxes/sky_a.json', { id: 'sky_a', skySceneLevel: 'scene_a' });
    write(root, 'Engine Content/Skyboxes/scene_a.json', { actors: [{ components: [{ assetId: 'mesh_a' }] }] });
    const chars = tmp();
    const anims = tmp();
    write(chars, 'char_a.json', { id: 'char_a', name: 'Hero', meshAssetId: 'mesh_a' });
    write(anims, 'anim_a.json', { id: 'anim_a', name: 'Walk', characterId: 'char_a' });
    const index = createDependencyIndex(await scanAssetReferences({
      registry, assetsDir: root, charactersDir: chars, animationsDir: anims,
    }));
    expect(index.dependenciesOf('sky_a').map((d) => d.id)).toContain('mesh_a');
    expect(index.referencersOf('mesh_a').map((r) => r.id).sort()).toEqual(['char_a', 'sky_a']);
    expect(index.referencersOf('char_a').map((r) => r.id)).toEqual(['anim_a']);
  });

  it('reads a character Prefab as that character\'s dependencies', async () => {
    const chars = tmp();
    write(chars, 'char_a.json', { id: 'char_a', name: 'Hero', meshAssetId: 'mesh_a', prefabId: 'prefab_char_a' });
    write(chars, 'prefabs/prefab_char_a.json', {
      schemaVersion: 1,
      id: 'prefab_char_a',
      type: 'prefab',
      actors: [{ id: 'tpl_a', components: [{ particleAssetId: 'fx_a' }] }],
    });
    const registry = {
      assets: [
        { id: 'mesh_a', kind: 'mesh', name: 'Body', folder: 'Meshes', path: 'Meshes/mesh_a.glb' },
        { id: 'fx_a', kind: 'particle', name: 'Fire', folder: 'Particles', path: 'Particles/fx_a.json' },
      ],
    };
    const assets = tmp();
    write(assets, 'Particles/fx_a.json', { id: 'fx_a' });
    const index = createDependencyIndex(await scanAssetReferences({
      registry, assetsDir: assets, charactersDir: chars,
    }));
    expect(index.dependenciesOf('char_a').map((d) => d.id).sort()).toEqual(['fx_a', 'mesh_a']);
    expect(index.dependenciesOf('char_a').map((d) => d.id)).not.toContain('prefab_char_a');
  });
});

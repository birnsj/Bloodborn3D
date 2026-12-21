/**
 * Each Skybox owns `<id>-scene`. Duplicate copies that file. Shared scenes migrate
 * onto extra owners. Leftover character maps stay editor-only and migrate into Prefabs.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ownedSkySceneLevel, skyboxDefinitionForDuplicate } from '../skybox/SkyboxDefinition.js';
import { migrateOwnedSkyScenes, copyOwnedSkySceneFromSource, deleteSkySceneIfUnused } from '../../vite-plugins/ownedSkyScenes.js';
import { characterMapRelPath, isCharacterMapPath } from '../characters/characterMap.js';
import { checkPackagePath } from '../assets/gamePackagePlan.js';
import {
  copyCharacterMap,
  deleteCharacterMap,
  loadOrCreateCharacterMap,
  writeCharacterMap,
} from '../../vite-plugins/characterMapFiles.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';

const dirs = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tmp() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-owned-'));
  dirs.push(dir);
  return dir;
}

describe('owned sky maps', () => {
  it('derives an exclusive scene name from the skybox id', () => {
    expect(ownedSkySceneLevel('sky_studio_hdr')).toBe('sky_studio_hdr-scene');
    expect(skyboxDefinitionForDuplicate({ id: 'sky_a', skySceneLevel: 'shared' }).skySceneLevel).toBeNull();
  });

  it('copies a shared sky scene onto each extra owner', async () => {
    const assets = await tmp();
    const skyDir = path.join(assets, 'Engine Content', 'Skyboxes');
    await fs.mkdir(skyDir, { recursive: true });
    await fs.writeFile(path.join(skyDir, 'sky_a.json'), JSON.stringify({
      type: 'skybox', id: 'sky_a', name: 'A', skySceneLevel: 'shared-scene',
    }));
    await fs.writeFile(path.join(skyDir, 'sky_b.json'), JSON.stringify({
      type: 'skybox', id: 'sky_b', name: 'B', skySceneLevel: 'shared-scene',
    }));
    await fs.writeFile(path.join(skyDir, 'shared-scene.json'), JSON.stringify({
      schemaVersion: 2, name: 'shared-scene', actors: [],
    }));
    await fs.writeFile(path.join(assets, 'registry.json'), JSON.stringify({
      assets: [
        { id: 'sky_a', kind: 'skybox', path: 'Engine Content/Skyboxes/sky_a.json', meta: { skySceneLevel: 'shared-scene' } },
        { id: 'sky_b', kind: 'skybox', path: 'Engine Content/Skyboxes/sky_b.json', meta: { skySceneLevel: 'shared-scene' } },
      ],
    }));
    const changed = await migrateOwnedSkyScenes(assets);
    expect(changed).toBe(2);
    const a = JSON.parse(await fs.readFile(path.join(skyDir, 'sky_a.json'), 'utf8'));
    const b = JSON.parse(await fs.readFile(path.join(skyDir, 'sky_b.json'), 'utf8'));
    expect(a.skySceneLevel).toBe('sky_a-scene');
    expect(b.skySceneLevel).toBe('sky_b-scene');
    expect(JSON.parse(await fs.readFile(path.join(skyDir, 'sky_a-scene.json'), 'utf8')).actors).toEqual([]);
    expect(JSON.parse(await fs.readFile(path.join(skyDir, 'sky_b-scene.json'), 'utf8')).name).toBe('sky_b-scene');
  });

  it('copies the source map onto a duplicate skybox id', async () => {
    const assets = await tmp();
    const skyDir = path.join(assets, 'Engine Content', 'Skyboxes');
    await fs.mkdir(skyDir, { recursive: true });
    await fs.writeFile(path.join(skyDir, 'sky_src.json'), JSON.stringify({
      type: 'skybox', id: 'sky_src', name: 'Src', skySceneLevel: 'sky_src-scene',
    }));
    await fs.writeFile(path.join(skyDir, 'sky_src-scene.json'), JSON.stringify({
      schemaVersion: 2, name: 'sky_src-scene', actors: [{ id: 'a1' }],
    }));
    const owned = await copyOwnedSkySceneFromSource({
      assetsDir: assets,
      sourceSkyboxId: 'sky_src',
      newSkyboxId: 'sky_copy',
    });
    expect(owned).toBe('sky_copy-scene');
    const copied = JSON.parse(await fs.readFile(path.join(skyDir, 'sky_copy-scene.json'), 'utf8'));
    expect(copied.actors).toEqual([{ id: 'a1' }]);
  });

  it('does not invent a scene file when the source skybox has no map', async () => {
    const assets = await tmp();
    const skyDir = path.join(assets, 'Engine Content', 'Skyboxes');
    await fs.mkdir(skyDir, { recursive: true });
    await fs.writeFile(path.join(skyDir, 'sky_bare.json'), JSON.stringify({
      type: 'skybox', id: 'sky_bare', name: 'Bare', skySceneLevel: null,
    }));
    const owned = await copyOwnedSkySceneFromSource({
      assetsDir: assets,
      sourceSkyboxId: 'sky_bare',
      newSkyboxId: 'sky_bare_copy',
    });
    expect(owned).toBeNull();
  });

  it('deletes an unused owned sky map and keeps one that another skybox still uses', async () => {
    const assets = await tmp();
    const skyDir = path.join(assets, 'Engine Content', 'Skyboxes');
    await fs.mkdir(skyDir, { recursive: true });
    await fs.writeFile(path.join(skyDir, 'shared-scene.json'), JSON.stringify({
      schemaVersion: 2, name: 'shared-scene', actors: [],
    }));
    await fs.writeFile(path.join(skyDir, 'sky_keep.json'), JSON.stringify({
      type: 'skybox', id: 'sky_keep', name: 'Keep', skySceneLevel: 'shared-scene',
    }));
    expect(await deleteSkySceneIfUnused({ assetsDir: assets, sceneName: 'shared-scene' })).toBe(false);
    await fs.unlink(path.join(skyDir, 'sky_keep.json'));
    expect(await deleteSkySceneIfUnused({ assetsDir: assets, sceneName: 'shared-scene' })).toBe(true);
    await expect(fs.access(path.join(skyDir, 'shared-scene.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('leftover character maps', () => {
  it('keeps leftover map files out of a game package', () => {
    expect(characterMapRelPath('char_a')).toBe('characters/maps/char_a.json');
    expect(isCharacterMapPath('characters/maps/char_a.json')).toBe(true);
    expect(checkPackagePath('characters/maps/char_a.json').ok).toBe(false);
    expect(checkPackagePath('characters/char_a.json').ok).toBe(true);
  });

  it('creates, saves, copies and deletes a leftover character map', async () => {
    const root = await tmp();
    const created = await loadOrCreateCharacterMap(root, 'char_a');
    expect(created.actors).toEqual([]);
    created.actors = [];
    created.name = 'char_a-map';
    await writeCharacterMap(root, 'char_a', created);
    await copyCharacterMap(root, 'char_a', 'char_b');
    const copied = await loadOrCreateCharacterMap(root, 'char_b');
    expect(copied.name).toBe('char_b-map');
    await deleteCharacterMap(root, 'char_a');
    await expect(fs.access(path.join(root, 'maps', 'char_a.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  });
});

describe('owned map session', () => {
  it('places a mesh on its own world and undoes it', () => {
    const session = createOwnedMapSession({ allowSkyboxActor: true });
    session.loadEmpty('char-map');
    const actor = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 0, z: 0 });
    expect(actor).toBeTruthy();
    expect(session.world.actors).toHaveLength(1);
    session.undo();
    expect(session.world.actors).toHaveLength(0);
  });
});

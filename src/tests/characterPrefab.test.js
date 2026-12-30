import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { createCharacterDoc, normalizeCharacter } from '../characters/characterSchema.js';
import {
  characterPrefabEditState,
  characterPrefabFromMap,
  characterPrefabRelPath,
  isCharacterPrefabPath,
  levelDataFromPrefab,
  ownedCharacterPrefabId,
  prefabFromWorld,
} from '../characters/characterPrefab.js';
import { createCharacterPrefabMeshActor } from '../characters/characterPrefabMesh.js';
import { createPrefabSocket } from '../prefabs/prefabSockets.js';
import { createStaticMeshActor } from '../editor/meshFactory.js';
import {
  copyCharacterPrefab,
  deleteCharacterPrefab,
  loadOrCreateCharacterPrefab,
  writeCharacterPrefab,
} from '../../vite-plugins/characterPrefabFiles.js';
import { writeCharacterMap } from '../../vite-plugins/characterMapFiles.js';
import { checkPackagePath } from '../assets/gamePackagePlan.js';

const dirs = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function tmp() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-char-prefab-'));
  dirs.push(dir);
  return dir;
}

describe('character prefab', () => {
  it('derives a global prefab id and ships the prefab path', () => {
    expect(ownedCharacterPrefabId('char_a')).toBe('prefab_char_a');
    expect(characterPrefabRelPath('prefab_char_a')).toBe('characters/prefabs/prefab_char_a.json');
    expect(isCharacterPrefabPath('characters/prefabs/prefab_char_a.json')).toBe(true);
    expect(checkPackagePath('characters/prefabs/prefab_char_a.json').ok).toBe(true);
    expect(checkPackagePath('characters/maps/char_a.json').ok).toBe(false);
  });

  it('migrates a v1 character onto prefabId without dropping mesh fields', () => {
    const doc = normalizeCharacter({
      schemaVersion: 1,
      id: 'char_a',
      name: 'Guard',
      meshAssetId: 'mesh_a',
    });
    expect(doc.schemaVersion).toBe(2);
    expect(doc.prefabId).toBe('prefab_char_a');
    expect(doc.meshAssetId).toBe('mesh_a');
  });

  it('round-trips world actors through a Character Prefab', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    world.addActor(createStaticMeshActor({
      assetId: 'mesh_crate',
      name: 'Crate',
      position: { x: 80, y: 0, z: 80 },
    }));
    const prefab = prefabFromWorld(world, { id: 'prefab_char_a', name: 'Guard' });
    expect(prefab.type).toBe('prefab');
    expect(prefab.actors).toHaveLength(1);
    const level = levelDataFromPrefab(prefab, 'Guard');
    expect(level.actors).toHaveLength(1);
    expect(level.actors[0].components.some((c) => c.assetId === 'mesh_crate')).toBe(true);
  });

  it('keeps sockets and unassigned mesh actors through save and reopen', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    const body = createCharacterPrefabMeshActor({ skeletal: true, name: 'Armor' });
    const child = createCharacterPrefabMeshActor({
      skeletal: false,
      name: 'Pack',
      parentId: body.id,
    });
    world.addActor(body);
    world.addActor(child);
    const socket = createPrefabSocket({ name: 'Grip', parentId: body.id });
    const prefab = prefabFromWorld(world, {
      id: 'prefab_char_a',
      name: 'Guard',
      sockets: [socket],
    });
    expect(prefab.actors).toHaveLength(2);
    expect(prefab.sockets).toHaveLength(1);
    expect(prefab.actors.find((actor) => actor.id === child.id).parentId).toBe(body.id);
    const loaded = characterPrefabEditState(prefab, 'Guard');
    expect(loaded.level.actors).toHaveLength(2);
    expect(loaded.sockets).toHaveLength(1);
    expect(loaded.sockets[0].parentId).toBe(
      loaded.level.actors.find((actor) => actor.name === 'Armor').id,
    );
    expect(loaded.level.actors.find((actor) => actor.name === 'Pack').parentId).toBe(
      loaded.level.actors.find((actor) => actor.name === 'Armor').id,
    );
    expect(loaded.level.actors.find((actor) => actor.name === 'Armor').tags).toContain('skeletal');
    expect(loaded.level.actors.find((actor) => actor.name === 'Pack').components
      .find((component) => component.type === 'StaticMesh').assetId).toBeNull();
  });

  it('migrates a leftover character map into a Prefab on first load', async () => {
    const root = await tmp();
    const character = createCharacterDoc({ id: 'char_a', name: 'Guard', meshAssetId: 'mesh_a' });
    await writeCharacterMap(root, 'char_a', {
      schemaVersion: 2,
      name: 'char_a-map',
      actors: [{
        id: 'actor_fx',
        name: 'Flame',
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
        components: [{ id: 'comp_fx', type: 'ParticleEmitter', particleAssetId: 'fx_a' }],
      }],
    });
    const prefab = await loadOrCreateCharacterPrefab(root, character);
    expect(prefab.id).toBe('prefab_char_a');
    expect(prefab.actors).toHaveLength(1);
    expect(characterPrefabFromMap({ actors: prefab.actors }, { id: 'prefab_char_a', name: 'Guard' }).actors).toHaveLength(1);
    await copyCharacterPrefab(root, character, { ...character, id: 'char_b', prefabId: 'prefab_char_b', name: 'Guard Copy' });
    const copied = await loadOrCreateCharacterPrefab(root, { id: 'char_b', prefabId: 'prefab_char_b', name: 'Guard Copy' });
    expect(copied.actors).toHaveLength(1);
    await deleteCharacterPrefab(root, 'prefab_char_a');
    await writeCharacterPrefab(root, 'prefab_char_b', copied);
  });
});

import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { PlayerSpawnComponent } from '../components/PlayerSpawnComponent.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';
import { SetPlayerSpawnPropertiesCommand } from '../editor/history/commands.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { createPrefabInstance, resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { createDefaultPlayerBlock, PLAYER_PREFAB_ID } from '../prefabs/playerPrefab.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';

describe('PlayerSpawn Player prefab assignment', () => {
  it('round-trips playerPrefabId and keeps legacy Character assignments', () => {
    const spawn = new PlayerSpawnComponent({
      characterId: 'char_legacy',
      playerPrefabId: 'prefab_player_child',
    });
    expect(spawn.toJSON()).toMatchObject({
      characterId: 'char_legacy',
      playerPrefabId: 'prefab_player_child',
    });
    expect(PlayerSpawnComponent.fromJSON({ type: 'PlayerSpawn' }).playerPrefabId).toBeNull();
    expect(PlayerSpawnComponent.fromJSON({ playerPrefabId: '' }).playerPrefabId).toBeNull();

    const world = new World({ name: 'spawn-player', schemaVersion: 2 });
    world.addActor(new Actor({
      id: 'spawn',
      name: 'Player Start',
      components: [spawn],
    }));
    const json = serializeLevel(world);
    const loaded = deserializeLevel(json);
    const next = loaded.getActor('spawn').getComponent('PlayerSpawn');
    expect(next.playerPrefabId).toBe('prefab_player_child');
    expect(next.characterId).toBe('char_legacy');
  });

  it('clears the assignment and undoes through HistoryStack', () => {
    const world = new World({ name: 'spawn-undo' });
    world.addActor(new Actor({
      id: 'spawn',
      components: [new PlayerSpawnComponent({ playerPrefabId: 'prefab_player' })],
    }));
    const history = new HistoryStack();
    history.execute(new SetPlayerSpawnPropertiesCommand({
      world,
      actorId: 'spawn',
      before: { playerPrefabId: 'prefab_player' },
      after: { playerPrefabId: null },
      label: 'Clear player prefab',
    }));
    expect(world.getActor('spawn').getComponent('PlayerSpawn').playerPrefabId).toBeNull();
    history.undo();
    expect(world.getActor('spawn').getComponent('PlayerSpawn').playerPrefabId).toBe('prefab_player');
    history.redo();
    expect(world.getActor('spawn').getComponent('PlayerSpawn').playerPrefabId).toBeNull();
  });

  it('tracks playerPrefabId and includes inherited Player prefabs', () => {
    const refs = extractAssetReferences({
      actors: [{ components: [{ type: 'PlayerSpawn', playerPrefabId: PLAYER_PREFAB_ID }] }],
    }, { ownerId: 'level_spawn' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`)).toEqual([`playerPrefabId:${PLAYER_PREFAB_ID}`]);

    const parent = normalizePrefabDefinition({
      id: PLAYER_PREFAB_ID,
      name: 'Player',
      player: createDefaultPlayerBlock(),
      actors: [],
    });
    const child = createPrefabInstance(parent, { id: 'prefab_player_child', name: 'Hero' });
    expect(parent.player).toBeTruthy();
    expect(resolvePrefabInstance(child, parent).definition.player).toBeTruthy();
    const plain = normalizePrefabDefinition({ id: 'prefab_plain', name: 'Plain', actors: [] });
    expect(plain.player).toBeFalsy();
  });
});

import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import {
  createPrefabInstance,
  prefabInstanceForDisk,
  resolvePrefabInstance,
  setOverride,
} from '../prefabs/prefabInstance.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import {
  DEFAULT_ENEMY_CONTROLLER_ASSET_ID,
  ENEMY_PREFAB_ID,
  createDefaultEnemyBlock,
} from '../prefabs/enemyPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createDefaultPlayerBlock, PLAYER_PREFAB_ID } from '../prefabs/playerPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { classifyContentScope } from '../assets/projectEngineContent.js';
import { World } from '../core/World.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PROJECT_ENEMY_ID = 'prefab_a26e649f-4535-4e41-af22-814527ae38f7';

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

describe('prefab Enemy block', () => {
  it('defaults to a third-person controller and no starting weapon', () => {
    expect(createDefaultEnemyBlock()).toEqual({
      controllerAssetId: DEFAULT_ENEMY_CONTROLLER_ASSET_ID,
      characterId: '',
      startingWeaponPrefabId: '',
      weaponAttach: {
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      dropWeaponOnDeath: true,
      accuracy: 40,
      movementSpeedMultiplier: 0.7,
      reactionTime: 0.5,
      fireInterval: 1,
      detectionRange: 2000,
      stopDistance: 180,
    });
    const plain = normalizePrefabDefinition({ id: 'prefab_plain', name: 'Plain', actors: [] });
    expect(plain.enemy).toBeUndefined();
  });

  it('ships Engine Enemy beside Player and keeps the Project Enemy id as a child', () => {
    const engineEnemy = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/prefab_enemy.json'));
    const player = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/prefab_player.json'));
    const child = normalizePrefabDefinition(readJson(`public/assets/Project Content/Prefabs/${PROJECT_ENEMY_ID}.json`));
    expect(engineEnemy.id).toBe(ENEMY_PREFAB_ID);
    expect(engineEnemy.parentId).toBeNull();
    expect(engineEnemy.player).toBeUndefined();
    expect(engineEnemy.enemy.controllerAssetId).toBe(DEFAULT_ENEMY_CONTROLLER_ASSET_ID);
    expect(engineEnemy.enemy.characterId).toBe('');
    expect(engineEnemy.health).toEqual(createDefaultHealthBlock({ health: 100 }));
    expect(player.enemy).toBeUndefined();
    expect(player.player).toEqual(createDefaultPlayerBlock());
    expect(child.parentId).toBe(ENEMY_PREFAB_ID);
    expect(child.actors).toEqual([]);
    const resolved = resolvePrefabInstance(child, engineEnemy).definition;
    expect(resolved.enemy.characterId).toBe('char_5168eabbe8e0');
    expect(resolved.enemy.startingWeaponPrefabId).toBe('prefab_weapon_pistol_blockout');
    expect(resolved.enemy.accuracy).toBe(40);
    expect(resolved.enemy.dropWeaponOnDeath).toBe(true);
    expect(resolved.health.health).toBe(50);
    expect(engineEnemy.enemy.startingWeaponPrefabId).toBe('');
    expect(engineEnemy.health.health).toBe(100);
    expect(resolved.actors[0].components[0].characterId).toBe('char_5168eabbe8e0');
    expect(resolved.actors[0].components[0].animationId).toBe('anim_15061e69f8f0');
    expect(resolved.actors[0].components[0].materialId).toBe('mat_enemy_flesh');
    const disk = prefabInstanceForDisk(child);
    expect(disk.enemy).toBeUndefined();
    expect(disk.overrides['enemy.characterId']).toBe('char_5168eabbe8e0');
    expect(disk.overrides['enemy.startingWeaponPrefabId']).toBe('prefab_weapon_pistol_blockout');
    expect(disk.overrides['health.health']).toBe(50);
  });

  it('keeps Engine Enemy free of Project Content references', () => {
    const engineEnemy = readJson('public/assets/Engine Content/Prefabs/prefab_enemy.json');
    const refs = extractAssetReferences(engineEnemy, { ownerId: ENEMY_PREFAB_ID, ownerKind: 'prefab' });
    const registry = readJson('public/assets/registry.json');
    for (const ref of refs) {
      const asset = registry.assets.find((row) => row.id === ref.targetId);
      if (!asset) continue;
      expect(classifyContentScope(asset)).not.toBe('project');
    }
  });

  it('places two independent Project Enemy instances', () => {
    const engineEnemy = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/prefab_enemy.json'));
    const child = resolvePrefabInstance(
      readJson(`public/assets/Project Content/Prefabs/${PROJECT_ENEMY_ID}.json`),
      engineEnemy,
    ).definition;
    const world = new World({ name: 'Combat', schemaVersion: 2 });
    const getDefinition = (id) => (id === child.id ? child : id === engineEnemy.id ? engineEnemy : null);
    const first = instantiatePrefab(child, world, { getDefinition, position: { x: -225, y: 25, z: -50 } });
    const second = instantiatePrefab(child, world, { getDefinition, position: { x: 225, y: 25, z: -50 } });
    expect(first.rootActorIds).toHaveLength(1);
    expect(second.rootActorIds).toHaveLength(1);
    expect(first.instanceId).not.toBe(second.instanceId);
    expect(world.getActor(first.rootActorIds[0]).prefab.prefabId).toBe(PROJECT_ENEMY_ID);
    expect(world.getActor(second.rootActorIds[0]).prefab.prefabId).toBe(PROJECT_ENEMY_ID);
  });

  it('inherits Enemy and stores a sparse character override', () => {
    const parent = normalizePrefabDefinition({
      id: ENEMY_PREFAB_ID,
      name: 'Enemy',
      actors: [],
      health: createDefaultHealthBlock({ health: 100 }),
      enemy: createDefaultEnemyBlock(),
    });
    let child = createPrefabInstance(parent, { id: PROJECT_ENEMY_ID, name: 'Enemy' });
    child = setOverride(child, 'enemy.characterId', 'char_5168eabbe8e0', parent);
    child = setOverride(child, 'enemy.accuracy', 55, parent);
    child = setOverride(child, 'enemy.dropWeaponOnDeath', false, parent);
    expect(child.overrides).toEqual({
      'enemy.characterId': 'char_5168eabbe8e0',
      'enemy.accuracy': 55,
      'enemy.dropWeaponOnDeath': false,
    });
    expect(resolvePrefabInstance(child, parent).definition.enemy.characterId).toBe('char_5168eabbe8e0');
    expect(resolvePrefabInstance(child, parent).definition.enemy.accuracy).toBe(55);
    expect(resolvePrefabInstance(child, parent).definition.enemy.dropWeaponOnDeath).toBe(false);
    expect(PLAYER_PREFAB_ID).toBe('prefab_player');
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { createDefaultEnemyBlock, ENEMY_PREFAB_ID } from '../prefabs/enemyPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';
import { PhysicsWorld, PHYSICS_FIXED_DT, ensureRapier } from '../runtime/PhysicsWorld.js';
import { createEnemyPlaySystem } from '../runtime/play/enemyPlaySystem.js';
import { createNpcPlaySystem } from '../runtime/play/npcPlaySystem.js';
import { playControllerDefinition } from '../assets/playControllerAssets.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const canvas = { addEventListener() {}, removeEventListener() {} };

function enemyParent() {
  return normalizePrefabDefinition({
    id: ENEMY_PREFAB_ID,
    name: 'Enemy',
    health: createDefaultHealthBlock({ health: 100 }),
    enemy: createDefaultEnemyBlock(),
    actors: [{
      id: 'tpl_enemy',
      name: 'Enemy',
      parentId: null,
      transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      components: [{
        id: 'npc',
        type: 'NpcCharacter',
        enabled: true,
        characterId: 'char_keeper',
        animationId: 'anim_jump',
        loop: true,
        materialId: 'mat_enemy_flesh',
      }],
    }],
    rootTemplateIds: ['tpl_enemy'],
  });
}

async function combatWorld() {
  const parent = enemyParent();
  const world = new World({ name: 'Combat', schemaVersion: 2 });
  const floor = createBrushFromBounds({
    kind: 'box',
    min: { x: -800, y: -20, z: -800 },
    max: { x: 800, y: 0, z: 800 },
    gridSize: 25,
    name: 'Floor',
    operation: 'add',
  });
  floor.id = 'floor';
  world.addActor(floor);
  const getDefinition = (id) => (id === parent.id ? parent : null);
  instantiatePrefab(parent, world, { getDefinition, position: { x: -225, y: 0, z: -400 } });
  instantiatePrefab(parent, world, { getDefinition, position: { x: 225, y: 0, z: -400 } });
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
  return { world, physics, parent };
}

describe('Enemy Play system', () => {
  beforeAll(async () => {
    await ensureRapier();
  });

  it('spawns two independent Enemy pawns and walks them toward the player', async () => {
    const { world, physics } = await combatWorld();
    const scene = new THREE.Scene();
    const sys = await createEnemyPlaySystem({
      scene,
      world,
      physics,
      canvas,
      assetResolver: {
        getPrefabDefinition: async (id) => (id === ENEMY_PREFAB_ID ? enemyParent() : null),
      },
      resolveController: async () => playControllerDefinition('thirdPerson'),
      resolveCharacter: async () => null,
      isCurrent: () => true,
    });
    expect(sys.list()).toHaveLength(2);
    const ids = sys.list().map((row) => row.actorId);
    expect(physics.getPawnBody(ids[0])).toBeTruthy();
    expect(physics.getPawnBody(ids[1])).toBeTruthy();
    expect(physics.getPawnBody(ids[0])).not.toBe(physics.playerBody);

    const start = ids.map((id) => physics.getPawnPositionMeters(id).z);
    for (let i = 0; i < 90; i += 1) {
      sys.update(PHYSICS_FIXED_DT);
      physics.step(PHYSICS_FIXED_DT);
      sys.afterStep(PHYSICS_FIXED_DT);
    }
    const after = ids.map((id) => physics.getPawnPositionMeters(id).z);
    expect(after[0]).toBeGreaterThan(start[0]);
    expect(after[1]).toBeGreaterThan(start[1]);
    const player = physics.getPlayerPositionMeters();
    for (const id of ids) {
      const pos = physics.getPawnPositionMeters(id);
      expect(Math.hypot(pos.x - player.x, pos.z - player.z)).toBeGreaterThan(1.2);
    }
    sys.dispose();
    physics.dispose();
  });

  it('does not spawn standing NPCs for Enemy prefab instances', async () => {
    const { world, physics } = await combatWorld();
    const scene = new THREE.Scene();
    const npcs = await createNpcPlaySystem({
      scene,
      world,
      assetResolver: {
        getPrefabDefinition: async (id) => (id === ENEMY_PREFAB_ID ? enemyParent() : null),
        getMeshUrl: () => null,
      },
      resolveCharacter: async () => ({ id: 'char_keeper', meshAssetId: 'mesh_x' }),
      physics,
    });
    expect(npcs.list()).toHaveLength(0);
    npcs.dispose();
    physics.dispose();
  });

  it('ships combat-test-room with two Project Enemy instances', () => {
    const level = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Project Content/Levels/combat-test-room.json'),
      'utf8',
    ));
    const enemies = level.actors.filter((actor) => actor.prefab?.prefabId === 'prefab_a26e649f-4535-4e41-af22-814527ae38f7');
    expect(enemies).toHaveLength(2);
    const parent = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/prefab_enemy.json'),
      'utf8',
    ));
    const child = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Project Content/Prefabs/prefab_a26e649f-4535-4e41-af22-814527ae38f7.json'),
      'utf8',
    ));
    expect(resolvePrefabInstance(child, parent).definition.enemy.characterId).toBe('char_5168eabbe8e0');
  });
});

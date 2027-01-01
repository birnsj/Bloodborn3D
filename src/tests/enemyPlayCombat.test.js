import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { createDefaultEnemyBlock, ENEMY_PREFAB_ID } from '../prefabs/enemyPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';
import { PhysicsWorld, PHYSICS_FIXED_DT, ensureRapier } from '../runtime/PhysicsWorld.js';
import { createEnemyPlaySystem } from '../runtime/play/enemyPlaySystem.js';
import { playControllerDefinition } from '../assets/playControllerAssets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const canvas = { addEventListener() {}, removeEventListener() {} };
const KEEPER_PREFAB_ID = 'prefab_char_5168eabbe8e0';
const BLOCKOUT_ID = 'prefab_weapon_pistol_blockout';
const WEAPON_ID = 'prefab_weapon';

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function enemyParent(weaponId = BLOCKOUT_ID) {
  return normalizePrefabDefinition({
    id: ENEMY_PREFAB_ID,
    name: 'Enemy',
    health: createDefaultHealthBlock({ health: 100 }),
    enemy: createDefaultEnemyBlock({
      characterId: 'char_keeper',
      startingWeaponPrefabId: weaponId,
      accuracy: 100,
      reactionTime: 0,
      fireInterval: 0,
    }),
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
        animationId: '',
        loop: true,
        materialId: 'mat_enemy_flesh',
      }],
    }],
    rootTemplateIds: ['tpl_enemy'],
  });
}

async function combatWorld(weaponId = BLOCKOUT_ID) {
  const parent = enemyParent(weaponId);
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
  instantiatePrefab(parent, world, { getDefinition, position: { x: 0, y: 0, z: -150 } });
  instantiatePrefab(parent, world, { getDefinition, position: { x: 80, y: 0, z: -150 } });
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
  return { world, physics, parent };
}

function resolverFor(parent, { fireRate } = {}) {
  const weapon = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'));
  const blockout = normalizePrefabDefinition(readJson('public/assets/Project Content/Prefabs/prefab_weapon_pistol_blockout.json'));
  const keeper = normalizePrefabDefinition(readJson('public/characters/prefabs/prefab_char_5168eabbe8e0.json'));
  if (fireRate != null) blockout.overrides = { ...blockout.overrides, 'weapon.fireRate': fireRate };
  return {
    getPrefabDefinition: async (id) => {
      if (id === parent.id) return parent;
      if (id === BLOCKOUT_ID) return blockout;
      if (id === WEAPON_ID) return weapon;
      if (id === KEEPER_PREFAB_ID) return keeper;
      return null;
    },
  };
}

async function spawn(options = {}) {
  const { world, physics, parent } = await combatWorld(options.weaponId);
  if (options.enemy) Object.assign(parent.enemy, options.enemy);
  const scene = new THREE.Scene();
  const hits = [];
  const sounds = [];
  const dead = new Set(options.deadIds || []);
  const sys = await createEnemyPlaySystem({
    scene,
    world,
    physics,
    canvas,
    assetResolver: resolverFor(parent, { fireRate: options.fireRate }),
    resolveController: async () => playControllerDefinition('thirdPerson'),
    resolveCharacter: async () => ({ id: 'char_keeper', prefabId: KEEPER_PREFAB_ID }),
    resolveCharacterPrefab: async () => normalizePrefabDefinition(readJson('public/characters/prefabs/prefab_char_5168eabbe8e0.json')),
    resolveAnimation: async () => null,
    isCurrent: () => true,
    combat: {
      isEnemyDead: (actorId) => dead.has(String(actorId)),
      damagePlayer: (amount) => hits.push(amount),
      playFireSound: (id) => sounds.push(id),
      castPlayRay: options.castPlayRay || ((origin, dir, range) => physics.castPlayRay(origin, dir, range)),
      onWorldHit: () => {},
      random: options.random,
    },
  });
  return { sys, physics, hits, sounds, dead, scene, world };
}

function step(sys, physics, frames) {
  for (let i = 0; i < frames; i += 1) {
    sys.update(PHYSICS_FIXED_DT);
    physics.step(PHYSICS_FIXED_DT);
    sys.afterStep(PHYSICS_FIXED_DT);
  }
}

describe('Enemy Play combat', () => {
  beforeAll(async () => {
    await ensureRapier();
  });

  it('ships a Keeper RightHand socket for the Project Enemy pistol', () => {
    const keeper = normalizePrefabDefinition(readJson('public/characters/prefabs/prefab_char_5168eabbe8e0.json'));
    expect(keeper.sockets).toHaveLength(1);
    expect(keeper.sockets[0].bone).toBe('RightHand');
    expect(keeper.sockets[0].name).toBe('RightHand');
  });

  it('fires independently, damages Player Health, and respects a shared cooldown', async () => {
    const parent = enemyParent();
    parent.enemy.startingWeaponPrefabId = BLOCKOUT_ID;
    const { sys, physics, hits, sounds } = await spawn();
    expect(sys.list()).toHaveLength(2);
    step(sys, physics, 120);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((amount) => amount === 25)).toBe(true);
    expect(sounds.length).toBeGreaterThanOrEqual(hits.length);
    const first = hits.length;
    step(sys, physics, 30);
    expect(hits.length).toBeGreaterThan(first);
    sys.dispose();
    physics.dispose();
  });

  it('spaces Enemy shots with the weapon fire rate', async () => {
    const { sys, physics, hits } = await spawn({ fireRate: 5 });
    step(sys, physics, 90);
    const afterReady = hits.length;
    expect(afterReady).toBeGreaterThan(0);
    step(sys, physics, 30);
    expect(hits.length - afterReady).toBeLessThanOrEqual(8);
    sys.dispose();
    physics.dispose();
  });

  it('uses Fire Interval when weapon fireRate is 0', async () => {
    const { sys, physics, hits, sounds } = await spawn({
      fireRate: 0,
      enemy: { fireInterval: 1 },
    });
    step(sys, physics, 150);
    expect(sounds.length).toBeGreaterThan(0);
    expect(sounds.length).toBeLessThan(8);
    expect(hits.length).toBe(sounds.length);
    sys.dispose();
    physics.dispose();
  });

  it('still fires, plays sound, and starts cooldown on a miss', async () => {
    let calls = 0;
    const { sys, physics, hits, sounds } = await spawn({
      enemy: { accuracy: 0 },
      random: () => {
        calls += 1;
        return calls % 2 === 1 ? 1 : 0;
      },
    });
    step(sys, physics, 30);
    expect(sounds.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThan(sounds.length);
    sys.dispose();
    physics.dispose();
  });

  it('waits Reaction Time after the Player is acquired', async () => {
    const { sys, physics, sounds } = await spawn({
      enemy: { reactionTime: 0.5, accuracy: 100, fireInterval: 0 },
    });
    step(sys, physics, 20);
    expect(sounds).toEqual([]);
    step(sys, physics, 20);
    expect(sounds.length).toBeGreaterThan(0);
    sys.dispose();
    physics.dispose();
  });

  it('does not damage the Player when a wall blocks the shot', async () => {
    const { sys, physics, hits } = await spawn({
      castPlayRay: () => ({ distance: 0.2, actor: { id: 'wall' } }),
    });
    step(sys, physics, 120);
    expect(hits).toEqual([]);
    sys.dispose();
    physics.dispose();
  });

  it('stops firing when the Enemy is dead and remounts the weapon on reset', async () => {
    const { sys, physics, hits, dead } = await spawn();
    step(sys, physics, 90);
    const beforeDeath = hits.length;
    expect(beforeDeath).toBeGreaterThan(0);
    for (const row of sys.list()) dead.add(row.actorId);
    step(sys, physics, 60);
    expect(hits.length).toBe(beforeDeath);
    dead.clear();
    await sys.resetAll();
    step(sys, physics, 90);
    expect(hits.length).toBeGreaterThan(beforeDeath);
    sys.dispose();
    physics.dispose();
  });
});

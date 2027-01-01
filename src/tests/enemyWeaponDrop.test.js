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
import { PhysicsWorld, ensureRapier } from '../runtime/PhysicsWorld.js';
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

function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

function attachRagdollBones(root) {
  const hips = bone('mixamorigHips', root, 0, 0.95, 0);
  const spine = bone('mixamorigSpine', hips, 0, 0.1, 0);
  const spine1 = bone('mixamorigSpine1', spine, 0, 0.15, 0);
  const spine2 = bone('mixamorigSpine2', spine1, 0, 0.15, 0);
  const neck = bone('mixamorigNeck', spine2, 0, 0.15, 0);
  bone('mixamorigHead', neck, 0, 0.1, 0);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const up = bone(`mixamorig${side}UpLeg`, hips, sx * 0.09, -0.05, 0);
    const leg = bone(`mixamorig${side}Leg`, up, 0, -0.42, 0);
    bone(`mixamorig${side}Foot`, leg, 0, -0.42, 0);
    const sh = bone(`mixamorig${side}Shoulder`, spine2, sx * 0.05, 0.1, 0);
    const arm = bone(`mixamorig${side}Arm`, sh, sx * 0.12, 0, 0);
    const fore = bone(`mixamorig${side}ForeArm`, arm, sx * 0.28, 0, 0);
    bone(`mixamorig${side}Hand`, fore, sx * 0.26, 0, 0);
  }
  root.updateMatrixWorld(true);
}

function enemyParent(dropWeaponOnDeath) {
  return normalizePrefabDefinition({
    id: ENEMY_PREFAB_ID,
    name: 'Enemy',
    health: createDefaultHealthBlock({ health: 50 }),
    enemy: createDefaultEnemyBlock({
      characterId: 'char_keeper',
      startingWeaponPrefabId: BLOCKOUT_ID,
      dropWeaponOnDeath,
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

async function spawn(dropWeaponOnDeath) {
  const parent = enemyParent(dropWeaponOnDeath);
  const world = new World({ name: 'Drop', schemaVersion: 2 });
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
  instantiatePrefab(parent, world, {
    getDefinition: (id) => (id === parent.id ? parent : null),
    position: { x: 0, y: 0, z: -150 },
  });
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
  const scene = new THREE.Scene();
  const weapon = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'));
  const blockout = normalizePrefabDefinition(readJson('public/assets/Project Content/Prefabs/prefab_weapon_pistol_blockout.json'));
  const keeper = normalizePrefabDefinition(readJson('public/characters/prefabs/prefab_char_5168eabbe8e0.json'));
  const sys = await createEnemyPlaySystem({
    scene,
    world,
    physics,
    canvas,
    assetResolver: {
      getPrefabDefinition: async (id) => {
        if (id === parent.id) return parent;
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_ID) return weapon;
        if (id === KEEPER_PREFAB_ID) return keeper;
        return null;
      },
    },
    resolveController: async () => playControllerDefinition('thirdPerson'),
    resolveCharacter: async () => ({ id: 'char_keeper', prefabId: KEEPER_PREFAB_ID }),
    resolveCharacterPrefab: async () => keeper,
    resolveAnimation: async () => null,
  });
  return { sys, physics, scene };
}

describe('Enemy drop weapon on death', () => {
  beforeAll(async () => {
    await ensureRapier();
  });

  it('drops the weapon onto world physics and ignores pawn collision and hitscan', async () => {
    const { sys, physics } = await spawn(true);
    const row = sys.list()[0];
    attachRagdollBones(row.root);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    const parked = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    parked.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -9999, 0], 3));
    let hold = null;
    row.root.traverse((obj) => {
      if (!hold && obj.name === 'PlayerPawn.weaponHold') hold = obj;
    });
    expect(hold).toBeTruthy();
    hold.add(parked);
    const otherFx = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    otherFx.geometry.setAttribute('position', new THREE.Float32BufferAttribute([30, -9999, -12], 3));
    hold.add(otherFx);
    expect(await sys.fire(camera, { actorId: row.actorId, force: 0.68 })).toBe(true);
    const body = physics.getDroppedWeaponBody(`drop:${row.actorId}`);
    expect(body).toBeTruthy();
    const start = body.translation();
    expect(Math.abs(start.x)).toBeLessThan(4);
    expect(Math.abs(start.z + 1.5)).toBeLessThan(4);
    expect(start.y).toBeGreaterThan(0.2);
    expect(start.y).toBeLessThan(3);
    const startY = start.y;
    for (let i = 0; i < 45; i += 1) physics.step(1 / 60);
    expect(body.translation().y).toBeLessThan(startY + 0.02);
    const origin = { x: body.translation().x, y: body.translation().y + 1, z: body.translation().z };
    const hit = physics.castPlayRay(origin, { x: 0, y: -1, z: 0 }, 2);
    expect(physics.isDroppedWeaponCollider(hit?.collider)).toBe(false);
    const playerBefore = physics.getPlayerPositionMeters();
    physics.setPlayerVelocity?.(8, 0, 0);
    for (let i = 0; i < 20; i += 1) physics.step(1 / 60);
    const playerAfter = physics.getPlayerPositionMeters();
    expect(Math.abs(playerAfter.y - playerBefore.y)).toBeLessThan(0.2);
    await sys.resetAll();
    expect(physics.getDroppedWeaponBody(`drop:${row.actorId}`)).toBeNull();
    sys.dispose();
    physics.dispose();
  });

  it('lets a pawn walk through a dropped weapon body', async () => {
    const physics = new PhysicsWorld();
    await physics.init();
    const world = new World({ name: 'DropPawn', schemaVersion: 2 });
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
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    physics.spawnDroppedWeapon({
      id: 'drop:test',
      position: { x: 0.35, y: 0.9, z: 0 },
      halfExtents: { x: 0.08, y: 0.08, z: 0.16 },
    });
    const start = physics.getPlayerPositionMeters();
    physics.setPlayerVelocity(3, 0, 0);
    for (let i = 0; i < 30; i += 1) {
      physics.setPlayerVelocity(3, 0, 0);
      physics.step(1 / 60);
    }
    const after = physics.getPlayerPositionMeters();
    expect(after.x).toBeGreaterThan(start.x + 0.4);
    physics.dispose();
  });

  it('keeps the weapon on the ragdoll when drop is disabled', async () => {
    const { sys, physics } = await spawn(false);
    const row = sys.list()[0];
    attachRagdollBones(row.root);
    const camera = new THREE.PerspectiveCamera();
    expect(await sys.fire(camera, { actorId: row.actorId, force: 0.68 })).toBe(true);
    expect(physics.getDroppedWeaponBody(`drop:${row.actorId}`)).toBeNull();
    sys.dispose();
    physics.dispose();
  });
});

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { toMeters } from '../core/units.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { PLAYER_PREFAB_ID } from '../prefabs/playerPrefab.js';
import { PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import {
  applyWeaponAttachPose,
  attachEquippedWeaponVisuals,
  FIRST_PERSON_WEAPON_LAYER,
  readWeaponAttachPose,
  WEAPON_ANIM_ROOT_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import {
  loadEquippedPlayWeapon,
  loadResolvedPlayWeaponPrefab,
} from '../runtime/play/playWeapon.js';

const BLOCKOUT_ID = 'prefab_weapon_pistol_blockout';
const TEST_PLAYER_ID = 'prefab_player_weapon_test';

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

describe('equipped weapon visuals', () => {
  it('converts Player.weaponAttach with editor units and degrees', () => {
    const hold = new THREE.Group();
    applyWeaponAttachPose(hold, {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 45, z: 0 },
      scale: { x: 1, y: 1.5, z: 1 },
    });
    expect(hold.position.x).toBeCloseTo(toMeters(14), 6);
    expect(hold.position.y).toBeCloseTo(toMeters(-11), 6);
    expect(hold.position.z).toBeCloseTo(toMeters(-32), 6);
    expect(hold.rotation.y).toBeCloseTo(THREE.MathUtils.degToRad(45), 6);
    expect(hold.scale.y).toBeCloseTo(1.5, 6);
    expect(readWeaponAttachPose(hold)).toEqual({
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 45, z: 0 },
      scale: { x: 1, y: 1.5, z: 1 },
    });
  });

  it('flattens a Weapon child so Play can read inherited actors and Pistol damage', async () => {
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const resolved = await loadResolvedPlayWeaponPrefab({
      getPrefabDefinition: async (id) => {
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    }, BLOCKOUT_ID);
    expect(resolved.weapon.damage).toBe(25);
    expect(resolved.weapon.range).toBe(2000);
    expect(resolved.weapon.fireRate).toBe(2);
    expect(resolved.weapon.fireAnimationId).toBe('anim_blockout_pistol_fire');
    expect(resolved.weapon.equipAnimationId).toBe('anim_blockout_pistol_equip');
    expect(resolved.weapon.reloadAnimationId).toBe('anim_blockout_pistol_reload');
    expect(resolved.weapon.holsterAnimationId).toBe('anim_blockout_pistol_holster');
    expect(resolved.weapon.idleAnimationId).toBe('anim_blockout_pistol_idle');
    expect(resolved.sockets.map((socket) => socket.name)).toEqual(['Grip', 'Muzzle', 'Mag', 'Aim']);
    expect(resolved.actors).toHaveLength(7);
    expect(resolved.actors.map((actor) => actor.name)).toEqual([
      'Slide',
      'Barrel',
      'Grip',
      'Trigger Guard',
      'Front Sight',
      'Rear Sight Left',
      'Rear Sight Right',
    ]);
    const equipped = await loadEquippedPlayWeapon({
      getPrefabDefinition: async (id) => {
        if (id === BLOCKOUT_ID) return blockout;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    }, BLOCKOUT_ID);
    expect(equipped.damage).toBe(25);
  });

  it('parents the hold node to the camera and keeps actor transforms', async () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
    camera.rotation.set(0.3, 0.8, 0);
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const definition = resolvePrefabInstance(blockout, weapon).definition;
    const materials = [];
    const attached = await attachEquippedWeaponVisuals({
      camera,
      definition,
      weaponAttach: {
        position: { x: 14, y: -11, z: -32 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      assetResolver: {
        getMaterialDefinition: async (id) => {
          materials.push(id);
          return {
            id,
            shadingModel: 'standard',
            baseColor: '#888888',
            roughness: 0.5,
            metalness: 0.2,
          };
        },
      },
    });
    expect(attached.motion.parent).toBe(camera);
    expect(attached.hold.parent).toBe(attached.motion);
    expect(attached.motion.name).toBe('PlayerPawn.weaponMotion');
    expect(attached.motion.position.x).toBe(0);
    expect(attached.motion.position.y).toBe(0);
    expect(attached.motion.position.z).toBe(0);
    expect(attached.hold.position.z).toBeCloseTo(toMeters(-32), 6);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const gripRoot = attached.hold.getObjectByName('equipped-weapon-grip');
    expect(animRoot).toBeTruthy();
    expect(gripRoot).toBeTruthy();
    expect(gripRoot.parent).toBe(attached.hold);
    expect(animRoot.parent).toBe(gripRoot);
    expect(animRoot.position.x).toBe(0);
    expect(animRoot.position.y).toBe(0);
    expect(animRoot.position.z).toBe(0);
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    expect(slide.position.z).toBeCloseTo(toMeters(-7), 6);
    expect(slide.position.y).toBeCloseTo(toMeters(3.2), 6);
    const grip = attached.hold.getObjectByName('sock_blockout_grip');
    expect(grip).toBeTruthy();
    attached.hold.updateMatrixWorld(true);
    const holdWorld = new THREE.Vector3();
    const gripWorld = new THREE.Vector3();
    attached.hold.getWorldPosition(holdWorld);
    grip.getWorldPosition(gripWorld);
    expect(gripWorld.x).toBeCloseTo(holdWorld.x, 5);
    expect(gripWorld.y).toBeCloseTo(holdWorld.y, 5);
    expect(gripWorld.z).toBeCloseTo(holdWorld.z, 5);
    const barrel = attached.hold.getObjectByName('tpl_blockout_barrel');
    expect(barrel.rotation.x).toBeCloseTo(THREE.MathUtils.degToRad(-90), 6);
    expect(materials).toContain('mat_starter_brushed_steel');
    expect(materials).toContain('mat_starter_dark_iron');

    camera.updateMatrixWorld(true);
    attached.hold.getWorldPosition(holdWorld);
    const expected = new THREE.Vector3(toMeters(14), toMeters(-11), toMeters(-32));
    expected.applyEuler(camera.rotation);
    expect(holdWorld.x).toBeCloseTo(expected.x, 5);
    expect(holdWorld.y).toBeCloseTo(expected.y, 5);
    expect(holdWorld.z).toBeCloseTo(expected.z, 5);

    let pickable = false;
    let depthTestOff = false;
    let onWorldLayer = false;
    attached.hold.traverse((obj) => {
      if (obj.layers.mask !== (1 << FIRST_PERSON_WEAPON_LAYER)) onWorldLayer = true;
      if (!obj.isMesh) return;
      if (obj.userData.pickable) pickable = true;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (materials.some((mat) => mat && mat.depthTest === false)) depthTestOff = true;
    });
    expect(pickable).toBe(false);
    expect(depthTestOff).toBe(false);
    expect(onWorldLayer).toBe(false);

    attached.dispose();
    expect(camera.getObjectByName('PlayerPawn.weaponHold')).toBeUndefined();
  });

  it('drops a late load after Play has already stopped', async () => {
    const camera = new THREE.PerspectiveCamera();
    let current = true;
    const pending = attachEquippedWeaponVisuals({
      camera,
      definition: {
        name: 'Late',
        actors: [{
          id: 'tpl_late',
          name: 'Late',
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
          },
          components: [{
            id: 'comp_late',
            type: 'PrimitiveMesh',
            primitive: 'box',
            width: 4,
            height: 4,
            depth: 4,
            collidable: false,
            collisionType: 'none',
          }],
        }],
        rootTemplateIds: ['tpl_late'],
      },
      isCurrent: () => current,
    });
    current = false;
    const attached = await pending;
    expect(attached).toBeNull();
    expect(camera.getObjectByName('PlayerPawn.weaponHold')).toBeUndefined();
  });

  it('ships the Project Content test weapon and player, and assigns them on combat-test-room', () => {
    const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
    expect(registry.assets.find((asset) => asset.id === BLOCKOUT_ID)?.folder).toBe('Project Content/Prefabs');
    expect(registry.assets.find((asset) => asset.id === TEST_PLAYER_ID)?.folder).toBe('Project Content/Prefabs');

    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const pistol = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    expect(blockout.parentId).toBe(WEAPON_PREFAB_ID);
    expect(resolvePrefabInstance(blockout, weapon).definition.weapon.damage)
      .toBe(resolvePrefabInstance(pistol, weapon).definition.weapon.damage);

    const player = readPrefab('Engine Content/Prefabs/prefab_player.json');
    const testPlayer = readPrefab('Project Content/Prefabs/prefab_player_weapon_test.json');
    expect(player.id).toBe(PLAYER_PREFAB_ID);
    expect(player.player.startingWeaponPrefabId).toBe(PISTOL_PREFAB_ID);
    expect(player.player.weaponAttach.position).toEqual({ x: 0, y: 0, z: 0 });
    const resolvedPlayer = resolvePrefabInstance(testPlayer, player).definition;
    expect(resolvedPlayer.player.startingWeaponPrefabId).toBe(BLOCKOUT_ID);
    expect(resolvedPlayer.player.weaponAttach.position).toEqual({ x: 14, y: -11, z: -32 });

    const level = deserializeLevel(JSON.parse(readFileSync(
      path.join(projectRootDir, 'public/assets/Project Content/Levels/combat-test-room.json'),
      'utf8',
    )));
    const spawn = level.actors
      .map((actor) => actor.getComponent('PlayerSpawn'))
      .find(Boolean);
    expect(spawn.playerPrefabId).toBe(TEST_PLAYER_ID);
  });
});

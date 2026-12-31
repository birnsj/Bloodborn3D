import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import {
  attachEquippedWeaponVisuals,
  WEAPON_ANIM_ROOT_NAME,
  WEAPON_GRIP_NODE_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

describe('equipped weapon Grip attach', () => {
  it('meets the hold with the Grip socket, then keeps weaponAttach on the hold', async () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
    const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
    const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    const definition = resolvePrefabInstance(blockout, weapon).definition;
    const attached = await attachEquippedWeaponVisuals({
      camera,
      definition,
      weaponAttach: {
        position: { x: 14, y: -11, z: -32 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    });
    expect(attached.hold.position.z).toBeCloseTo(-0.32, 6);
    const gripRoot = attached.hold.getObjectByName(WEAPON_GRIP_NODE_NAME);
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    expect(gripRoot.parent).toBe(attached.hold);
    expect(animRoot.parent).toBe(gripRoot);
    expect(animRoot.position.length()).toBeCloseTo(0, 6);
    expect(attached.hold.getObjectByName('sock_blockout_muzzle').parent.name).toBe('tpl_blockout_barrel');
    expect(attached.hold.getObjectByName('sock_blockout_grip').parent.name).toBe('tpl_blockout_grip');
    expect(attached.hold.getObjectByName('sock_blockout_mag')).toBeTruthy();

    attached.hold.updateMatrixWorld(true);
    const holdWorld = new THREE.Vector3();
    const gripWorld = new THREE.Vector3();
    attached.hold.getWorldPosition(holdWorld);
    attached.hold.getObjectByName('sock_blockout_grip').getWorldPosition(gripWorld);
    expect(gripWorld.distanceTo(holdWorld)).toBeLessThan(1e-5);
    // The Grip socket cancels the grip actor's tilt so the gun sits level.
    expect(animRoot.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion())).toBeLessThan(1e-4);
    attached.dispose();
  });

  it('leaves weapons without a Grip socket on the identity anim root', async () => {
    const camera = new THREE.PerspectiveCamera();
    const attached = await attachEquippedWeaponVisuals({
      camera,
      definition: {
        name: 'Bare',
        actors: [{
          id: 'tpl_bare',
          name: 'Bare',
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
          },
          components: [{
            id: 'comp_bare',
            type: 'PrimitiveMesh',
            primitive: 'box',
            width: 4,
            height: 4,
            depth: 4,
            collidable: false,
            collisionType: 'none',
          }],
        }],
        sockets: [],
        rootTemplateIds: ['tpl_bare'],
      },
    });
    const gripRoot = attached.hold.getObjectByName(WEAPON_GRIP_NODE_NAME);
    expect(gripRoot.position.x).toBe(0);
    expect(gripRoot.position.y).toBe(0);
    expect(gripRoot.position.z).toBe(0);
    expect(attached.animRoot.position.x).toBe(0);
    attached.dispose();
  });
});

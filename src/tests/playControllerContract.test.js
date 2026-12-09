import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  mergeWorldPlay,
  normalizeControllerAssetId,
  normalizeWorldPlay,
} from '../core/worldPlay.js';
import { PlayerPawn } from '../runtime/play/PlayerPawn.js';
import { applyPawnHierarchy } from '../runtime/play/applyPawnHierarchy.js';
import { createPlayController } from '../runtime/play/createPlayController.js';
import { PhysicsWorld, ensureRapier } from '../runtime/PhysicsWorld.js';
import { loadControllerDoc } from '../player/loadController.js';
import { normalizePlayerPawnHierarchy } from '../characters/playerPawnHierarchy.js';
import { toMeters } from '../core/units.js';

const canvas = { addEventListener() {}, removeEventListener() {} };

describe('world.play controller asset binding', () => {
  it('keeps levels byte-identical when no controller asset is bound', () => {
    expect('controllerAssetId' in normalizeWorldPlay({ controller: 'thirdPerson' })).toBe(false);
  });

  it('keeps a well-formed asset id and drops malformed ones', () => {
    expect(normalizeWorldPlay({ controllerAssetId: 'controller_abc_1' }).controllerAssetId)
      .toBe('controller_abc_1');
    expect(normalizeControllerAssetId('../etc/passwd')).toBe('');
    expect(normalizeControllerAssetId('controller_')).toBe('');
    expect(normalizeControllerAssetId(42)).toBe('');
  });

  it('can be cleared by a merge patch (picking a mode detaches the asset)', () => {
    const bound = normalizeWorldPlay({ controller: 'thirdPerson', controllerAssetId: 'controller_x' });
    const cleared = mergeWorldPlay(bound, { controller: 'firstPerson', controllerAssetId: '' });
    expect('controllerAssetId' in cleared).toBe(false);
    expect(cleared.controller).toBe('firstPerson');
  });
});

describe('loadControllerDoc', () => {
  it('loads a custom controller from Engine Content/Controllers/<id>.json', async () => {
    const calls = [];
    const doc = await loadControllerDoc('controller_mine_1', async (url) => {
      calls.push(url);
      return { id: 'controller_mine_1', controllerId: 'thirdPerson', name: 'Mine' };
    });
    expect(calls).toEqual(['/assets/Engine%20Content/Controllers/controller_mine_1.json']);
    expect(doc.name).toBe('Mine');
    expect(doc.controllerId).toBe('thirdPerson');
  });

  it('finds a custom controller that lives in a Content Browser subfolder via the registry', async () => {
    const doc = await loadControllerDoc('controller_deep_1', async (url) => {
      if (url === '/assets/registry.json') {
        return {
          assets: [{
            id: 'controller_deep_1',
            kind: 'controller',
            path: 'Engine Content/Controllers/Mine/controller_deep_1.json',
          }],
        };
      }
      if (url === '/assets/Engine%20Content/Controllers/Mine/controller_deep_1.json') {
        return { id: 'controller_deep_1', controllerId: 'isometric' };
      }
      throw new Error('404');
    });
    expect(doc?.id).toBe('controller_deep_1');
    expect(doc?.controllerId).toBe('isometric');
  });

  it('returns null (so Play can fall back) when nothing is found', async () => {
    const doc = await loadControllerDoc('controller_gone', async () => { throw new Error('404'); });
    expect(doc).toBeNull();
  });

  it('maps a bare mode id to the built-in file', async () => {
    const calls = [];
    await loadControllerDoc('firstPerson', async (url) => { calls.push(url); return {}; });
    expect(calls).toEqual(['/assets/Engine%20Content/Controllers/controller_firstPerson.json']);
  });
});

describe('pawn authored offsets and eye height', () => {
  it('adds authored root/boom/camera offsets from the pawn hierarchy', () => {
    const pawn = new PlayerPawn({ scene: new THREE.Scene() });
    const hierarchy = normalizePlayerPawnHierarchy({
      nodes: [
        { id: 'root', position: { x: 0, y: 0, z: 0 } },
        { id: 'boom', position: { x: 100, y: 0, z: 0 } },
        { id: 'camera', position: { x: 0, y: 50, z: 0 } },
      ],
    });
    applyPawnHierarchy(pawn, hierarchy);
    expect(pawn.authoredOffsets.boom.x).toBeCloseTo(toMeters(100), 5);
    expect(pawn.authoredOffsets.camera.y).toBeCloseTo(toMeters(50), 5);
    pawn.setThirdPersonCameraAtBoom();
    expect(pawn.camera.position.y).toBeCloseTo(toMeters(50), 5);
    pawn.dispose();
  });

  it('measures eye height from the feet, independent of capsule height', () => {
    const pawn = new PlayerPawn({ scene: new THREE.Scene() });
    // Default (capsule as tall as the eye height): eye is half the height above the root.
    pawn.setFirstPersonEye(160);
    expect(pawn.camera.position.y).toBeCloseTo(toMeters(80), 5);
    // 200-tall capsule, eye 170 above the feet → 70 above the capsule center.
    pawn.setFirstPersonEye(170, 200);
    expect(pawn.camera.position.y).toBeCloseTo(toMeters(70), 5);
    pawn.dispose();
  });

  it('createPlayController passes the authored capsule height to first person', () => {
    const { player, pawn } = createPlayController({
      scene: new THREE.Scene(),
      physics: { playerBody: null },
      canvas,
      world: { play: { controller: 'firstPerson' } },
      controllerDoc: {
        pawn: {
          nodes: [{
            id: 'collision_body', parentId: 'collision', kind: 'collision', shape: 'capsule', height: 200, radius: 30,
          }],
        },
      },
    });
    expect(player.capsuleHeight).toBe(200);
    player.stop();
    pawn.dispose();
  });
});

describe('controller contract', () => {
  it('every Play controller exposes the public per-frame syncCamera hook', () => {
    for (const controller of ['firstPerson', 'thirdPerson', 'isometric']) {
      const { player, pawn } = createPlayController({
        scene: new THREE.Scene(),
        physics: { playerBody: null },
        canvas,
        world: { play: { controller } },
      });
      expect(typeof player.syncCamera).toBe('function');
      expect(typeof player.setLookOptions).toBe('function');
      expect(typeof player.start).toBe('function');
      expect(typeof player.stop).toBe('function');
      expect(typeof player.update).toBe('function');
      player.stop();
      pawn.dispose();
    }
  });
});

describe('character mesh on the pawn', () => {
  it('exposes the character mesh asset id from the hierarchy or the Character doc', () => {
    const base = {
      scene: new THREE.Scene(),
      physics: { playerBody: null },
      canvas,
      world: { play: { controller: 'thirdPerson' } },
    };
    const a = createPlayController({ ...base, characterDoc: { meshAssetId: 'mesh_hero', play: { controller: 'thirdPerson' } } });
    expect(a.characterMeshAssetId).toBe('mesh_hero');
    a.player.stop();
    a.pawn.dispose();

    const b = createPlayController({
      ...base,
      characterDoc: {
        meshAssetId: 'mesh_hero',
        play: { controller: 'thirdPerson' },
        pawn: { nodes: [{ id: 'mesh', meshAssetId: 'mesh_override' }] },
      },
    });
    expect(b.characterMeshAssetId).toBe('mesh_override');
    b.player.stop();
    b.pawn.dispose();

    const c = createPlayController(base);
    expect(c.characterMeshAssetId).toBeNull();
    c.player.stop();
    c.pawn.dispose();
  });

  it('lowers the mesh to the feet and keeps shared cache geometry on dispose', () => {
    const pawn = new PlayerPawn({ scene: new THREE.Scene() });
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    geometry.userData.bbShared = true;
    let geometryDisposed = false;
    geometry.addEventListener('dispose', () => { geometryDisposed = true; });
    const material = new THREE.MeshBasicMaterial();
    let materialDisposed = false;
    material.addEventListener('dispose', () => { materialDisposed = true; });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geometry, material));

    pawn.setCharacterMesh(root, 160);
    expect(root.parent).toBe(pawn.slots.mesh);
    root.updateMatrixWorld(true);
    const seated = new THREE.Box3().setFromObject(root);
    const feet = -toMeters(160) * 0.5;
    expect(seated.min.y).toBeCloseTo(feet, 4);
    expect(seated.max.y - seated.min.y).toBeCloseTo(toMeters(160), 4);

    pawn.dispose();
    expect(geometryDisposed).toBe(false);
    expect(materialDisposed).toBe(true);
  });
});

describe('boom collision uses physics colliders', () => {
  beforeAll(async () => { await ensureRapier(); });

  it('castRayDistance hits a collider, skips sensors, and ignores the player', () => {
    const physics = new PhysicsWorld();
    physics.resetAccumulator?.();
    physics.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const wall = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 5));
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 5, 0.5), wall);
    const sensorBody = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0, 2));
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 5, 0.1).setSensor(true), sensorBody);
    physics.world.step();

    const d = physics.castRayDistance({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10);
    // Wall front face at z = 4.5; the sensor at z = 2 must not stop the ray.
    expect(d).toBeCloseTo(4.5, 2);
    expect(physics.castRayDistance({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, 10)).toBeNull();
    expect(physics.castRayDistance({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 0)).toBeNull();
    physics.world.free?.();
  });
});

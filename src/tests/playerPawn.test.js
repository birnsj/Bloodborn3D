import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PlayerPawn, PLAYER_PAWN_SLOTS } from '../runtime/play/PlayerPawn.js';
import { orientCharacterMeshForPlay } from '../runtime/play/attachPlayerMesh.js';
import { createPlayController } from '../runtime/play/createPlayController.js';
import { boomLagLerpAlpha } from '../runtime/play/ThirdPersonController.js';
import { toMeters } from '../core/units.js';

describe('PlayerPawn hierarchy', () => {
  it('exposes extensible slots under the root', () => {
    const scene = new THREE.Scene();
    const pawn = new PlayerPawn({ scene });
    expect(pawn.root.parent).toBe(scene);
    expect(pawn.getSlot(PLAYER_PAWN_SLOTS.mesh)?.parent).toBe(pawn.root);
    expect(pawn.getSlot(PLAYER_PAWN_SLOTS.boom)?.parent).toBe(pawn.root);
    expect(pawn.getSlot(PLAYER_PAWN_SLOTS.attachments)?.parent).toBe(pawn.root);
    expect(pawn.camera.parent).toBe(pawn.slots.boom);
    pawn.dispose();
    expect(pawn.root.parent).toBeNull();
  });

  it('syncs root to capsule and places first-person eye', () => {
    const scene = new THREE.Scene();
    const pawn = new PlayerPawn({ scene });
    pawn.syncFromCapsule({ x: 1, y: 2, z: 3 });
    expect(pawn.root.position.toArray()).toEqual([1, 2, 3]);
    pawn.setFirstPersonEye(160);
    expect(pawn.camera.position.y).toBeCloseTo(toMeters(160) * 0.5, 5);
    pawn.dispose();
  });

  it('adds a body cylinder under the mesh slot', () => {
    const scene = new THREE.Scene();
    const pawn = new PlayerPawn({ scene });
    const body = pawn.setBodyCylinder({ heightEditorUnits: 160, radiusEditorUnits: 30 });
    expect(body?.parent).toBe(pawn.slots.mesh);
    expect(body.geometry).toBeTruthy();
    pawn.setBodyYaw(Math.PI / 2);
    expect(pawn.slots.mesh.rotation.y).toBeCloseTo(Math.PI / 2, 5);
    pawn.dispose();
  });

  it('orients imported character meshes to face Play forward (−Z)', () => {
    const root = new THREE.Group();
    orientCharacterMeshForPlay(root);
    expect(root.rotation.y).toBeCloseTo(Math.PI, 5);
    orientCharacterMeshForPlay(null);
  });
});

describe('createPlayController', () => {
  it('builds a first-person controller by default', () => {
    const scene = new THREE.Scene();
    const physics = { playerBody: null };
    const canvas = { addEventListener() {}, removeEventListener() {} };
    const { pawn, player, settings } = createPlayController({
      scene,
      physics,
      canvas,
      world: { play: { controller: 'firstPerson' } },
    });
    expect(settings.controller).toBe('firstPerson');
    expect(player.camera).toBe(pawn.camera);
    expect(player.constructor.name).toBe('FirstPersonController');
    player.stop();
    pawn.dispose();
  });

  it('builds third-person and isometric controllers', () => {
    const scene = new THREE.Scene();
    const physics = { playerBody: null };
    const canvas = { addEventListener() {}, removeEventListener() {} };
    const tp = createPlayController({
      scene,
      physics,
      canvas,
      world: { play: { controller: 'thirdPerson' } },
    });
    expect(tp.player.constructor.name).toBe('ThirdPersonController');
    expect(tp.pawn._collisionWire).toBeTruthy();
    expect(tp.playerCollision?.shapes?.length).toBeGreaterThan(0);
    tp.player.stop();
    tp.pawn.dispose();

    const iso = createPlayController({
      scene,
      physics,
      canvas,
      world: { play: { controller: 'isometric' } },
    });
    expect(iso.player.constructor.name).toBe('IsometricController');
    expect(iso.pawn._collisionWire).toBeTruthy();
    iso.player.stop();
    iso.pawn.dispose();
  });

  it('boomLag at max still moves the boom (never freezes)', () => {
    expect(boomLagLerpAlpha(0, 1 / 60)).toBe(1);
    const maxLag = boomLagLerpAlpha(100, 1 / 60);
    expect(maxLag).toBeGreaterThan(0);
    expect(maxLag).toBeLessThan(boomLagLerpAlpha(50, 1 / 60));
  });
});

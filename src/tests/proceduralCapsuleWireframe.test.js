import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createProceduralCapsuleWireGeometry } from '../runtime/play/proceduralCapsuleWireframe.js';
import {
  COLLISION_WIRE_SEGMENTS,
  createCollisionWireframeMesh,
} from '../runtime/play/collisionShapeVisuals.js';
import {
  createPlayControllerDefinition,
  ensurePlayControllerAssets,
  normalizePlayControllerDefinition,
  playControllerDefinition,
} from '../assets/playControllerAssets.js';
import { createEmptyRegistry, listByKind, normalizeRegistry, ASSET_KINDS } from '../assets/AssetRegistry.js';
import { createDefaultPlayerPawnHierarchy } from '../characters/playerPawnHierarchy.js';
import { createPlayController } from '../runtime/play/createPlayController.js';

describe('proceduralCapsuleWireframe', () => {
  it('builds a low-poly closed capsule line geometry', () => {
    const geo = createProceduralCapsuleWireGeometry(0.3, 1.0, {
      radialSegments: COLLISION_WIRE_SEGMENTS.capsuleRadial,
      hemiRings: COLLISION_WIRE_SEGMENTS.capsuleHemiRings,
    });
    expect(geo).toBeInstanceOf(THREE.BufferGeometry);
    const pos = geo.getAttribute('position');
    expect(pos.count).toBeGreaterThan(24);
    // Far fewer verts than a dense CapsuleGeometry wireframe (8×16).
    expect(pos.count).toBeLessThan(400);
    geo.dispose();
  });

  it('creates LineSegments collision wireframes for capsules', () => {
    const mesh = createCollisionWireframeMesh({
      shape: 'capsule',
      height: 160,
      radius: 30,
      position: { x: 0, y: 0, z: 0 },
    });
    expect(mesh).toBeInstanceOf(THREE.LineSegments);
    expect(mesh.userData.collisionShape).toBe(true);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
});

describe('playController definitions', () => {
  it('includes play + pawn on built-ins and customs', () => {
    const builtin = playControllerDefinition('firstPerson');
    expect(builtin.pawn.nodes.length).toBeGreaterThan(5);
    expect(builtin.play.controller).toBe('firstPerson');
    expect(builtin.builtin).toBe(true);

    const custom = createPlayControllerDefinition({ name: 'Arena FP' });
    expect(custom.builtin).toBe(false);
    expect(custom.id).not.toBe('controller_firstPerson');
    expect(custom.controllerId).toBe('firstPerson');
    expect(custom.pawn.nodes.some((n) => n.kind === 'collision')).toBe(true);

    const norm = normalizePlayControllerDefinition({
      id: custom.id,
      controllerId: 'thirdPerson',
      name: 'X',
    });
    expect(norm.play.controller).toBe('thirdPerson');
  });

  it('keeps user controllers in the registry', () => {
    const custom = createPlayControllerDefinition({ name: 'Custom' });
    const base = normalizeRegistry({
      assets: [{
        id: custom.id,
        kind: 'controller',
        name: custom.name,
        folder: 'Controllers',
        path: `Controllers/${custom.id}.json`,
        meta: { controllerId: custom.controllerId, builtin: false },
      }],
    });
    const again = ensurePlayControllerAssets(base);
    const controllers = listByKind(again, ASSET_KINDS.controller);
    expect(controllers.some((c) => c.id === custom.id)).toBe(true);
    expect(controllers.filter((c) => c.meta?.builtin).length).toBe(3);
  });

  it('uses controllerDoc pawn when no character is bound', () => {
    const scene = new THREE.Scene();
    const physics = { playerBody: null };
    const canvas = { addEventListener() {}, removeEventListener() {} };
    const controllerDoc = playControllerDefinition('thirdPerson');
    controllerDoc.pawn = createDefaultPlayerPawnHierarchy();
    const shape = controllerDoc.pawn.nodes.find((n) => n.kind === 'collision');
    shape.radius = 55;
    shape.height = 200;

    const { playerCollision, player, pawn } = createPlayController({
      scene,
      physics,
      canvas,
      world: { play: { controller: 'thirdPerson' } },
      controllerDoc,
    });
    expect(playerCollision.radius).toBe(55);
    expect(playerCollision.height).toBe(200);
    player.stop();
    pawn.dispose();
  });
});

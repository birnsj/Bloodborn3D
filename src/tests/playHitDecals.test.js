/**
 * Hit decal material field, lookup, and Play spawn.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { createBrushFromBounds } from '../runtime/brushFactory.js';
import {
  createMaterialDefinition,
  normalizeMaterialDefinition,
  overridableMaterialKeys,
} from '../materials/MaterialDefinition.js';
import {
  createMaterialInstance,
  resolveMaterialInstance,
} from '../materials/materialInstance.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import {
  createPlayHitDecals,
  findHitTargetMesh,
  resolveHitDecalMaterialId,
} from '../runtime/play/playHitDecals.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function wallWorld() {
  const world = new World({ name: 'HitDecal', schemaVersion: 2 });
  const wall = createBrushFromBounds({
    kind: 'wall',
    min: { x: -50, y: 0, z: 80 },
    max: { x: 50, y: 300, z: 100 },
    gridSize: 25,
    name: 'Wall',
    operation: 'add',
  });
  wall.id = 'wall';
  wall.getComponent('Brush').materialId = 'mat_wall';
  world.addActor(wall);
  return world;
}

describe('hit decal material field', () => {
  it('normalizes a missing hit decal to null and keeps an assigned material id', () => {
    expect(normalizeMaterialDefinition({ id: 'mat_old' }).hitDecalMaterialId).toBeNull();
    expect(normalizeMaterialDefinition({ id: 'mat_old' }).hitParticleAssetId).toBeNull();
    expect(normalizeMaterialDefinition({ id: 'mat_off', hitDecalMaterialId: 'none' }).hitDecalMaterialId)
      .toBe('none');
    expect(createMaterialDefinition({ hitDecalMaterialId: ' mat_hitdecal_bullet_01 ' }).hitDecalMaterialId)
      .toBe('mat_hitdecal_bullet_01');
    expect(normalizeMaterialDefinition({ id: 'mat_old' })).toMatchObject({
      hitDecalWeaponId: 'prefab_weapon_pistol',
      hitDecalVariation: 'fixed',
      hitDecalRotation: 'none',
    });
    expect(normalizeMaterialDefinition({
      id: 'mat_cycle',
      hitDecalWeaponId: ' default ',
      hitDecalVariation: 'cycle',
      hitDecalRotation: 'step',
    })).toMatchObject({
      hitDecalWeaponId: 'prefab_weapon_pistol',
      hitDecalVariation: 'cycle',
      hitDecalRotation: 'step',
    });
  });

  it('lets an instance override the hit decal', () => {
    expect(overridableMaterialKeys().has('hitDecalMaterialId')).toBe(true);
    expect(overridableMaterialKeys().has('hitDecalWeaponId')).toBe(true);
    expect(overridableMaterialKeys().has('hitDecalVariation')).toBe(true);
    expect(overridableMaterialKeys().has('hitDecalRotation')).toBe(true);
    const parent = createMaterialDefinition({
      id: 'mat_parent',
      hitDecalMaterialId: 'mat_hitdecal_bullet_01',
    });
    const inst = createMaterialInstance(parent, {
      id: 'mat_inst',
      overrides: { hitDecalMaterialId: 'mat_hitdecal_bullet_02' },
    });
    expect(resolveMaterialInstance(inst, parent).definition.hitDecalMaterialId)
      .toBe('mat_hitdecal_bullet_02');
  });

  it('tracks hitDecalMaterialId as a hard asset reference', () => {
    const refs = extractAssetReferences({
      id: 'mat_wall',
      hitDecalMaterialId: 'mat_hitdecal_bullet_01',
    }, { ownerId: 'mat_wall', ownerKind: 'material' });
    expect(refs.map((r) => `${r.key}:${r.targetId}`)).toEqual([
      'hitDecalMaterialId:mat_hitdecal_bullet_01',
    ]);
  });

  it('ships engine hit-decal materials that use engine textures only', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
    for (const n of ['01', '02', '03', '04']) {
      const mat = registry.assets.find((a) => a.id === `mat_hitdecal_bullet_${n}`);
      const tex = registry.assets.find((a) => a.id === `tex_hitdecal_bullet_${n}`);
      expect(mat?.folder).toBe('Engine Content/Materials/HitDecal');
      expect(tex?.folder).toBe('Engine Content/Textures/HitDecal');
      const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets', mat.path), 'utf8'));
      expect(def.baseColorMapId).toBe(tex.id);
      expect(def.transparent).toBe(true);
      expect(fs.existsSync(path.join(ROOT, 'public/assets', tex.path))).toBe(true);
    }
  });
});

describe('hit decal lookup', () => {
  it('keeps the surface hole first and uses the weapon when the surface hole is empty', () => {
    expect(resolveHitDecalMaterialId({ hitDecalMaterialId: 'mat_wall_hole' })).toBe('mat_wall_hole');
    expect(resolveHitDecalMaterialId(
      { hitDecalMaterialId: 'mat_wall_hole' },
      { hitDecalMaterialId: 'mat_weapon_hole' },
    )).toBe('mat_wall_hole');
    expect(resolveHitDecalMaterialId(
      {},
      { hitDecalMaterialId: 'mat_weapon_hole' },
    )).toBe('mat_weapon_hole');
    expect(resolveHitDecalMaterialId({})).toBe('mat_hitdecal_bullet_01');
    expect(resolveHitDecalMaterialId({}, null, 2)).toBe('mat_hitdecal_bullet_01');
    expect(resolveHitDecalMaterialId({ hitDecalMaterialId: 'mat_hitdecal_bullet_02' }))
      .toBe('mat_hitdecal_bullet_02');
    expect(resolveHitDecalMaterialId({ hitDecalVariation: 'cycle' }, null, 2))
      .toBe('mat_hitdecal_bullet_03');
    expect(resolveHitDecalMaterialId({ hitDecalMaterialId: 'none' })).toBeNull();
    expect(resolveHitDecalMaterialId(
      { hitDecalMaterialId: 'none' },
      { hitDecalMaterialId: 'mat_weapon_hole' },
    )).toBeNull();
  });

  it('finds the hit actor mesh nearest the impact point', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 0.2));
    mesh.position.set(0, 1.5, 0.9);
    mesh.userData.pickable = true;
    const group = new THREE.Group();
    group.add(mesh);
    const sceneView = { _actorMeshes: new Map([['wall', { group }]]) };
    expect(findHitTargetMesh(sceneView, 'wall', { x: 0, y: 1.4, z: 0.8 })).toBe(mesh);
  });
});

describe('hit decal spawn', () => {
  it('stamps the default bullet hole when the surface names no hit decal', async () => {
    const world = wallWorld();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 0.25));
    mesh.position.set(0, 1.5, 0.9);
    mesh.updateMatrixWorld(true);
    mesh.userData.pickable = true;
    const group = new THREE.Group();
    group.add(mesh);
    const spawned = createPlayHitDecals({
      world,
      sceneView: { scene: new THREE.Scene(), _actorMeshes: new Map([['wall', { group }]]) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        transparent: id.startsWith('mat_hitdecal_'),
        depthWrite: !id.startsWith('mat_hitdecal_'),
      }),
    });
    const ok = await spawned.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(true);
    expect(spawned.list()).toHaveLength(1);
    spawned.dispose();
  });

  it('stays unmarked when the surface turns hit decals off', async () => {
    const world = wallWorld();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 0.25));
    mesh.position.set(0, 1.5, 0.9);
    mesh.updateMatrixWorld(true);
    mesh.userData.pickable = true;
    const group = new THREE.Group();
    group.add(mesh);
    const spawned = createPlayHitDecals({
      world,
      sceneView: { scene: new THREE.Scene(), _actorMeshes: new Map([['wall', { group }]]) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        hitDecalMaterialId: id === 'mat_wall' ? 'none' : null,
      }),
    });
    const ok = await spawned.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(false);
    expect(spawned.list()).toHaveLength(0);
    spawned.dispose();
  });

  it('stamps a decal mesh when the surface names a hit decal material', async () => {
    const world = wallWorld();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 0.25));
    mesh.position.set(0, 1.5, 0.9);
    mesh.updateMatrixWorld(true);
    mesh.userData.pickable = true;
    const group = new THREE.Group();
    group.add(mesh);
    const spawned = createPlayHitDecals({
      world,
      sceneView: { scene: new THREE.Scene(), _actorMeshes: new Map([['wall', { group }]]) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        hitDecalMaterialId: id === 'mat_wall' ? 'mat_hitdecal_bullet_01' : null,
        transparent: id === 'mat_hitdecal_bullet_01',
        depthWrite: id !== 'mat_hitdecal_bullet_01',
      }),
    });
    const ok = await spawned.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(true);
    expect(spawned.list()).toHaveLength(1);
    expect(spawned.list()[0].userData.bbHitDecal).toBe(true);
    spawned.dispose();
    expect(spawned.list()).toHaveLength(0);
  });
});

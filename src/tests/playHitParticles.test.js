/**
 * Hit particle material field, lookup, and Play spawn.
 */
import { describe, expect, it } from 'vitest';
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
  DEFAULT_ENEMY_MATERIAL_ID,
  DEFAULT_HIT_PARTICLE_ASSET_IDS,
  DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS,
  resolveHitParticleAssetIds,
  resolveNpcHitParticleAssetIds,
} from '../materials/hitParticleDefaults.js';
import { createNpcCharacterActor } from '../editor/npcCharacterFactory.js';
import {
  createPlayHitParticles,
  hitParticleLifetimeSeconds,
  hitParticleOrientation,
} from '../runtime/play/playHitParticles.js';

function wallWorld() {
  const world = new World({ name: 'HitParticle', schemaVersion: 2 });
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

function fakeVisual() {
  const root = new THREE.Group();
  return { root, dispose() {} };
}

function trackingVisual() {
  const root = new THREE.Group();
  const visual = {
    root,
    restartedAt: null,
    restart() {
      visual.restartedAt = {
        x: root.position.x,
        y: root.position.y,
        z: root.position.z,
        parented: Boolean(root.parent),
      };
    },
    dispose() {},
  };
  return visual;
}

describe('hit particle material field', () => {
  it('normalizes a missing hit particle to null and keeps an assigned particle id', () => {
    expect(normalizeMaterialDefinition({ id: 'mat_old' }).hitParticleAssetId).toBeNull();
    expect(normalizeMaterialDefinition({ id: 'mat_off', hitParticleAssetId: 'none' }).hitParticleAssetId)
      .toBe('none');
    expect(createMaterialDefinition({ hitParticleAssetId: ' fx_hit_spark_burst ' }).hitParticleAssetId)
      .toBe('fx_hit_spark_burst');
  });

  it('lets an instance override the hit particle', () => {
    expect(overridableMaterialKeys().has('hitParticleAssetId')).toBe(true);
    const parent = createMaterialDefinition({
      id: 'mat_parent',
      hitParticleAssetId: 'fx_hit_spark_burst',
    });
    const inst = createMaterialInstance(parent, {
      id: 'mat_inst',
      overrides: { hitParticleAssetId: 'fx_hit_dust_puff' },
    });
    expect(resolveMaterialInstance(inst, parent).definition.hitParticleAssetId)
      .toBe('fx_hit_dust_puff');
  });

  it('tracks hitParticleAssetId as a hard asset reference', () => {
    const refs = extractAssetReferences({
      id: 'mat_wall',
      hitParticleAssetId: 'fx_hit_spark_burst',
    }, { ownerId: 'mat_wall', ownerKind: 'material' });
    expect(refs.map((r) => `${r.key}:${r.targetId}`)).toEqual([
      'hitParticleAssetId:fx_hit_spark_burst',
    ]);
    expect(extractAssetReferences({
      hitParticleAssetId: 'none',
    }, { ownerId: 'mat_off', ownerKind: 'material' })).toEqual([]);
  });
});

describe('hit particle lookup', () => {
  it('uses the default burst set, a named system, or none', () => {
    expect(resolveHitParticleAssetIds({})).toEqual([...DEFAULT_HIT_PARTICLE_ASSET_IDS]);
    expect(resolveHitParticleAssetIds({ hitParticleAssetId: 'fx_custom' })).toEqual(['fx_custom']);
    expect(resolveHitParticleAssetIds({ hitParticleAssetId: 'none' })).toEqual([]);
  });

  it('uses Blood Spray for an enemy material with no named hit particle', () => {
    expect(resolveNpcHitParticleAssetIds({})).toEqual([...DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS]);
    expect(resolveNpcHitParticleAssetIds({ hitParticleAssetId: 'fx_custom' })).toEqual(['fx_custom']);
    expect(resolveNpcHitParticleAssetIds({ hitParticleAssetId: 'none' })).toEqual([]);
  });

  it('keeps a short hit burst on screen only for its authored life', () => {
    expect(hitParticleLifetimeSeconds({
      emitters: [{ duration: 0.06, lifetimeMax: 0.16 }],
    })).toBeCloseTo(0.28);
    expect(hitParticleLifetimeSeconds({ emitters: [] })).toBeCloseTo(0.18);
  });

  it('aims local up along the hit normal', () => {
    const q = hitParticleOrientation({ x: 0, y: 0, z: -1 });
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(0);
    expect(up.z).toBeCloseTo(-1);
  });
});

describe('hit particle spawn', () => {
  it('bursts the default hit particles when the surface names none', async () => {
    const world = wallWorld();
    const scene = new THREE.Scene();
    const spawnedIds = [];
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene },
      getMaterialDefinition: (id) => createMaterialDefinition({ id }),
      getParticleDefinition: (id) => {
        spawnedIds.push(id);
        return { id, emitters: [{ duration: 0.1, lifetimeMax: 0.2 }] };
      },
      createVisual: async () => fakeVisual(),
    });
    const ok = await fx.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(true);
    expect(spawnedIds).toEqual([...DEFAULT_HIT_PARTICLE_ASSET_IDS]);
    expect(fx.list()).toHaveLength(3);
    expect(fx.list()[0].position.z).toBeCloseTo(0.775);
    fx.dispose();
    expect(fx.list()).toHaveLength(0);
  });

  it('restarts the burst after the effect sits on the hit', async () => {
    const world = wallWorld();
    const scene = new THREE.Scene();
    const visuals = [];
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene },
      getMaterialDefinition: (id) => createMaterialDefinition({ id }),
      getParticleDefinition: (id) => ({ id, emitters: [{ duration: 0.1, lifetimeMax: 0.2 }] }),
      createVisual: async () => {
        const visual = trackingVisual();
        visuals.push(visual);
        return visual;
      },
    });
    const ok = await fx.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(true);
    expect(visuals).toHaveLength(3);
    for (const visual of visuals) {
      expect(visual.restartedAt).toEqual({
        x: 0,
        y: 1.4,
        z: 0.775,
        parented: true,
      });
    }
    fx.dispose();
  });

  it('stays quiet when the surface turns hit particles off', async () => {
    const world = wallWorld();
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene: new THREE.Scene() },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        hitParticleAssetId: id === 'mat_wall' ? 'none' : null,
      }),
      getParticleDefinition: (id) => ({ id, emitters: [] }),
      createVisual: async () => fakeVisual(),
    });
    const ok = await fx.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(false);
    expect(fx.list()).toHaveLength(0);
    fx.dispose();
  });

  it('plays the named particle system on the surface', async () => {
    const world = wallWorld();
    const spawnedIds = [];
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene: new THREE.Scene() },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        hitParticleAssetId: id === 'mat_wall' ? 'fx_custom_hit' : null,
      }),
      getParticleDefinition: (id) => {
        spawnedIds.push(id);
        return { id, emitters: [{ duration: 0.1, lifetimeMax: 0.2 }] };
      },
      createVisual: async () => fakeVisual(),
    });
    const ok = await fx.spawn({
      actor: world.getActor('wall'),
      point: { x: 0, y: 1.4, z: 0.775 },
      normal: { x: 0, y: 0, z: -1 },
    });
    expect(ok).toBe(true);
    expect(spawnedIds).toEqual(['fx_custom_hit']);
    expect(fx.list()).toHaveLength(1);
    fx.dispose();
  });

  it('plays Blood Spray from the enemy material on an NPC hit', async () => {
    const world = new World({ name: 'NpcHit', schemaVersion: 2 });
    const actor = createNpcCharacterActor({
      characterId: 'char_enemy',
      materialId: DEFAULT_ENEMY_MATERIAL_ID,
      position: { x: 0, y: 0, z: 0 },
      gridSize: 0,
      snapY: false,
    });
    actor.id = 'npc';
    world.addActor(actor);
    const spawnedIds = [];
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene: new THREE.Scene() },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        hitParticleAssetId: id === DEFAULT_ENEMY_MATERIAL_ID ? 'fx_hit_blood_spray' : null,
      }),
      getParticleDefinition: (id) => {
        spawnedIds.push(id);
        return { id, emitters: [{ duration: 0.1, lifetimeMax: 0.2 }] };
      },
      createVisual: async () => fakeVisual(),
    });
    const ok = await fx.spawn({
      actor,
      point: { x: 0, y: 1.2, z: 0.3 },
      normal: { x: 0, y: 0, z: 1 },
    });
    expect(ok).toBe(true);
    expect(spawnedIds).toEqual(['fx_hit_blood_spray']);
    expect(fx.list()).toHaveLength(1);
    fx.dispose();
  });

  it('uses Blood Spray when the NPC has no material', async () => {
    const world = new World({ name: 'NpcHitBare', schemaVersion: 2 });
    const actor = createNpcCharacterActor({
      characterId: 'char_enemy',
      materialId: null,
      position: { x: 0, y: 0, z: 0 },
      gridSize: 0,
      snapY: false,
    });
    actor.id = 'npc';
    world.addActor(actor);
    const spawnedIds = [];
    const fx = createPlayHitParticles({
      world,
      sceneView: { scene: new THREE.Scene() },
      getMaterialDefinition: (id) => createMaterialDefinition({ id }),
      getParticleDefinition: (id) => {
        spawnedIds.push(id);
        return { id, emitters: [{ duration: 0.1, lifetimeMax: 0.2 }] };
      },
      createVisual: async () => fakeVisual(),
    });
    const ok = await fx.spawn({
      actor,
      point: { x: 0, y: 1.2, z: 0.3 },
      normal: { x: 0, y: 0, z: 1 },
    });
    expect(ok).toBe(true);
    expect(spawnedIds).toEqual([...DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS]);
    fx.dispose();
  });
});

/**
 * Material gameplay sounds: schema fields, instance overrides, hit-to-material,
 * and footstep / wall / object / body-hit event choice.
 */
import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { PrimitiveMeshComponent } from '../components/PrimitiveMeshComponent.js';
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
import { createBrushFromBounds } from '../runtime/brushFactory.js';
import {
  PhysicsWorld,
  PHYSICS_FIXED_DT,
  ensureRapier,
} from '../runtime/PhysicsWorld.js';
import { resolvePlayHitMaterial } from '../runtime/play/hitMaterial.js';
import {
  chooseBulletImpactSound,
  choosePlayerContactSound,
  createMaterialGameplaySounds,
  FOOTSTEP_STRIDE_SEC,
} from '../runtime/play/materialGameplaySounds.js';
import { resolvePlayShot } from '../runtime/play/playShot.js';
import { createPlayAudio } from '../runtime/play/playAudio.js';
import { materialIdFromActorHit, surfaceIdFromLocalHit } from '../geometry/hitSurface.js';
import { createNpcCharacterActor } from '../editor/npcCharacterFactory.js';

function floorWorld() {
  const world = new World({ name: 'Sounds', schemaVersion: 2 });
  const floor = createBrushFromBounds({
    kind: 'box',
    min: { x: -500, y: -20, z: -500 },
    max: { x: 500, y: 0, z: 500 },
    gridSize: 25,
    name: 'Floor',
    operation: 'add',
  });
  floor.id = 'floor';
  const brush = floor.getComponent('Brush');
  brush.materialId = 'mat_floor';
  brush.faceMaterials = { py: 'mat_floor_top', pz: 'mat_floor_side' };
  world.addActor(floor);
  return world;
}

function wallWorld() {
  const world = floorWorld();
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

describe('material sound fields', () => {
  it('normalizes missing sound slots to null and keeps assigned ids', () => {
    const legacy = normalizeMaterialDefinition({ id: 'mat_old', name: 'Old' });
    expect(legacy.schemaVersion).toBe(1);
    expect(legacy.footstepSoundId).toBeNull();
    expect(legacy.bodyHitSoundId).toBeNull();
    expect(legacy.objectHitSoundId).toBeNull();
    expect(legacy.wallSoundId).toBeNull();

    const assigned = createMaterialDefinition({
      footstepSoundId: ' aud_step ',
      wallSoundId: '',
      bodyHitSoundId: 'aud_body',
    });
    expect(assigned.footstepSoundId).toBe('aud_step');
    expect(assigned.wallSoundId).toBeNull();
    expect(assigned.bodyHitSoundId).toBe('aud_body');
  });

  it('lets an instance override sound slots', () => {
    expect(overridableMaterialKeys().has('footstepSoundId')).toBe(true);
    const parent = createMaterialDefinition({
      id: 'mat_parent',
      footstepSoundId: 'aud_parent',
      wallSoundId: 'aud_wall',
    });
    const inst = createMaterialInstance(parent, {
      id: 'mat_inst',
      overrides: { footstepSoundId: 'aud_child' },
    });
    const resolved = resolveMaterialInstance(inst, parent).definition;
    expect(resolved.footstepSoundId).toBe('aud_child');
    expect(resolved.wallSoundId).toBe('aud_wall');
  });

  it('tracks the four sound keys as hard asset references', () => {
    const refs = extractAssetReferences({
      id: 'mat_a',
      footstepSoundId: 'aud_step',
      bodyHitSoundId: 'aud_body',
      objectHitSoundId: 'aud_obj',
      wallSoundId: 'aud_wall',
    }, { ownerId: 'mat_a', ownerKind: 'material' });
    expect(refs.map((r) => `${r.key}:${r.targetId}`).sort()).toEqual([
      'bodyHitSoundId:aud_body',
      'footstepSoundId:aud_step',
      'objectHitSoundId:aud_obj',
      'wallSoundId:aud_wall',
    ]);
    expect(refs.every((r) => r.soft !== true)).toBe(true);
  });
});

describe('hit-to-material resolution', () => {
  it('picks the brush face from the local hit normal', () => {
    const world = floorWorld();
    const floor = world.getActor('floor');
    const brush = floor.getComponent('Brush');
    expect(surfaceIdFromLocalHit(brush, { x: 0, y: 1, z: 0 })).toBe('py');
    expect(surfaceIdFromLocalHit(brush, { x: 0, y: 0, z: 1 })).toBe('pz');
    expect(materialIdFromActorHit(floor, { x: 0, y: 1, z: 0 })).toBe('mat_floor_top');
    expect(materialIdFromActorHit(floor, { x: 0, y: 0, z: 1 })).toBe('mat_floor_side');
  });

  it('reads the enemy material from an NPC Character', () => {
    const actor = createNpcCharacterActor({
      characterId: 'char_enemy',
      materialId: 'mat_enemy_flesh',
      gridSize: 0,
      snapY: false,
    });
    expect(materialIdFromActorHit(actor, { x: 0, y: 0, z: 1 })).toBe('mat_enemy_flesh');
  });

  it('resolves a world-space floor hit to the top face material', () => {
    const world = floorWorld();
    const resolved = resolvePlayHitMaterial(world, {
      actor: world.getActor('floor'),
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
    });
    expect(resolved.materialId).toBe('mat_floor_top');
    expect(resolved.prop).toBe(false);
  });

  it('uses a primitive prop material and marks the actor as a prop', () => {
    const world = new World({ name: 'Prop', schemaVersion: 2 });
    const actor = new Actor({
      id: 'crate',
      name: 'Crate',
      transform: new Transform({ position: { x: 0, y: 40, z: 0 } }),
    });
    actor.addComponent(new PrimitiveMeshComponent({
      primitive: 'box',
      materialId: 'mat_crate',
      collidable: true,
      collisionType: 'box',
    }));
    world.addActor(actor);
    const resolved = resolvePlayHitMaterial(world, {
      actor,
      point: { x: 0, y: 0.4, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    });
    expect(resolved.materialId).toBe('mat_crate');
    expect(resolved.prop).toBe(true);
  });
});

describe('footstep and wall event choice', () => {
  it('stays silent on a player architecture hit and plays an object hit on a prop', () => {
    expect(choosePlayerContactSound({ prop: false, normalY: 0.1 })).toBeNull();
    expect(choosePlayerContactSound({ prop: false, normalY: 0.95 })).toBeNull();
    expect(choosePlayerContactSound({ prop: true, normalY: 0.1 })).toBe('objectHit');
    expect(choosePlayerContactSound({
      prop: true,
      normalY: 1,
      groundSupport: true,
    })).toBeNull();
  });

  it('uses Wall for a bullet hitting architecture and Object hit for a prop', () => {
    expect(chooseBulletImpactSound({ prop: false })).toBe('wall');
    expect(chooseBulletImpactSound({ prop: true })).toBe('objectHit');
  });

  it('lets a closer wall block an NPC shot and keeps a nearer NPC', () => {
    expect(resolvePlayShot({
      npcPick: { actorId: 'npc', distance: 4 },
      worldHit: { distance: 2 },
    }).kind).toBe('world');
    expect(resolvePlayShot({
      npcPick: { actorId: 'npc', distance: 1.5 },
      worldHit: { distance: 3 },
    }).kind).toBe('npc');
    expect(resolvePlayShot({ worldHit: { distance: 2 } }).kind).toBe('world');
    expect(resolvePlayShot({}).kind).toBe('miss');
  });
});

describe('Play physics names the hit collider', () => {
  it('returns the floor actor and top material from the ground probe', async () => {
    await ensureRapier();
    const world = floorWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    for (let i = 0; i < 30; i += 1) physics.step(PHYSICS_FIXED_DT);

    const hit = physics.getPlayerGroundHit();
    expect(hit?.actor?.id).toBe('floor');
    expect(hit.normal.y).toBeGreaterThan(0.7);
    const resolved = resolvePlayHitMaterial(world, hit);
    expect(resolved.materialId).toBe('mat_floor_top');
    physics.dispose();
  });

  it('reports a wall contact with a mostly vertical normal', async () => {
    await ensureRapier();
    const world = wallWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    for (let i = 0; i < 20; i += 1) physics.step(PHYSICS_FIXED_DT);
    physics.setPlayerVelocity(0, 0, 3);
    let wallHit = null;
    for (let i = 0; i < 90; i += 1) {
      physics.step(PHYSICS_FIXED_DT);
      wallHit = (physics.getPlayerContacts() || []).find((c) => c.actor?.id === 'wall') || wallHit;
      if (wallHit) break;
      physics.setPlayerVelocity(0, physics.playerBody.linvel().y, 3);
    }
    expect(wallHit, 'player reaches the wall').toBeTruthy();
    expect(Math.abs(wallHit.normal.y)).toBeLessThan(0.55);
    expect(resolvePlayHitMaterial(world, wallHit).materialId).toBe('mat_wall');
    physics.dispose();
  });

  it('names the wall actor from a camera-height shot ray', async () => {
    await ensureRapier();
    const world = wallWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    physics.step(PHYSICS_FIXED_DT);
    const hit = physics.castPlayRay({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, 8);
    expect(hit?.actor?.id).toBe('wall');
    expect(hit.distance).toBeGreaterThan(0.4);
    expect(resolvePlayHitMaterial(world, hit).materialId).toBe('mat_wall');
    physics.dispose();
  });
});

describe('gameplay sound playback', () => {
  it('plays a footstep from the floor material while grounded and moving', async () => {
    await ensureRapier();
    const world = floorWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    for (let i = 0; i < 30; i += 1) physics.step(PHYSICS_FIXED_DT);

    const played = [];
    const sounds = createMaterialGameplaySounds({
      world,
      physics,
      audio: { play: (id) => played.push(id) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        footstepSoundId: id === 'mat_floor_top' ? 'aud_step' : null,
        wallSoundId: 'aud_wall',
      }),
    });
    physics.setPlayerVelocity(0, 0, 2);
    for (let i = 0; i < 40; i += 1) {
      physics.step(PHYSICS_FIXED_DT);
      sounds.update(FOOTSTEP_STRIDE_SEC / 2);
      physics.setPlayerVelocity(0, physics.playerBody.linvel().y, 2);
    }
    expect(played).toContain('aud_step');
    sounds.dispose();
    physics.dispose();
  });

  it('stays silent when the player walks into a wall', async () => {
    await ensureRapier();
    const world = wallWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    for (let i = 0; i < 20; i += 1) physics.step(PHYSICS_FIXED_DT);

    const played = [];
    const sounds = createMaterialGameplaySounds({
      world,
      physics,
      audio: { play: (id) => played.push(id) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        wallSoundId: 'aud_wall',
      }),
    });
    physics.setPlayerVelocity(0, 0, 3);
    let wallHit = null;
    for (let i = 0; i < 90; i += 1) {
      physics.step(PHYSICS_FIXED_DT);
      sounds.update(PHYSICS_FIXED_DT);
      wallHit = (physics.getPlayerContacts() || []).find((c) => c.actor?.id === 'wall') || wallHit;
      physics.setPlayerVelocity(0, physics.playerBody.linvel().y, 3);
    }
    expect(wallHit, 'player reaches the wall').toBeTruthy();
    expect(played).not.toContain('aud_wall');
    sounds.dispose();
    physics.dispose();
  });

  it('stays silent when the material sound slot is empty', () => {
    const played = [];
    const audio = createPlayAudio({ getAudioUrl: () => null });
    expect(audio.play('aud_missing')).toBe(false);
    audio.dispose();
    const sounds = createMaterialGameplaySounds({
      world: floorWorld(),
      physics: {
        isPlayerGrounded: () => true,
        playerBody: { linvel: () => ({ x: 0, y: 0, z: 2 }) },
        getPlayerGroundHit: () => ({
          actor: floorWorld().getActor('floor'),
          collider: { handle: 1 },
          point: { x: 0, y: 0, z: 0 },
          normal: { x: 0, y: 1, z: 0 },
        }),
        getPlayerContacts: () => [],
      },
      audio: { play: (id) => played.push(id) },
      getMaterialDefinition: (id) => createMaterialDefinition({ id }),
    });
    sounds.update(FOOTSTEP_STRIDE_SEC);
    expect(played).toEqual([]);
    sounds.dispose();
  });

  it('plays the wall sound when a bullet hits architecture', async () => {
    await ensureRapier();
    const world = wallWorld();
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.step(PHYSICS_FIXED_DT);
    const played = [];
    const sounds = createMaterialGameplaySounds({
      world,
      physics,
      audio: { play: (id) => played.push(id) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        wallSoundId: id === 'mat_wall' ? 'aud_wall' : null,
      }),
    });
    const hit = physics.castPlayRay({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 1 }, 8);
    expect(sounds.playBulletHit(hit)).toBe(true);
    expect(played).toEqual(['aud_wall']);
    sounds.dispose();
    physics.dispose();
  });

  it('plays the object-hit sound when a bullet hits a primitive prop', async () => {
    await ensureRapier();
    const world = floorWorld();
    const crate = new Actor({
      id: 'crate',
      name: 'Crate',
      transform: new Transform({ position: { x: 0, y: 50, z: 90 } }),
    });
    crate.addComponent(new PrimitiveMeshComponent({
      primitive: 'box',
      width: 80,
      height: 80,
      depth: 80,
      materialId: 'mat_crate',
      collidable: true,
      collisionType: 'box',
    }));
    world.addActor(crate);
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.step(PHYSICS_FIXED_DT);
    const played = [];
    const sounds = createMaterialGameplaySounds({
      world,
      physics,
      audio: { play: (id) => played.push(id) },
      getMaterialDefinition: (id) => createMaterialDefinition({
        id,
        objectHitSoundId: id === 'mat_crate' ? 'aud_obj' : null,
        wallSoundId: 'aud_wall',
      }),
    });
    const hit = physics.castPlayRay({ x: 0, y: 0.5, z: 0 }, { x: 0, y: 0, z: 1 }, 8);
    expect(hit?.actor?.id).toBe('crate');
    expect(sounds.playBulletHit(hit)).toBe(true);
    expect(played).toEqual(['aud_obj']);
    sounds.dispose();
    physics.dispose();
  });
});

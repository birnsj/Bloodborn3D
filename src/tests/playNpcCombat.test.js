import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { defaultPlayWeapon } from '../runtime/play/playWeapon.js';
import { createPlayHealth } from '../runtime/play/playHealth.js';
import { GameRuntime } from '../runtime/GameRuntime.js';

function prefabDef(id, health) {
  return normalizePrefabDefinition({
    id,
    name: id,
    health,
    actors: [{
      id: 'tpl_root',
      name: 'Root',
      parentId: null,
      transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      components: [],
    }],
    rootTemplateIds: ['tpl_root'],
  });
}

function cameraAtNpc() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 1, 5);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld(true);
  return camera;
}

function npcMesh(z = 2) {
  const root = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
  root.position.set(0, 1, z);
  root.updateMatrixWorld(true);
  return root;
}

async function setupCombat({
  health = createDefaultHealthBlock({ health: 100 }),
  weaponDamage = 40,
  second = false,
  delayHealth = null,
} = {}) {
  const def = prefabDef('prefab_npc_health', health);
  const world = new World({ name: 'Play', schemaVersion: 2 });
  const first = instantiatePrefab(def, world, { getDefinition: (id) => (id === def.id ? def : null) });
  const firstId = first.rootActorIds[0];
  let secondId = null;
  if (second) {
    const placed = instantiatePrefab(def, world, { getDefinition: (id) => (id === def.id ? def : null) });
    secondId = placed.rootActorIds[0];
  }
  const plain = new Actor({ id: 'npc_plain', name: 'Plain', transform: new Transform() });
  world.addActor(plain);

  const playHealth = createPlayHealth();
  const defs = { [def.id]: def };
  const start = playHealth.start(world, async (id) => {
    if (delayHealth) await delayHealth;
    return defs[id] || null;
  });

  const npcs = [
    { actorId: firstId, root: npcMesh(2), ragdolled: false },
  ];
  if (secondId) npcs.push({ actorId: secondId, root: npcMesh(-4), ragdolled: false });
  const plainRoot = npcMesh(0.2);
  plainRoot.position.x = 8;
  plainRoot.updateMatrixWorld(true);
  npcs.push({ actorId: 'npc_plain', root: plainRoot, ragdolled: false });

  const fires = [];
  const particles = [];
  const runtime = Object.create(GameRuntime.prototype);
  runtime.mode = 'play';
  runtime._playToken = 1;
  runtime.world = world;
  runtime.player = { camera: cameraAtNpc() };
  runtime.physics = { castPlayRay: () => null };
  runtime._equippedWeapon = { ...defaultPlayWeapon(), damage: weaponDamage, range: 2000 };
  runtime._equippedWeaponLoad = Promise.resolve(runtime._equippedWeapon);
  runtime._playAudio = { play() {} };
  runtime._hitDecals = { spawn() {} };
  runtime._hitParticles = { spawn: (hit) => particles.push(hit?.actor?.id || hit?.actorId || true) };
  runtime._materialSounds = { playBulletHit() {} };
  runtime._playHealth = playHealth;
  runtime._npcPlay = {
    list: () => npcs,
    fire: async (_camera, opts = {}) => {
      fires.push({ actorId: opts.actorId, force: opts.force });
      const npc = npcs.find((row) => row.actorId === opts.actorId);
      if (!npc || npc.ragdolled) return false;
      npc.ragdolled = true;
      return true;
    },
    resetAll: async () => {
      for (const npc of npcs) npc.ragdolled = false;
      return npcs.length;
    },
  };

  return {
    runtime,
    playHealth,
    start,
    world,
    firstId,
    secondId,
    fires,
    particles,
    npcs,
    camera: runtime.player.camera,
  };
}

describe('Play NPC weapon Health', () => {
  it('needs multiple hits to kill and ragdolls only on the lethal hit', async () => {
    const ctx = await setupCombat({ weaponDamage: 40 });
    await ctx.start;
    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).currentHealth).toBe(60);
    expect(ctx.fires).toEqual([]);
    expect(ctx.npcs[0].ragdolled).toBe(false);

    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).currentHealth).toBe(20);
    expect(ctx.fires).toEqual([]);

    await ctx.runtime._firePlayShot(ctx.camera, 0.91);
    expect(ctx.playHealth.get(ctx.firstId)).toMatchObject({ currentHealth: 0, dead: true });
    expect(ctx.fires).toEqual([{ actorId: ctx.firstId, force: 0.91 }]);
    expect(ctx.particles.length).toBe(3);

    await ctx.runtime._firePlayShot(ctx.camera, 0.91);
    expect(ctx.fires).toHaveLength(1);
    ctx.playHealth.dispose();
  });

  it('misses an NPC beyond the converted Weapon range', async () => {
    const ctx = await setupCombat({ weaponDamage: 40 });
    ctx.runtime._equippedWeapon.range = 200;
    await ctx.start;
    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).currentHealth).toBe(100);
    expect(ctx.fires).toEqual([]);
    ctx.playHealth.dispose();
  });

  it('keeps independent Health on two NPC instances', async () => {
    const ctx = await setupCombat({ second: true, weaponDamage: 25 });
    await ctx.start;
    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).currentHealth).toBe(75);
    expect(ctx.playHealth.get(ctx.secondId).currentHealth).toBe(100);
    ctx.playHealth.dispose();
  });

  it('leaves an invulnerable NPC animated and regenerates after the delay', async () => {
    const immune = await setupCombat({
      health: createDefaultHealthBlock({ health: 100, invulnerable: true }),
      weaponDamage: 40,
    });
    await immune.start;
    await immune.runtime._firePlayShot(immune.camera, 0.68);
    expect(immune.playHealth.get(immune.firstId).currentHealth).toBe(100);
    expect(immune.fires).toEqual([]);
    immune.playHealth.dispose();

    const regen = await setupCombat({
      health: createDefaultHealthBlock({
        health: 100,
        regenerationEnabled: true,
        regenerationRate: 10,
        regenerationDelay: 1,
      }),
      weaponDamage: 40,
    });
    await regen.start;
    await regen.runtime._firePlayShot(regen.camera, 0.68);
    expect(regen.playHealth.get(regen.firstId).currentHealth).toBe(60);
    regen.playHealth.update(1);
    expect(regen.playHealth.get(regen.firstId).currentHealth).toBe(60);
    regen.playHealth.update(1);
    expect(regen.playHealth.get(regen.firstId).currentHealth).toBe(70);
    expect(regen.fires).toEqual([]);
    regen.playHealth.dispose();
  });

  it('ragdolls an NPC without Health on the first hit', async () => {
    const ctx = await setupCombat();
    await ctx.start;
    ctx.npcs[0].root.position.set(8, 1, 2);
    ctx.npcs[0].root.updateMatrixWorld(true);
    ctx.npcs[ctx.npcs.length - 1].root.position.set(0, 1, 0.2);
    ctx.npcs[ctx.npcs.length - 1].root.updateMatrixWorld(true);
    await ctx.runtime._firePlayShot(ctx.camera, 0.55);
    expect(ctx.playHealth.get('npc_plain')).toBeNull();
    expect(ctx.fires).toEqual([{ actorId: 'npc_plain', force: 0.55 }]);
    ctx.playHealth.dispose();
  });

  it('restores Health on NPC reset and on a new Play Health session', async () => {
    const ctx = await setupCombat({ weaponDamage: 100 });
    await ctx.start;
    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).dead).toBe(true);
    expect(ctx.npcs[0].ragdolled).toBe(true);

    ctx.playHealth.reset();
    await ctx.runtime._npcPlay.resetAll();
    ctx.runtime._ragdollDeadHealthNpcs();
    expect(ctx.playHealth.get(ctx.firstId)).toMatchObject({ currentHealth: 100, dead: false });
    expect(ctx.npcs[0].ragdolled).toBe(false);

    await ctx.runtime._firePlayShot(ctx.camera, 0.68);
    expect(ctx.playHealth.get(ctx.firstId).dead).toBe(true);
    ctx.playHealth.dispose();

    const restarted = createPlayHealth();
    await restarted.start(ctx.world, async () => prefabDef('prefab_npc_health', createDefaultHealthBlock({ health: 100 })));
    expect(restarted.get(ctx.firstId)).toMatchObject({ currentHealth: 100, dead: false });
    restarted.dispose();
  });

  it('waits for Health init so a shot cannot ragdoll a Health NPC early', async () => {
    let release;
    const delayHealth = new Promise((resolve) => {
      release = resolve;
    });
    const ctx = await setupCombat({ weaponDamage: 40, delayHealth });
    const shot = ctx.runtime._firePlayShot(ctx.camera, 0.68);
    await Promise.resolve();
    expect(ctx.fires).toEqual([]);
    expect(ctx.playHealth.get(ctx.firstId)).toBeNull();

    release();
    await ctx.start;
    await shot;
    expect(ctx.playHealth.get(ctx.firstId).currentHealth).toBe(60);
    expect(ctx.fires).toEqual([]);
    expect(ctx.npcs[0].ragdolled).toBe(false);
    ctx.playHealth.dispose();
  });

  it('does not damage or ragdoll an NPC whose Health is zero or disabled', async () => {
    const zero = await setupCombat({
      health: createDefaultHealthBlock({ health: 0 }),
    });
    await zero.start;
    expect(zero.playHealth.get(zero.firstId)).toMatchObject({ currentHealth: 0, dead: false });
    zero.runtime._ragdollDeadHealthNpcs();
    expect(zero.fires).toEqual([]);
    await zero.runtime._firePlayShot(zero.camera, 0.68);
    expect(zero.playHealth.get(zero.firstId)).toMatchObject({ currentHealth: 0, dead: false });
    expect(zero.fires).toEqual([]);
    expect(zero.npcs[0].ragdolled).toBe(false);
    zero.playHealth.dispose();

    const disabled = await setupCombat({
      health: createDefaultHealthBlock({ enabled: false, health: 100 }),
    });
    await disabled.start;
    await disabled.runtime._firePlayShot(disabled.camera, 0.68);
    expect(disabled.playHealth.get(disabled.firstId)).toMatchObject({ currentHealth: 100, dead: false });
    expect(disabled.fires).toEqual([]);
    expect(disabled.npcs[0].ragdolled).toBe(false);
    disabled.playHealth.dispose();
  });
});

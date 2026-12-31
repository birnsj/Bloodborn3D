import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { createPrefabInstance, setOverride } from '../prefabs/prefabInstance.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import {
  createPlayHealth,
  resolvePlayHealthConfig,
} from '../runtime/play/playHealth.js';

function prefabWithHealth(id, health, actors = true) {
  return normalizePrefabDefinition({
    id,
    name: id,
    health,
    actors: actors
      ? [{
        id: 'tpl_root',
        name: 'Root',
        parentId: null,
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
        components: [],
      }]
      : [],
    rootTemplateIds: actors ? ['tpl_root'] : [],
  });
}

function place(world, def, getDefinition) {
  return instantiatePrefab(def, world, {
    getDefinition: getDefinition || ((id) => (id === def.id ? def : null)),
  });
}

describe('Play runtime Health', () => {
  it('gives each placed instance its own health and leaves actors without Health unchanged', async () => {
    const healthy = prefabWithHealth('prefab_health', createDefaultHealthBlock({ health: 80 }));
    const plain = prefabWithHealth('prefab_plain', undefined);
    const world = new World({ name: 'Play', schemaVersion: 2 });
    world.addActor(new Actor({
      id: 'loose',
      name: 'Loose',
      transform: new Transform(),
    }));
    const first = place(world, healthy);
    const second = place(world, healthy);
    place(world, plain);
    const source = JSON.stringify(healthy.health);

    const play = createPlayHealth();
    await play.start(world, async (id) => (id === healthy.id ? healthy : id === plain.id ? plain : null));

    expect(play.get(first.rootActorIds[0])).toMatchObject({
      currentHealth: 80,
      maximumHealth: 80,
      dead: false,
    });
    expect(play.get(second.instanceId).currentHealth).toBe(80);
    expect(play.get('loose')).toBeNull();
    expect(play.get(world.actors.find((a) => a.prefab?.prefabId === plain.id)?.id)).toMatchObject({
      currentHealth: 0,
      dead: false,
    });

    play.damage(first.instanceId, 30);
    expect(play.get(first.instanceId).currentHealth).toBe(50);
    expect(play.get(second.instanceId).currentHealth).toBe(80);
    expect(JSON.stringify(healthy.health)).toBe(source);
    play.dispose();
  });

  it('initializes from inherited and overridden prefab Health', async () => {
    const parent = prefabWithHealth('prefab_health_parent', createDefaultHealthBlock({ health: 100 }));
    let child = createPrefabInstance(parent, { id: 'prefab_health_child', name: 'Child' });
    child = setOverride(child, 'health.health', 25, parent);
    const defs = {
      [parent.id]: parent,
      [child.id]: child,
    };
    const world = new World({ name: 'Play', schemaVersion: 2 });
    const placed = instantiatePrefab(child, world, {
      getDefinition: (id) => defs[id] || null,
    });
    expect(await resolvePlayHealthConfig(child.id, async (id) => defs[id] || null)).toMatchObject({
      enabled: true,
      health: 25,
    });

    const play = createPlayHealth();
    await play.start(world, async (id) => defs[id] || null);
    expect(play.get(placed.instanceId)).toMatchObject({
      currentHealth: 25,
      maximumHealth: 25,
      dead: false,
    });
    play.dispose();
  });

  it('applies damage, healing, invulnerability, clamp, and death once', async () => {
    const def = prefabWithHealth('prefab_health', createDefaultHealthBlock({
      health: 100,
      invulnerable: false,
    }));
    const world = new World({ name: 'Play', schemaVersion: 2 });
    const placed = place(world, def);
    const events = [];
    const play = createPlayHealth();
    play.subscribe((event) => events.push(event.type));
    await play.start(world, async () => def);

    play.damage(placed.instanceId, 15);
    expect(play.get(placed.instanceId).currentHealth).toBe(85);
    play.heal(placed.instanceId, 100);
    expect(play.get(placed.instanceId).currentHealth).toBe(100);
    play.damage(placed.instanceId, 150);
    expect(play.get(placed.instanceId)).toMatchObject({ currentHealth: 0, dead: true });
    play.damage(placed.instanceId, 10);
    play.heal(placed.instanceId, 20);
    expect(play.get(placed.instanceId)).toMatchObject({ currentHealth: 0, dead: true });
    expect(events.filter((type) => type === 'death')).toHaveLength(1);
    expect(events).toContain('damage');
    expect(events).toContain('healthChanged');
    play.dispose();

    const immune = prefabWithHealth('prefab_immune', createDefaultHealthBlock({ health: 100, invulnerable: true }));
    const immuneWorld = new World({ name: 'Play', schemaVersion: 2 });
    const immunePlaced = place(immuneWorld, immune);
    const immunePlay = createPlayHealth();
    await immunePlay.start(immuneWorld, async () => immune);
    immunePlay.damage(immunePlaced.instanceId, 40);
    expect(immunePlay.get(immunePlaced.instanceId).currentHealth).toBe(100);
    immunePlay.dispose();
  });

  it('waits for regeneration delay, then regenerates at the authored rate', async () => {
    const def = prefabWithHealth('prefab_regen', createDefaultHealthBlock({
      health: 100,
      regenerationEnabled: true,
      regenerationRate: 10,
      regenerationDelay: 2,
    }));
    const world = new World({ name: 'Play', schemaVersion: 2 });
    const placed = place(world, def);
    const play = createPlayHealth();
    await play.start(world, async () => def);
    play.damage(placed.instanceId, 20);
    expect(play.get(placed.instanceId).currentHealth).toBe(80);
    play.update(1.5);
    expect(play.get(placed.instanceId).currentHealth).toBe(80);
    play.update(0.5);
    expect(play.get(placed.instanceId).currentHealth).toBe(80);
    play.update(1);
    expect(play.get(placed.instanceId).currentHealth).toBe(90);
    play.update(10);
    expect(play.get(placed.instanceId).currentHealth).toBe(100);
    play.dispose();
  });

  it('resets runtime health without changing the prefab block', async () => {
    const def = prefabWithHealth('prefab_health', createDefaultHealthBlock({ health: 70 }));
    const world = new World({ name: 'Play', schemaVersion: 2 });
    const placed = place(world, def);
    const before = JSON.stringify(def);
    const play = createPlayHealth();
    await play.start(world, async () => def);
    play.damage(placed.instanceId, 70);
    expect(play.get(placed.instanceId).dead).toBe(true);
    play.reset();
    expect(play.get(placed.instanceId)).toMatchObject({
      currentHealth: 70,
      maximumHealth: 70,
      dead: false,
    });
    play.damage(placed.instanceId, 70);
    expect(play.get(placed.instanceId).dead).toBe(true);
    expect(JSON.stringify(def)).toBe(before);
    play.dispose();
  });

  it('ignores damage when Health is disabled or zero', async () => {
    const disabled = prefabWithHealth('prefab_health_off', createDefaultHealthBlock({
      enabled: false,
      health: 100,
    }));
    const zero = prefabWithHealth('prefab_health_zero', createDefaultHealthBlock({ health: 0 }));
    const world = new World({ name: 'Play', schemaVersion: 2 });
    const off = place(world, disabled);
    const empty = place(world, zero);
    const play = createPlayHealth();
    await play.start(world, async (id) => (id === disabled.id ? disabled : id === zero.id ? zero : null));
    play.damage(off.instanceId, 40);
    play.damage(empty.instanceId, 40);
    expect(play.get(off.instanceId)).toMatchObject({ currentHealth: 100, dead: false });
    expect(play.get(empty.instanceId)).toMatchObject({ currentHealth: 0, dead: false });
    play.dispose();
  });
});

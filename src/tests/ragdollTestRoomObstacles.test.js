import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { PhysicsWorld, ensureRapier } from '../runtime/PhysicsWorld.js';
import { levelFixturePath } from './helpers/fixturePaths.js';

const OBSTACLE_IDS = [
  'actor_rtr_crate',
  'actor_rtr_pillar',
  'actor_rtr_barrier',
  'actor_rtr_block',
];

describe('ragdoll-test-room obstacles', () => {
  const raw = JSON.parse(readFileSync(levelFixturePath('ragdoll-test-room.json'), 'utf8'));

  it('authors collidable crate, pillar, barrier, and corner block brushes', () => {
    const world = deserializeLevel(raw);
    for (const id of OBSTACLE_IDS) {
      const actor = world.getActor(id);
      expect(actor, id).toBeTruthy();
      const brush = actor.getComponent('Brush');
      expect(brush?.enabled).not.toBe(false);
      expect(brush?.collidable).not.toBe(false);
    }
    expect(world.actors.filter((a) => a.getComponent('NpcCharacter')).length).toBe(4);
    for (const actor of world.actors.filter((a) => a.getComponent('NpcCharacter'))) {
      expect(actor.getComponent('NpcCharacter').materialId).toBe('mat_enemy_flesh');
    }
  });

  it('builds Play static colliders for the room walls and obstacles', async () => {
    await ensureRapier();
    const world = deserializeLevel(raw);
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    for (const id of OBSTACLE_IDS) {
      expect(physics._bodies.has(id), id).toBe(true);
    }
    const snaps = physics.exportStaticColliderSnapshots();
    expect(snaps.length).toBeGreaterThanOrEqual(9);
    physics.dispose();
  });
});

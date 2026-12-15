import { describe, expect, it } from 'vitest';
import {
  createDungeonLevelData,
  createDungeonWorld,
} from '../editor/dungeonMapFactory.js';
import { validateWorldSubtractComplexity } from '../runtime/brushGeometry.js';

describe('createDungeonWorld', () => {
  it('builds a subtractive dungeon with rooms, doorways, secrets, and spawn', () => {
    const world = createDungeonWorld();
    expect(world.mapMode).toBe('subtractive');
    expect(world.name).toBe('Dungeon');

    const solid = world.actors.find((a) => a.tags?.includes('world-solid'));
    expect(solid).toBeTruthy();
    expect(solid.locked).toBe(true);
    const brush = solid.getComponent('Brush');
    expect(brush.operation).toBe('add');
    expect(brush.materialId).toBe('mat_hall_stone');
    expect(brush.uv?.scale?.y).toBe(1);

    const rooms = world.actors.filter((a) => a.tags?.includes('dungeon-room'));
    const doorways = world.actors.filter((a) => a.tags?.includes('dungeon-doorway'));
    const secrets = world.actors.filter((a) => a.tags?.includes('dungeon-secret'));
    const pillars = world.actors.filter((a) => a.tags?.includes('dungeon-pillar'));
    expect(rooms).toHaveLength(28);
    expect(doorways.length).toBeGreaterThanOrEqual(20);
    expect(secrets).toHaveLength(4);
    expect(pillars).toHaveLength(8);

    for (const room of rooms) {
      const b = room.getComponent('Brush');
      expect(b.operation).toBe('subtract');
      expect(b.size.y).toBe(300);
    }

    expect(world.actors.some((a) => a.getComponent('PlayerSpawn'))).toBe(true);
    expect(world.actors.some((a) => a.getComponent('Stair'))).toBe(true);
    expect(world.actors.filter((a) => a.getComponent('Light')).length).toBeGreaterThanOrEqual(4);

    const complexity = validateWorldSubtractComplexity(world);
    expect(complexity.ok).toBe(true);
  });

  it('serializes with mapMode subtractive', () => {
    const data = createDungeonLevelData({ name: 'Dungeon' });
    expect(data.mapMode).toBe('subtractive');
    expect(data.name).toBe('Dungeon');
  });
});

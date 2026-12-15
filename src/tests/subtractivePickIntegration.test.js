/**
 * Integration helpers for subtractive pick (spatial ownership + never World Solid).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import {
  findSubtractBrushOwningPoint,
  resolveActorIdFromWorldHits,
} from '../runtime/sceneView/actorPickPreference.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('subtractive dungeon spatial pick', () => {
  it('dungeon vestibule side wall resolves to Vestibule (not World Solid)', () => {
    const raw = JSON.parse(
      readFileSync(join(root, 'public/assets/Project Content/Levels/dungeon.json'), 'utf8'),
    );
    const world = deserializeLevel(raw);
    const vestibule = world.actors.find((a) => a.name === '2 Vestibule');
    const solid = world.actors.find((a) => a.tags?.includes('world-solid'));
    expect(vestibule).toBeTruthy();
    expect(solid).toBeTruthy();
    const pos = vestibule.transform.position;
    const size = vestibule.getComponent('Brush').size;
    // +X side has no doorway — owns Vestibule. (+Z would correctly own Door 2-3.)
    const point = {
      x: pos.x + size.x * 0.5,
      y: pos.y,
      z: pos.z,
    };
    const ownerId = findSubtractBrushOwningPoint(world, point, { x: -1, y: 0, z: 0 });
    expect(ownerId).toBe(vestibule.id);

    const resolved = resolveActorIdFromWorldHits([
      {
        actorId: solid.id,
        distance: 1,
        editorOnly: false,
        worldSolid: true,
        tags: ['world-solid'],
        point,
        normal: { x: -1, y: 0, z: 0 },
      },
    ], { world });
    expect(resolved).toBe(vestibule.id);
    expect(resolved).not.toBe(solid.id);
  });
});

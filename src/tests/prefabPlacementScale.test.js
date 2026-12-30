import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';

function scaledPrefab() {
  return normalizePrefabDefinition({
    id: 'prefab_scaled',
    name: 'Scaled',
    actors: [
      {
        id: 'tpl_root',
        name: 'Root',
        parentId: null,
        transform: {
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.25, y: 0.25, z: 0.25 },
        },
        components: [],
      },
    ],
    sockets: [],
  });
}

describe('prefab placement scale', () => {
  it('keeps the authored root scale when placement omits scale', () => {
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(scaledPrefab(), world, { position: { x: 10, y: 0, z: 0 } });
    expect(placed.actors[0].transform.scale).toEqual({ x: 0.25, y: 0.25, z: 0.25 });
    expect(placed.actors[0].transform.position).toEqual({ x: 10, y: 0, z: 0 });
  });

  it('still applies an explicit placement scale', () => {
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(scaledPrefab(), world, {
      position: { x: 0, y: 0, z: 0 },
      scale: { x: 2, y: 2, z: 2 },
    });
    expect(placed.actors[0].transform.scale).toEqual({ x: 2, y: 2, z: 2 });
  });
});

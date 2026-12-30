// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useEffect } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';

vi.mock('../io/charactersClient.js', () => ({
  loadCharacterPrefab: async (id) => ({ prefab: { id: `prefab_${id}`, name: id, actors: [], sockets: [] } }),
  saveCharacterPrefab: async () => ({ prefab: {} }),
}));

const { useCharacterOwnedMap } = await import('../editor/characters/useCharacterOwnedMap.js');

afterEach(async () => { await cleanupMounted(); });

function Probe({ getPrefabDefinition, onReady }) {
  const map = useCharacterOwnedMap({ characterId: 'hero', getPrefabDefinition });
  useEffect(() => { onReady(map); });
  return null;
}

async function setup(defs = {}) {
  const ref = {};
  const getPrefabDefinition = vi.fn(async (id) => defs[id] || null);
  await mount(h(Probe, { getPrefabDefinition, onReady: (map) => { ref.map = map; } }));
  ref.place = async (assetKind, assetId, position) => {
    let placed;
    await act(async () => {
      placed = await ref.map.placeDrop(
        { action: 'place', assetKind, assetId, entry: { id: assetId, name: assetId } },
        position,
      );
    });
    return placed;
  };
  return ref;
}

function parentPrefab() {
  const source = createOwnedMapSession();
  const actor = source.placeMeshAsset({ id: 'mesh_crate', name: 'Crate' }, { x: 0, y: 0, z: 0 });
  return normalizePrefabDefinition({ id: 'prefab_parent', name: 'Parent', actors: [actor.toJSON()], schemaVersion: 2 });
}

describe('character Prefab drop placement', () => {
  it('places a prefab instance with its parent contents', async () => {
    const ref = await setup({
      prefab_parent: parentPrefab(),
      prefab_child: normalizePrefabDefinition({ id: 'prefab_child', name: 'Child', parentId: 'prefab_parent', actors: [] }),
    });
    expect(await ref.place('prefab', 'prefab_child')).toBeTruthy();
    const names = ref.map.session.world.actors.map((a) => a.name);
    expect(names).toContain('Crate');
  });

  it('still places plain prefabs, meshes and particles at the character drop spot', async () => {
    const ref = await setup({ prefab_parent: parentPrefab() });
    expect(await ref.place('prefab', 'prefab_parent')).toBeTruthy();
    const mesh = await ref.place('mesh', 'mesh_a');
    const particle = await ref.place('particle', 'fx_a');
    for (const actor of [mesh, particle]) {
      // The default (80, 0, 80) spot lands on the 25-unit grid.
      expect(actor.transform.position.x).toBe(75);
      expect(actor.transform.position.z).toBe(75);
    }
  });

  it('places nothing for a missing prefab or a non-place drop', async () => {
    const ref = await setup();
    expect(await ref.place('prefab', 'prefab_missing')).toBeNull();
    expect(await ref.map.placeDrop({ action: 'assign-mesh' })).toBeNull();
    expect(ref.map.session.world.actors).toHaveLength(0);
  });
});

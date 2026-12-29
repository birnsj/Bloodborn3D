/**
 * Prefab Editor drop rule: a dropped prefab may not nest the open prefab inside itself.
 */
import { describe, expect, it } from 'vitest';
import { prefabNestingRefusal } from '../editor/prefabs/prefabEditorDrop.js';

const defs = {
  prefab_open: { id: 'prefab_open', actors: [] },
  prefab_leaf: { id: 'prefab_leaf', actors: [] },
  prefab_mid: { id: 'prefab_mid', actors: [{ prefab: { prefabId: 'prefab_open' } }] },
  prefab_top: { id: 'prefab_top', nestedPrefabIds: ['prefab_mid'], actors: [] },
};
const get = async (id) => defs[id] || null;

describe('prefabEditorDrop', () => {
  it('refuses the open prefab itself', async () => {
    expect(await prefabNestingRefusal('prefab_open', 'prefab_open', get)).toMatch(/nest inside itself/);
  });

  it('refuses a prefab that contains the open prefab further down', async () => {
    expect(await prefabNestingRefusal('prefab_open', 'prefab_top', get)).toMatch(/nest inside itself/);
  });

  it('allows an unrelated prefab, or any prefab before one is open', async () => {
    expect(await prefabNestingRefusal('prefab_open', 'prefab_leaf', get)).toBeNull();
    expect(await prefabNestingRefusal(null, 'prefab_open', get)).toBeNull();
  });
});

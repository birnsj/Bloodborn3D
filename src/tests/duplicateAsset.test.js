import { describe, expect, it } from 'vitest';
import {
  assetKindSupportsDuplicate,
  duplicateAssetDisplayName,
} from '../assets/duplicateAsset.js';
import { prefabDefinitionForDuplicate } from '../prefabs/PrefabDefinition.js';

describe('duplicateAsset', () => {
  it('supports common Content Browser kinds but not levels', () => {
    expect(assetKindSupportsDuplicate('texture')).toBe(true);
    expect(assetKindSupportsDuplicate('mesh')).toBe(true);
    expect(assetKindSupportsDuplicate('material')).toBe(true);
    expect(assetKindSupportsDuplicate('prefab')).toBe(true);
    expect(assetKindSupportsDuplicate('skybox')).toBe(true);
    expect(assetKindSupportsDuplicate('level')).toBe(false);
  });

  it('builds a Copy display name', () => {
    expect(duplicateAssetDisplayName('Dawn')).toBe('Dawn Copy');
    expect(duplicateAssetDisplayName('  ')).toBe('Asset Copy');
  });

  it('duplicates a prefab definition without keeping the source id', () => {
    const copy = prefabDefinitionForDuplicate({
      id: 'prefab_a',
      name: 'Crate',
      type: 'prefab',
      rootTemplateIds: ['t1'],
      actors: [{ id: 't1', name: 'Box' }],
      nestedPrefabIds: [],
    });
    expect(copy.name).toBe('Crate Copy');
    expect(copy.id).toBeUndefined();
    expect(copy.actors).toEqual([{ id: 't1', name: 'Box' }]);
    expect(copy.rootTemplateIds).toEqual(['t1']);
  });
});

import { describe, expect, it } from 'vitest';
import {
  isModularPieceFolder,
  loadExistingModularPieces,
  modularPieceAssets,
  partialFromPrefab,
} from '../editor/modularPieces/existingPieces.js';

const wall = {
  id: 'prefab_wall',
  name: 'Wall 1 m',
  actors: [{
    name: 'Wall 1 m',
    components: [{
      type: 'ModularPiece',
      shape: 'box',
      params: { width: 100, height: 300, depth: 20 },
      color: '#8a9099',
      grid: { measure: '2048' },
      naming: { auto: false },
    }],
  }],
};

describe('modular piece existing prefabs', () => {
  it('lists prefabs in the Engine and Project Modular Pieces folders', () => {
    expect(isModularPieceFolder('Engine Content/Modular Pieces')).toBe(true);
    expect(isModularPieceFolder('Project Content/Modular Pieces')).toBe(true);
    expect(isModularPieceFolder('Engine Content/Modular Pieces/Textures')).toBe(false);
    const assets = modularPieceAssets({
      assets: [
        { id: 'prefab_wall', kind: 'prefab', folder: 'Engine Content/Modular Pieces', name: 'Wall 1 m' },
        { id: 'tex_measure_2048', kind: 'texture', folder: 'Engine Content/Modular Pieces/Textures', name: 'Measure 2048' },
        { id: 'prefab_other', kind: 'prefab', folder: 'Engine Content/Prefabs', name: 'Other' },
        { id: 'prefab_project', kind: 'prefab', folder: 'Project Content/Modular Pieces', name: 'Porch' },
      ],
    });
    expect(assets.map((asset) => asset.id)).toEqual(['prefab_wall', 'prefab_project']);
  });

  it('turns a saved modular-piece prefab into a list row', () => {
    expect(partialFromPrefab(wall, 'Engine Content/Modular Pieces')).toMatchObject({
      id: 'prefab_wall',
      name: 'Wall 1 m',
      shape: 'box',
      autoName: false,
      params: { width: 100, height: 300, depth: 20 },
      exports: [{ prefabId: 'prefab_wall', folder: 'Engine Content/Modular Pieces' }],
    });
    expect(partialFromPrefab({ id: 'prefab_other', actors: [{ components: [{ type: 'Mesh' }] }] }, 'Engine Content/Modular Pieces')).toBeNull();
  });

  it('loads saved modular pieces from the asset registry', async () => {
    const result = await loadExistingModularPieces({
      fetchRegistry: async () => ({
        assets: [
          { id: 'prefab_wall', kind: 'prefab', folder: 'Engine Content/Modular Pieces', name: 'Wall 1 m' },
          { id: 'prefab_bad', kind: 'prefab', folder: 'Engine Content/Modular Pieces', name: 'Broken' },
        ],
      }),
      fetchPrefab: async (id) => {
        if (id === 'prefab_bad') throw new Error('missing');
        return wall;
      },
    });
    expect(result.partials).toHaveLength(1);
    expect(result.partials[0].name).toBe('Wall 1 m');
    expect(result.failed).toEqual(['Broken']);
  });
});

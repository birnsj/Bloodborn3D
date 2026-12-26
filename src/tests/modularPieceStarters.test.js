import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { World } from '../core/World.js';
import {
  STARTER_GRID,
  STARTER_PIECE_FOLDER,
  STARTER_PIECES,
  starterPieceErrors,
} from '../geometry/modularPiece/starterPieces.js';
import { createDraftStore, rowName } from '../editor/modularPieces/draftStore.js';
import { partialFromPrefab } from '../editor/modularPieces/existingPieces.js';
import { measureAssets } from '../materials/modularGridSpec.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS = path.join(ROOT, 'public', 'assets');

describe('modular piece starter kit', () => {
  it('keeps every starter buildable at the building-set sizes', () => {
    expect(STARTER_PIECES.length).toBeGreaterThan(12);
    for (const entry of STARTER_PIECES) {
      expect(starterPieceErrors(entry), entry.name).toEqual([]);
    }
    const wall = STARTER_PIECES.find((entry) => entry.id === 'prefab_starter_wall_3m');
    expect(wall.params).toEqual({ width: 300, height: 300, depth: 20 });
    const door = STARTER_PIECES.find((entry) => entry.id === 'prefab_starter_door_leaf');
    expect(door.params).toEqual({ width: 100, height: 220, depth: 20 });
    const roman = STARTER_PIECES.find((entry) => entry.id === 'prefab_starter_doorway_roman');
    expect(roman.params.width - roman.params.thickness * 2).toBe(100);
    expect(roman.params.height - roman.params.thickness).toBe(270);
  });

  it('maps every starter to Measure 2048', () => {
    expect(STARTER_GRID.measure).toBe('2048');
    expect(STARTER_GRID.texelsPerMeter).toBe(2048);
    // A 3 m wall face is three 1 m tiles. One 2048 map is not stretched across it.
    expect(300 / 100).toBe(3);

    const registry = JSON.parse(fs.readFileSync(path.join(ASSETS, 'registry.json'), 'utf8'));
    const assets = measureAssets(STARTER_GRID);
    const material = registry.assets.find((asset) => asset.id === assets.materialId);
    expect(material?.folder).toBe('Engine Content/Modular Pieces/Materials');
    const texture = registry.assets.find((asset) => asset.id === assets.textureId);
    expect(texture?.folder).toBe('Engine Content/Modular Pieces/Textures');
    expect(texture.meta.width).toBe(2048);
    expect(texture.meta.height).toBe(2048);

    for (const entry of STARTER_PIECES) {
      const asset = registry.assets.find((item) => item.id === entry.id);
      expect(asset?.folder, entry.name).toBe(STARTER_PIECE_FOLDER);
      const definition = JSON.parse(fs.readFileSync(path.join(ASSETS, asset.path), 'utf8'));
      const world = new World({ name: 'starter' });
      instantiatePrefab(definition, world, { position: { x: 0, y: 0, z: 0 } });
      const piece = world.actors.map((actor) => actor.getComponent('ModularPiece')).find(Boolean);
      expect(piece.shape).toBe(entry.shape);
      expect(piece.grid.measure).toBe('2048');
      expect(piece.materialId).toBe(assets.materialId);
      expect(piece.textureAssetId).toBe(assets.textureId);
    }
  });

  it('reads the saved starter prefabs into the editor list', () => {
    const memory = new Map();
    const storage = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
    };
    const partials = STARTER_PIECES.map((entry) => {
      const definition = JSON.parse(fs.readFileSync(
        path.join(ASSETS, STARTER_PIECE_FOLDER, `${entry.id}.json`),
        'utf8',
      ));
      return partialFromPrefab(definition, STARTER_PIECE_FOLDER);
    });
    expect(partials.every(Boolean)).toBe(true);

    const store = createDraftStore({ storage, key: 'draft' });
    expect(store.getSnapshot().rows).toHaveLength(0);
    store.syncSavedPieces(partials);
    const names = store.getSnapshot().rows.map(rowName);
    expect(names).toEqual(STARTER_PIECES.map((entry) => entry.name));
    expect(store.getSnapshot().rows.every((row) => row.grid.texelsPerMeter === 2048)).toBe(true);
    expect(store.getSnapshot().rows[0].exports[0].prefabId).toBe('prefab_starter_wall_1m');

    store.updateRows([store.getSnapshot().rows[0].id], { params: { width: 120 } });
    store.select(store.getSnapshot().rows[1].id);
    store.deleteSelected();
    store.addRow({ name: 'Loose Box', autoName: false });
    expect(store.getSnapshot().rows).toHaveLength(STARTER_PIECES.length);

    store.syncSavedPieces(partials);
    const again = store.getSnapshot().rows;
    expect(again.map(rowName)).toContain('Wall 1 m');
    expect(again.map(rowName)).toContain('Wall 2 m');
    expect(again.map(rowName)).toContain('Loose Box');
    expect(again.find((row) => rowName(row) === 'Wall 1 m').params.width).toBe(120);
    expect(again).toHaveLength(STARTER_PIECES.length + 1);
  });
});

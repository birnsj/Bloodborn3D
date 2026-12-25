import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  __testInternals,
  __testResetAssetRoots,
  __testSetAssetRoots,
  importTextureBuffer,
  patchTextureAssetMeta,
} from '../../vite-plugins/assetFileApi.js';
import {
  createMaterialAsset,
  createPrefabAsset,
  updateMaterialAsset,
  updatePrefabAsset,
} from '../../vite-plugins/assetResourceOps.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex } from '../assets/assetDependencies.js';
import { planGamePackage } from '../assets/gamePackagePlan.js';
import { World } from '../core/World.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { createPieceRow } from '../editor/modularPieces/draftStore.js';
import { buildExportPlan, defaultDestinations } from '../editor/modularPieces/exportPlan.js';
import { runExport } from '../editor/modularPieces/exportWriter.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const api = {
  createFolder: (op) => __testInternals.applyFolderOpWithDisk(op),
  importTexture: (file, options) => importTextureBuffer(file.buffer, file.name, options),
  patchTextureMeta: patchTextureAssetMeta,
  createMaterial: createMaterialAsset,
  updateMaterial: updateMaterialAsset,
  createPrefab: createPrefabAsset,
  updatePrefab: updatePrefabAsset,
  bakeThumbnail: async () => null,
};

describe('modular piece export on disk', () => {
  let dir;
  const destinations = defaultDestinations('engine');
  const readRegistry = () => __testInternals.readRegistry({ syncDisk: true });
  const filesUnder = (folder) => fs.readdirSync(path.join(dir, folder), { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);

  async function exportRows(rows, actions = {}) {
    const registry = await readRegistry();
    return runExport({
      plan: buildExportPlan({ rows, registry, destinations }),
      actions,
      destinations,
      registry,
      api,
      renderTexture: async () => ({ buffer: PNG, name: 'grid.png' }),
    });
  }

  const rows = [createPieceRow({}), createPieceRow({ shape: 'arch' })];
  let first;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-modpiece-'));
    __testSetAssetRoots(dir);
    await readRegistry();
    first = await exportRows(rows);
  });

  afterAll(() => {
    __testResetAssetRoots();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('writes one shared texture and material and a prefab per piece in the chosen folders', async () => {
    expect(first.failed).toEqual([]);
    expect(filesUnder(destinations.pieces)).toHaveLength(2);
    expect(filesUnder(destinations.textures)).toHaveLength(1);
    expect(filesUnder(`${destinations.pieces}/Materials`)).toHaveLength(1);
    const registry = await readRegistry();
    for (const folder of [destinations.textures, `${destinations.pieces}/Materials`]) {
      expect(registry.folders).toContain(folder);
    }
  });

  it('adds nothing on a repeat export unless a conflict is resolved', async () => {
    const skipped = await exportRows(rows);
    expect(skipped.skipped).toBe(2);
    const kept = await exportRows(rows, { [rows[0].id]: 'keep' });
    expect(kept.exported.map((e) => e.name)).toEqual(['Box_128x128x128 (2)']);
    const replaced = await exportRows(rows, { [rows[1].id]: 'overwrite' });
    expect(replaced.exported[0].prefabId).toBe(first.exported[1].prefabId);
    expect(filesUnder(destinations.pieces)).toHaveLength(3);
    expect(filesUnder(destinations.textures)).toHaveLength(1);
  });

  it('places, reopens and packages with its material and texture, without engine-to-project links', async () => {
    let registry = await readRegistry();
    const prefab = registry.assets.find((a) => a.id === first.exported[0].prefabId);
    const level = new World({ name: 'modular-level' });
    const definition = JSON.parse(fs.readFileSync(path.join(dir, prefab.path), 'utf8'));
    instantiatePrefab(definition, level, { position: { x: 0, y: 0, z: 0 } });
    const levelDir = path.join(dir, 'Project Content', 'Levels');
    fs.mkdirSync(levelDir, { recursive: true });
    fs.writeFileSync(path.join(levelDir, 'modular-level.json'), JSON.stringify(serializeLevel(level)));

    const reopened = deserializeLevel(JSON.parse(fs.readFileSync(path.join(levelDir, 'modular-level.json'), 'utf8')));
    const piece = reopened.actors.map((a) => a.getComponent('ModularPiece')).find(Boolean);
    expect(piece.dimensionsEu).toEqual({ x: 128, y: 128, z: 128 });

    registry = await readRegistry();
    const index = createDependencyIndex(await scanAssetReferences({ registry, assetsDir: dir }));
    const levelNode = index.nodes().find((n) => n.kind === 'level');
    const { ids } = index.closure([levelNode.id]);
    expect([...ids]).toEqual(expect.arrayContaining([piece.materialId, piece.textureAssetId]));
    expect(index.referencersOf(piece.textureAssetId).map((r) => r.id)).toContain(piece.materialId);
    expect(index.scopeViolations()).toEqual([]);

    const packaged = planGamePackage({
      index,
      registry,
      entryLevels: ['modular-level'],
      fileInfo: (rel) => {
        const full = path.join(dir, rel.replace(/^assets\//, ''));
        return fs.existsSync(full) ? { size: fs.statSync(full).size } : null;
      },
    });
    expect(packaged.registryIds).toEqual(expect.arrayContaining([piece.materialId, piece.textureAssetId]));
    expect(packaged.errors || []).toEqual([]);
  });
});

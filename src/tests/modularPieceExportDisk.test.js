import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  __testInternals,
  __testResetAssetRoots,
  __testSetAssetRoots,
} from '../../vite-plugins/assetFileApi.js';
import { writeRegistry } from '../../vite-plugins/assetRegistryCore.js';
import {
  createPrefabAsset,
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
  createPrefab: createPrefabAsset,
  updatePrefab: updatePrefabAsset,
  bakeThumbnail: async () => null,
};

async function seedMeasureTextures(dir, readRegistry) {
  const registry = await readRegistry();
  for (const size of ['128', '256', '512', '1024', '2048', '4096', '1m']) {
    const textureId = `tex_measure_${size}`;
    const materialId = `mat_measure_${size}`;
    const texturePath = `Engine Content/Modular Pieces/Textures/${textureId}.png`;
    const materialPath = `Engine Content/Modular Pieces/Materials/${materialId}.json`;
    const label = size === '1m' ? 'Measure 1M' : `Measure ${size}`;
    fs.mkdirSync(path.join(dir, 'Engine Content', 'Modular Pieces', 'Textures'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Engine Content', 'Modular Pieces', 'Materials'), { recursive: true });
    fs.writeFileSync(path.join(dir, texturePath), PNG);
    fs.writeFileSync(path.join(dir, materialPath), JSON.stringify({
      schemaVersion: 1,
      id: materialId,
      name: label,
      type: 'material',
      baseColor: '#ffffff',
      baseColorMapId: textureId,
      uvScale: { x: size === '1m' ? 1 / 16 : 1, y: size === '1m' ? 1 / 16 : 1 },
    }));
    registry.assets.push(
      { id: textureId, kind: 'texture', name: label, folder: 'Engine Content/Modular Pieces/Textures', path: texturePath, tags: ['measure'], meta: { width: size === '1m' ? 1024 : Number(size), height: size === '1m' ? 1024 : Number(size) } },
      { id: materialId, kind: 'material', name: label, folder: 'Engine Content/Modular Pieces/Materials', path: materialPath, tags: [], meta: { hasBaseMap: true } },
    );
  }
  for (const folder of ['Engine Content/Modular Pieces/Textures', 'Engine Content/Modular Pieces/Materials']) {
    if (!registry.folders.includes(folder)) registry.folders.push(folder);
  }
  await writeRegistry(registry);
}

describe('modular piece export on disk', () => {
  let dir;
  const destinations = defaultDestinations('engine');
  const readRegistry = () => __testInternals.readRegistry({ syncDisk: true });
  const filesUnder = (folder) => fs.readdirSync(path.join(dir, folder), { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);

  async function readPrefab(id) {
    const registry = await readRegistry();
    const asset = registry.assets.find((entry) => entry.id === id);
    return JSON.parse(fs.readFileSync(path.join(dir, asset.path), 'utf8'));
  }

  async function exportRows(rows, actions = {}) {
    const registry = await readRegistry();
    return runExport({
      plan: buildExportPlan({ rows, registry, destinations }),
      actions,
      destinations,
      registry,
      api: { ...api, fetchPrefab: readPrefab },
    });
  }

  const rows = [createPieceRow({}), createPieceRow({ shape: 'arch' })];
  let first;

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-modpiece-'));
    __testSetAssetRoots(dir);
    await readRegistry();
    await seedMeasureTextures(dir, readRegistry);
    first = await exportRows(rows);
  });

  afterAll(() => {
    __testResetAssetRoots();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('writes a prefab per piece and reuses the saved measuring maps', async () => {
    expect(first.failed).toEqual([]);
    expect(filesUnder(destinations.pieces)).toHaveLength(2);
    expect(filesUnder('Engine Content/Modular Pieces/Textures').filter((name) => name.startsWith('tex_measure_'))).toHaveLength(7);
    const registry = await readRegistry();
    const prefab = registry.assets.find((asset) => asset.id === first.exported[0].prefabId);
    const definition = JSON.parse(fs.readFileSync(path.join(dir, prefab.path), 'utf8'));
    expect(definition.actors[0].components[0]).toMatchObject({
      materialId: 'mat_measure_2048',
      textureAssetId: 'tex_measure_2048',
    });
  });

  it('adds nothing on a repeat export unless a conflict is resolved', async () => {
    const skipped = await exportRows(rows);
    expect(skipped.skipped).toBe(2);
    const kept = await exportRows(rows, { [rows[0].id]: 'keep' });
    expect(kept.exported.map((e) => e.name)).toEqual(['Box_128x128x128 (2)']);
    const before = await readPrefab(first.exported[1].prefabId);
    const replaced = await exportRows(rows, { [rows[1].id]: 'overwrite' });
    expect(replaced.exported[0].prefabId).toBe(first.exported[1].prefabId);
    // Placed copies are matched by template id, so it has to survive on disk.
    const after = await readPrefab(first.exported[1].prefabId);
    expect(after.actors[0].templateId || after.actors[0].id)
      .toBe(before.actors[0].templateId || before.actors[0].id);
    expect(filesUnder(destinations.pieces)).toHaveLength(3);
    expect(filesUnder('Engine Content/Modular Pieces/Textures').filter((name) => name.startsWith('tex_measure_'))).toHaveLength(7);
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

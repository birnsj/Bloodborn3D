/**
 * Writes the Engine Content modular-piece starter kit.
 *
 *   node scripts/gen-modular-piece-starters.mjs
 *
 * Idempotent: stable prefab ids. Every starter uses Measure 2048.
 * Pieces tile that 1 m map; a 3 m wall is three tiles, not one stretched map.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { getActiveAssetsDir, readRegistry } from '../vite-plugins/assetRegistryCore.js';
import { applyFolderOpWithDisk } from '../vite-plugins/assetRegistryCore.js';
import { createPrefabAsset, updatePrefabAsset } from '../vite-plugins/assetResourceOps.js';
import { DEFAULT_MODULAR_PIECE_COLOR } from '../src/components/ModularPieceComponent.js';
import { STARTER_GRID, STARTER_PIECE_FOLDER, STARTER_PIECES, starterPieceErrors } from '../src/geometry/modularPiece/starterPieces.js';
import { measureAssets } from '../src/materials/modularGridSpec.js';
import { buildPiecePrefab } from '../src/editor/modularPieces/exportWriter.js';
import { installMeasureTextures } from './gen-measure-textures.mjs';

async function ensureFolder(folder, known) {
  const segments = folder.split('/');
  for (let depth = 1; depth < segments.length; depth += 1) {
    const next = segments.slice(0, depth + 1).join('/');
    if (known.has(next)) continue;
    await applyFolderOpWithDisk({
      type: 'create',
      parent: segments.slice(0, depth).join('/'),
      name: segments[depth],
    });
    known.add(next);
  }
}

async function writePiece(entry, assets, registry) {
  const errors = starterPieceErrors(entry);
  if (errors.length) throw new Error(`${entry.name}: ${errors[0].message}`);
  const row = {
    shape: entry.shape,
    params: entry.params,
    color: DEFAULT_MODULAR_PIECE_COLOR,
    grid: STARTER_GRID,
    autoName: false,
  };
  const definition = buildPiecePrefab({
    row,
    name: entry.name,
    materialId: assets.materialId,
    textureAssetId: assets.textureId,
    prefabId: entry.id,
  });
  const existing = (registry.assets || []).find((asset) => asset.id === entry.id);
  if (existing) {
    const current = JSON.parse(await fs.readFile(path.join(getActiveAssetsDir(), existing.path), 'utf8'));
    const actor = current.actors?.[0];
    if (actor?.id) {
      definition.actors[0].id = actor.id;
      definition.rootTemplateIds = [actor.id];
      if (actor.components?.[0]?.id) definition.actors[0].components[0].id = actor.components[0].id;
    }
    definition.createdAt = current.createdAt;
    return updatePrefabAsset(entry.id, definition);
  }
  return createPrefabAsset({ ...definition, folder: STARTER_PIECE_FOLDER, tags: ['starter', 'modular-piece'] });
}

const invalid = STARTER_PIECES.flatMap((entry) => starterPieceErrors(entry).map((error) => `${entry.name}: ${error.message}`));
if (invalid.length) {
  throw new Error(invalid.join('\n'));
}

let registry = await installMeasureTextures();
const known = new Set(registry.folders || []);
await ensureFolder(STARTER_PIECE_FOLDER, known);
registry = await readRegistry();
const assets = measureAssets(STARTER_GRID);

for (const entry of STARTER_PIECES) {
  const saved = await writePiece(entry, assets, registry);
  registry = saved.registry || registry;
  console.log('starter', entry.id, entry.name);
}

console.log(`measure ${assets.materialId} ${assets.textureId} ${STARTER_GRID.measure}`);

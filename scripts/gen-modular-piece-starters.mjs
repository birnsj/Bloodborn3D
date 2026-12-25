/**
 * Writes the Engine Content modular-piece starter kit.
 *
 *   node scripts/gen-modular-piece-starters.mjs
 *
 * Idempotent: stable prefab ids, and the shared 2048 px/m grid texture is reused
 * by signature. Pieces tile that meter grid; a 3 m wall is three tiles, not one
 * stretched map.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  importTextureBuffer,
  patchTextureAssetMeta,
} from '../vite-plugins/assetFileApi.js';
import { applyFolderOpWithDisk, getActiveAssetsDir, readRegistry } from '../vite-plugins/assetRegistryCore.js';
import {
  createMaterialAsset,
  createPrefabAsset,
  updateMaterialAsset,
  updatePrefabAsset,
} from '../vite-plugins/assetResourceOps.js';
import { DEFAULT_MODULAR_PIECE_COLOR } from '../src/components/ModularPieceComponent.js';
import { STARTER_GRID, STARTER_PIECE_FOLDER, STARTER_PIECES, starterPieceErrors } from '../src/geometry/modularPiece/starterPieces.js';
import {
  MODULAR_GRID_SIGNATURE_KEY,
  gridAssetName,
  gridMaterialDefinition,
  gridSignature,
  gridTextureLayout,
} from '../src/materials/modularGridSpec.js';
import { buildPiecePrefab } from '../src/editor/modularPieces/exportWriter.js';
import { CONTENT_SCOPE_ENGINE } from '../src/assets/projectEngineContent.js';
import { planGridAssets } from '../src/editor/modularPieces/gridAssets.js';
import { renderModularGridPng } from './modularGridPng.mjs';

const TEXTURE_FOLDER = `${STARTER_PIECE_FOLDER}/Textures`;
const MATERIAL_FOLDER = `${STARTER_PIECE_FOLDER}/Materials`;

async function ensureFolder(folder, known) {
  const segments = folder.split('/');
  for (let depth = 1; depth < segments.length; depth += 1) {
    const path = segments.slice(0, depth + 1).join('/');
    if (known.has(path)) continue;
    await applyFolderOpWithDisk({
      type: 'create',
      parent: segments.slice(0, depth).join('/'),
      name: segments[depth],
    });
    known.add(path);
  }
}

async function ensureGrid(registry) {
  const plan = planGridAssets({
    settings: STARTER_GRID,
    registry,
    scope: CONTENT_SCOPE_ENGINE,
  });
  const layout = gridTextureLayout(STARTER_GRID);
  let textureId = plan.texture?.id || null;
  let latest = registry;
  if (!textureId) {
    const png = renderModularGridPng(STARTER_GRID);
    const imported = await importTextureBuffer(png, `${gridAssetName(STARTER_GRID)}.png`, {
      name: gridAssetName(STARTER_GRID),
      tags: ['modular-grid', 'starter'],
      folder: TEXTURE_FOLDER,
    });
    textureId = imported.asset.id;
    const patched = await patchTextureAssetMeta(textureId, {
      [MODULAR_GRID_SIGNATURE_KEY]: plan.signature,
      width: layout.sizePx,
      height: layout.sizePx,
    });
    latest = patched.registry || imported.registry;
  }
  const definition = gridMaterialDefinition(STARTER_GRID, { id: plan.materialId, textureId });
  if (plan.material) {
    const updated = await updateMaterialAsset(plan.materialId, { ...definition, folder: MATERIAL_FOLDER });
    latest = updated.registry || latest;
  } else {
    const created = await createMaterialAsset({ ...definition, folder: MATERIAL_FOLDER });
    latest = created.registry || latest;
  }
  return { registry: latest, materialId: plan.materialId, textureId };
}

async function writePiece(entry, grid, registry) {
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
    materialId: grid.materialId,
    textureAssetId: grid.textureId,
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

let registry = await readRegistry({ syncDisk: true });
const known = new Set(registry.folders || []);
await ensureFolder(STARTER_PIECE_FOLDER, known);
await ensureFolder(TEXTURE_FOLDER, known);
await ensureFolder(MATERIAL_FOLDER, known);
registry = await readRegistry();
const grid = await ensureGrid(registry);
registry = grid.registry || await readRegistry();

for (const entry of STARTER_PIECES) {
  const saved = await writePiece(entry, grid, registry);
  registry = saved.registry || registry;
  console.log('starter', entry.id, entry.name);
}

console.log(`grid ${grid.materialId} ${grid.textureId} ${gridSignature(STARTER_GRID)} ${gridTextureLayout(STARTER_GRID).sizePx}px`);

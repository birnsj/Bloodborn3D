/**
 * Writes the saved Engine Content measuring textures and materials.
 *
 *   node scripts/gen-measure-textures.mjs
 *
 * Mixed maps are labeled 1 m tiles. Nested 50 / 25 / 5 eu boxes are shades of each map's color.
 * Measure 1M is the hand-made 16 × 16 checkerboard map: the shipped tex_measure_1m.png is its
 * only copy, so it is registered as it is and never redrawn. Ids stay stable.
 * Textures live in Engine Content/Modular Pieces/Textures.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { getActiveAssetsDir, mutateRegistry, readRegistry } from '../vite-plugins/assetRegistryCore.js';
import { createMaterialAsset, updateMaterialAsset } from '../vite-plugins/assetResourceOps.js';
import {
  MEASURE_MATERIAL_FOLDER,
  MEASURE_TEXTURE_FOLDER,
  MEASURE_TEXTURES,
  measureMaterialDefinition,
} from '../src/materials/modularGridSpec.js';
import { renderMeasureTexturePng } from './measureTexturePng.mjs';

async function ensureDir(rel) {
  await fs.mkdir(path.join(getActiveAssetsDir(), rel), { recursive: true });
}

async function writeTexture(entry) {
  const relPath = `${MEASURE_TEXTURE_FOLDER}/${entry.textureId}.png`;
  const file = path.join(getActiveAssetsDir(), relPath);
  const handMade = entry.style === 'meter';
  const png = handMade ? await fs.readFile(file) : renderMeasureTexturePng(entry);
  await ensureDir(MEASURE_TEXTURE_FOLDER);
  const registry = await readRegistry();
  const existing = (registry.assets || []).find((asset) => asset.id === entry.textureId);
  if (existing?.path && existing.path !== relPath) {
    await fs.unlink(path.join(getActiveAssetsDir(), existing.path)).catch(() => {});
  }
  if (!handMade) await fs.writeFile(file, png);
  const now = Date.now();
  await mutateRegistry(async (next) => {
    const asset = {
      id: entry.textureId,
      kind: 'texture',
      name: entry.textureName,
      folder: MEASURE_TEXTURE_FOLDER,
      path: relPath,
      originalName: `${entry.textureId}.png`,
      tags: ['measure'],
      meta: {
        format: 'png',
        bytes: png.length,
        magic: 'png',
        environmentMap: false,
        width: entry.sizePx,
        height: entry.sizePx,
      },
      createdAt: now,
      updatedAt: now,
    };
    const index = next.assets.findIndex((item) => item.id === entry.textureId);
    if (index >= 0) {
      asset.createdAt = next.assets[index].createdAt || now;
      next.assets[index] = asset;
    } else {
      next.assets.push(asset);
    }
    if (!next.folders.includes(MEASURE_TEXTURE_FOLDER)) {
      next.folders = [...next.folders, MEASURE_TEXTURE_FOLDER];
    }
    return { ok: true, registry: next };
  });
}

async function writeMaterial(entry, registry) {
  const definition = measureMaterialDefinition(entry);
  const existing = (registry.assets || []).find((asset) => asset.id === entry.materialId);
  if (existing && existing.folder !== MEASURE_MATERIAL_FOLDER) {
    await removeAsset(entry.materialId);
  } else if (existing) {
    return updateMaterialAsset(entry.materialId, { ...definition, folder: MEASURE_MATERIAL_FOLDER });
  }
  return createMaterialAsset({ ...definition, folder: MEASURE_MATERIAL_FOLDER });
}

async function removeAsset(id) {
  let removed = null;
  await mutateRegistry(async (registry) => {
    const index = registry.assets.findIndex((asset) => asset.id === id);
    if (index < 0) return { ok: true, registry };
    removed = registry.assets[index];
    registry.assets.splice(index, 1);
    return { ok: true, registry };
  });
  if (!removed?.path) return;
  const assetsDir = getActiveAssetsDir();
  await fs.unlink(path.join(assetsDir, removed.path)).catch(() => {});
  const preview = removed.meta?.previewPath;
  if (preview) await fs.unlink(path.join(assetsDir, preview)).catch(() => {});
}

export async function installMeasureTextures() {
  await readRegistry();
  for (const entry of MEASURE_TEXTURES) {
    await writeTexture(entry);
    await writeMaterial(entry, await readRegistry());
    console.log('measure', entry.textureId, entry.materialId, `${entry.sizePx}px`);
  }
  return readRegistry();
}

const isDirect = process.argv[1] && path.basename(process.argv[1]) === 'gen-measure-textures.mjs';
if (isDirect) {
  await installMeasureTextures();
}

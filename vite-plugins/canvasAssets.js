/**
 * Saved Canvas workspace boards, stored as `canvas` assets (Project Content/Canvases/<id>.json).
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { assetPathInFolder } from '../src/assets/assetDiskLayout.js';
import { CanvasError, canvasItemCount, normalizeCanvas } from '../src/core/canvasDoc.js';
import {
  alignKindRootCase,
  mutateRegistry,
  readRegistry,
  resolveSafeAssetPath,
} from './assetFileApi.js';
import { atomicWriteJson } from './fsSafety.js';

export const CANVAS_FOLDER = 'Canvases';

export function canvasRegistryMeta(doc) {
  const counts = canvasItemCount(doc);
  return {
    format: 'json',
    itemCount: counts.items,
    connectorCount: counts.connectors,
  };
}

function invalid(err) {
  if (err instanceof CanvasError) {
    return Object.assign(new Error(err.message), { code: 'INVALID_CANVAS' });
  }
  return err;
}

/** Create (no id) or overwrite (id of an existing canvas) a saved board. */
export async function saveCanvasAsset({ id = null, canvas }) {
  let doc;
  try {
    doc = normalizeCanvas(canvas);
  } catch (err) {
    throw invalid(err);
  }
  const now = Date.now();
  if (id) {
    return mutateRegistry(async (registry) => {
      const entry = registry.assets.find((a) => a.id === id && a.kind === 'canvas');
      if (!entry) throw Object.assign(new Error('Canvas not found'), { code: 'NOT_FOUND' });
      await atomicWriteJson(resolveSafeAssetPath(entry.path), doc);
      entry.name = doc.name || entry.name;
      entry.updatedAt = now;
      entry.meta = { ...entry.meta, ...canvasRegistryMeta(doc) };
      return { ok: true, asset: entry, registry };
    });
  }
  const newId = `cv_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const relPath = alignKindRootCase(assetPathInFolder(CANVAS_FOLDER, `${newId}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(resolveSafeAssetPath(alignKindRootCase(CANVAS_FOLDER)), { recursive: true });
  await atomicWriteJson(full, doc);
  const entry = {
    id: newId,
    kind: 'canvas',
    name: doc.name,
    folder: CANVAS_FOLDER,
    path: relPath,
    originalName: `${newId}.json`,
    tags: ['canvas'],
    meta: canvasRegistryMeta(doc),
    createdAt: now,
    updatedAt: now,
  };
  try {
    return await mutateRegistry(async (registry) => {
      registry.assets.push(entry);
      if (Array.isArray(registry.folders) && !registry.folders.includes(CANVAS_FOLDER)) {
        registry.folders = [...registry.folders, CANVAS_FOLDER];
      }
      return { ok: true, asset: entry, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/** Read a saved canvas back, validated. */
export async function readCanvasAsset(id) {
  const registry = await readRegistry();
  const asset = registry.assets.find((a) => a.id === id && a.kind === 'canvas');
  if (!asset) throw Object.assign(new Error('Canvas not found'), { code: 'NOT_FOUND' });
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(resolveSafeAssetPath(asset.path), 'utf8'));
  } catch {
    const legacyPath = String(asset.path || '').replace(/^Project Content\//, '');
    if (legacyPath === asset.path || !legacyPath.startsWith('Canvases/')) {
      throw Object.assign(new Error('The canvas file is missing or unreadable'), { code: 'NOT_FOUND' });
    }
    try {
      raw = JSON.parse(await fs.readFile(resolveSafeAssetPath(legacyPath), 'utf8'));
    } catch {
      throw Object.assign(new Error('The canvas file is missing or unreadable'), { code: 'NOT_FOUND' });
    }
  }
  try {
    return { ok: true, asset, canvas: normalizeCanvas(raw) };
  } catch (err) {
    throw invalid(err);
  }
}

/** Delete a canvas asset and its file. */
export async function deleteCanvasAsset(id) {
  return mutateRegistry(async (registry) => {
    const idx = registry.assets.findIndex((a) => a.id === id && a.kind === 'canvas');
    if (idx < 0) throw Object.assign(new Error('Canvas not found'), { code: 'NOT_FOUND' });
    const entry = registry.assets[idx];
    registry.assets.splice(idx, 1);
    try {
      await fs.unlink(resolveSafeAssetPath(entry.path));
    } catch {
      /* missing file is fine */
    }
    return { ok: true, asset: entry, registry };
  });
}

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_MESH_UPLOAD_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  atomicWriteJson,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  atomicWriteFile,
} from './fsSafety.js';
import { revealInFileManager } from './revealInExplorer.js';
import { normalizeMaterialDefinition } from '../src/materials/MaterialDefinition.js';
import {
  KIND_DIRS,
  AUDIO_EXTS,
  VIDEO_EXTS,
  TEXTURE_EXTS,
  ENV_MAP_EXTS,
  MESH_EXTS,
  getActiveAssetsDir,
  ensureAssetDirs,
  readRegistry,
  applyFolderOpWithDisk,
  writeRegistry,
  alignKindRootCase,
  resolveSafeAssetPath,
  mutateRegistry,
  recoverPendingFolderOps,
  withRegistryLock,
  __testFailNextWriteRegistry,
} from './assetRegistryCore.js';
import {
  effectiveMaterialDefinition,
  materialDefinitionForDisk,
  materialRegistryMeta,
  bakeMissingMaterialPreviews,
  createMaterialAsset,
  updateMaterialAsset,
  createPrefabAsset,
  updatePrefabAsset,
  createLensflareAsset,
  updateLensflareAsset,
  createParticleAsset,
  updateParticleAsset,
  createSkyboxAsset,
  updateSkyboxAsset,
  deleteSkyboxAsset,
  createControllerAsset,
  updateControllerAsset,
} from './assetResourceOps.js';

// Public surface kept stable for importers of this module.
export {
  setActiveAssetsDir,
  __testSetAssetRoots,
  __testResetAssetRoots,
  getActiveAssetsDir,
  scanAssetDiskTree,
  readRegistry,
  alignKindRootCase,
  resolveSafeAssetPath,
  mutateRegistry,
  __testFailNextWriteRegistry,
} from './assetRegistryCore.js';
export {
  createMaterialAssetFromDefinition,
  bakeMissingMaterialPreviews,
} from './assetResourceOps.js';

/**
 * Development-only Vite middleware for project assets under public/assets.
 */
export function assetFileApiPlugin() {
  return {
    name: 'bloodbound-asset-file-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/assets', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Asset API is restricted to localhost during development',
            });
            return;
          }
          await ensureAssetDirs();
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || 'registry';

          if (req.method === 'GET' && action === 'registry') {
            const { migrateOwnedSkyScenes } = await import('./ownedSkyScenes.js');
            await withRegistryLock(() => migrateOwnedSkyScenes());
            const { recoverPendingLineProducerOps } = await import('./lineProducerApplyApi.js');
            // A recovery that cannot finish keeps its journal; the registry must still load,
            // but without a disk sync that could prune what is still waiting to be restored.
            let settled = true;
            const unfinished = (err) => {
              settled = false;
              console.warn('[asset-recovery]', err?.message || err);
            };
            await recoverPendingFolderOps().catch(unfinished);
            await recoverPendingLineProducerOps().catch(unfinished);
            // Disk sync can write the registry, so it takes the same lock as every other writer.
            const registry = await withRegistryLock(() => readRegistry({ syncDisk: settled }));
            sendJson(res, 200, registry);
            return;
          }

          if (req.method === 'GET' && action === 'material') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
            if (!entry) {
              sendJson(res, 404, { error: 'Material not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            sendJson(res, 200, JSON.parse(raw));
            return;
          }

          if (req.method === 'GET' && action === 'prefab') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'prefab');
            if (!entry) {
              sendJson(res, 404, { error: 'Prefab not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            sendJson(res, 200, JSON.parse(raw));
            return;
          }

          if (req.method === 'GET' && action === 'lensflare') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'lensflare');
            if (!entry) {
              sendJson(res, 404, { error: 'Lensflare not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            sendJson(res, 200, JSON.parse(raw));
            return;
          }

          if (req.method === 'GET' && action === 'skybox') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'skybox');
            if (!entry) {
              sendJson(res, 404, { error: 'Skybox not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            sendJson(res, 200, JSON.parse(raw));
            return;
          }

          if (req.method === 'GET' && action === 'controller') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'controller');
            if (!entry) {
              sendJson(res, 404, { error: 'Controller not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            const {
              normalizePlayControllerDefinition,
            } = await import('../src/assets/playControllerAssets.js');
            sendJson(res, 200, normalizePlayControllerDefinition(JSON.parse(raw)));
            return;
          }

          if (req.method === 'PUT' && action === 'registry') {
            const body = JSON.parse(await readBody(req));
            await withRegistryLock(() => writeRegistry(body));
            sendJson(res, 200, { ok: true });
            return;
          }

          if (req.method === 'POST' && action === 'folder-op') {
            const body = JSON.parse(await readBody(req));
            const result = await applyFolderOpWithDisk(body);
            sendJson(res, 200, result);
            return;
          }

          // Show an asset's file in Windows Explorer (or the OS file manager). The path comes from
          // the registry entry and is contained under public/assets; the caller sends only an id.
          if (req.method === 'POST' && action === 'reveal-in-explorer') {
            const body = JSON.parse(await readBody(req));
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === body?.id);
            if (!entry) {
              sendJson(res, 404, { error: 'Asset not found', code: 'NOT_FOUND' });
              return;
            }
            const shown = await revealInFileManager(resolveSafeAssetPath(entry.path));
            sendJson(res, 200, { ok: true, path: entry.path, selected: shown.selected });
            return;
          }

          if (req.method === 'POST' && action === 'material-library') {
            const body = JSON.parse(await readBody(req));
            const {
              normalizeMaterialLibrary,
            } = await import('../src/assets/materialLibraryLayout.js');
            const result = await mutateRegistry(async (registry) => {
              const materialIds = (registry.assets || [])
                .filter((a) => a?.kind === 'material')
                .map((a) => a.id);
              const next = normalizeMaterialLibrary(body?.materialLibrary || body, materialIds);
              registry.materialLibrary = next;
              return {
                ok: true,
                materialLibrary: next,
              };
            });
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'texture-library') {
            const body = JSON.parse(await readBody(req));
            const {
              normalizeTextureLibrary,
            } = await import('../src/assets/textureLibraryLayout.js');
            const result = await mutateRegistry(async (registry) => {
              const textureIds = (registry.assets || [])
                .filter((a) => a?.kind === 'texture')
                .map((a) => a.id);
              const next = normalizeTextureLibrary(body?.textureLibrary || body, textureIds);
              registry.textureLibrary = next;
              return {
                ok: true,
                textureLibrary: next,
              };
            });
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'import-texture') {
            const url = new URL(req.url || '/', 'http://localhost');
            const originalName = url.searchParams.get('name') || 'import.png';
            const name = url.searchParams.get('assetName') || null;
            const tagsRaw = url.searchParams.get('tags') || '';
            const tags = tagsRaw
              ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean)
              : [];
            const folder = await sanitizeImportFolder(url.searchParams.get('folder'));
            const buffer = await readBodyBuffer(req, DEFAULT_UPLOAD_LIMIT);
            const result = await importTextureBuffer(buffer, originalName, {
              name: name || undefined,
              tags,
              folder: folder || undefined,
            });
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'replace-texture') {
            const id = url.searchParams.get('id');
            const buffer = await readBodyBuffer(req, DEFAULT_UPLOAD_LIMIT);
            const result = await replaceTextureBuffer(id, buffer);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'import-mesh') {
            const result = await importBinaryAsset(req, 'mesh', MESH_EXTS);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'mesh-source') {
            const id = url.searchParams.get('id');
            const ext = url.searchParams.get('ext') || '.bin';
            const buffer = await readBodyBuffer(req, DEFAULT_MESH_UPLOAD_LIMIT);
            const result = await storeMeshSourceOriginal(id, buffer, ext);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'patch-mesh-meta') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await patchMeshAssetMeta(id, body?.meta || {});
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'patch-texture-meta') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await patchTextureAssetMeta(id, body?.meta || {});
            sendJson(res, 200, result);
            return;
          }

          // Display-name rename only (id and disk path stay put). Levels use /api/levels.
          if (req.method === 'POST' && action === 'rename-asset') {
            const body = JSON.parse(await readBody(req));
            const result = await renameAssetDisplayName(body?.id, body?.name);
            sendJson(res, 200, result);
            return;
          }

          // Copy a texture or mesh (new id + file). Definition kinds duplicate on the client.
          if (req.method === 'POST' && action === 'duplicate-asset') {
            const body = JSON.parse(await readBody(req));
            const result = await duplicateBinaryAsset(body?.id);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'mesh-preview') {
            const id = url.searchParams.get('id');
            const buffer = await readBodyBuffer(req, DEFAULT_UPLOAD_LIMIT);
            const result = await saveMeshPreviewPng(id, buffer);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'material-preview') {
            const id = url.searchParams.get('id');
            const buffer = await readBodyBuffer(req, DEFAULT_UPLOAD_LIMIT);
            const result = await saveMaterialPreviewPng(id, buffer);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'prefab-preview') {
            const id = url.searchParams.get('id');
            const buffer = await readBodyBuffer(req, DEFAULT_UPLOAD_LIMIT);
            const result = await savePrefabPreviewPng(id, buffer);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'create-material') {
            const body = JSON.parse(await readBody(req));
            const result = await createMaterialAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'bake-missing-material-previews') {
            const result = await bakeMissingMaterialPreviews();
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'material') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updateMaterialAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'create-prefab') {
            const body = JSON.parse(await readBody(req));
            const result = await createPrefabAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'prefab') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updatePrefabAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'create-lensflare') {
            const body = JSON.parse(await readBody(req));
            const result = await createLensflareAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'lensflare') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updateLensflareAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'GET' && action === 'particle') {
            const id = url.searchParams.get('id');
            const registry = await readRegistry();
            const entry = registry.assets.find((a) => a.id === id && a.kind === 'particle');
            if (!entry) {
              sendJson(res, 404, { error: 'Particle system not found' });
              return;
            }
            const full = resolveSafeAssetPath(entry.path);
            const raw = await fs.readFile(full, 'utf8');
            sendJson(res, 200, JSON.parse(raw));
            return;
          }

          if (req.method === 'POST' && action === 'create-particle') {
            const body = JSON.parse(await readBody(req));
            const result = await createParticleAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'particle') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updateParticleAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'create-skybox') {
            const body = JSON.parse(await readBody(req));
            const result = await createSkyboxAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'skybox') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updateSkyboxAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'delete-skybox') {
            const body = JSON.parse(await readBody(req));
            const result = await deleteSkyboxAsset(body.id);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'POST' && action === 'create-controller') {
            const body = JSON.parse(await readBody(req));
            const result = await createControllerAsset(body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'PUT' && action === 'controller') {
            const id = url.searchParams.get('id');
            const body = JSON.parse(await readBody(req));
            const result = await updateControllerAsset(id, body);
            sendJson(res, 200, result);
            return;
          }

          if (req.method === 'GET' && action === 'postprocessing-presets') {
            sendJson(res, 200, await readPostProcessingPresets());
            return;
          }

          if (req.method === 'PUT' && action === 'postprocessing-presets') {
            const body = JSON.parse(await readBody(req));
            const saved = await writePostProcessingPresets(body);
            sendJson(res, 200, saved);
            return;
          }

          sendJson(res, 405, { error: 'Method or action not allowed' });
        } catch (err) {
          const status = err?.code === 'BODY_TOO_LARGE' ? 413
            : err?.code === 'NOT_FOUND' ? 404
              : err?.code === 'INVALID_IMAGE' || err?.code === 'PATH_TRAVERSAL'
                || err?.code === 'FOLDER_OP' || err?.code === 'INVALID_NAME'
                || err?.code === 'INVALID_ID' || err?.code === 'INVALID_MATERIAL_PARENT' ? 400
                : 500;
          sendJson(res, status, { error: String(err.message || err), code: err.code || null });
        }
      });
    },
  };
}

/**
 * Import a texture from an in-memory buffer through the normal registry path.
 * Used by the HTTP upload handler and by the OpenArt staging import (Phase 2H.1A).
 */
export async function importTextureBuffer(buffer, originalName = 'import.png', {
  tags = [],
  name = null,
  folder = null,
  maxBytes = DEFAULT_UPLOAD_LIMIT,
  extraMeta = null,
} = {}) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new Error('Texture import requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) throw new Error('Empty upload');
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : DEFAULT_UPLOAD_LIMIT;
  if (bytes.length > limit) {
    const err = new Error(`Texture exceeds ${limit} bytes`);
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }

  const magic = detectImageMagic(bytes);
  // ktx2 is extension-only (no simple magic here); HDR/EXR prefer magic or extension.
  const base = path.basename(originalName || 'import.png');
  let ext = path.extname(base).toLowerCase() || '.png';
  if (ext === '.ktx2') {
    if (!TEXTURE_EXTS.has(ext)) throw Object.assign(new Error('Unsupported texture extension: .ktx2'), { code: 'INVALID_IMAGE' });
  } else if (ENV_MAP_EXTS.has(ext) || magic === 'hdr' || magic === 'exr') {
    if (magic === 'hdr' || magic === 'exr') {
      ext = extensionForImageMagic(magic) || ext;
    }
    if (!ENV_MAP_EXTS.has(ext)) {
      throw Object.assign(new Error(`Unsupported environment map extension: ${ext}`), { code: 'INVALID_IMAGE' });
    }
    if (!magic && !ENV_MAP_EXTS.has(ext)) {
      throw Object.assign(new Error('Environment map rejected: unrecognized HDR/EXR signature'), { code: 'INVALID_IMAGE' });
    }
  } else {
    if (!magic) {
      throw Object.assign(new Error('Texture rejected: unrecognized image signature'), { code: 'INVALID_IMAGE' });
    }
    const magicExt = extensionForImageMagic(magic);
    if (!TEXTURE_EXTS.has(ext) && magicExt) ext = magicExt;
    if (!TEXTURE_EXTS.has(ext)) {
      throw Object.assign(new Error(`Unsupported texture extension: ${ext}`), { code: 'INVALID_IMAGE' });
    }
    // Prefer container implied by magic when extension disagrees (e.g. .png that is jpeg).
    if (magicExt && ext !== magicExt && !(ext === '.jpeg' && magicExt === '.jpg') && !(ext === '.jpg' && magic === 'jpeg')) {
      ext = magicExt;
    }
  }

  const id = `tex_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const storedName = `${id}${ext}`;
  const isEnvMap = ENV_MAP_EXTS.has(ext);

  const entryTags = Array.isArray(tags) ? [...tags] : [];
  if (isEnvMap && !entryTags.includes('environment')) entryTags.push('environment');
  if (isEnvMap && !entryTags.includes('hdri')) entryTags.push('hdri');

  const requestedFolder = typeof folder === 'string' && folder.trim()
    ? folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : '';
  const entryFolder = isEnvMap
    ? 'Project Content/Environments'
    : (requestedFolder || KIND_DIRS.texture);

  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, storedName));
  const full = resolveSafeAssetPath(relPath);

  // No originals/ copy: it would be byte-identical to this file and doubled repo size.
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteFile(full, bytes);
  try {
    const entry = {
      id,
      kind: 'texture',
      name: name || stripExt(base),
      folder: entryFolder,
      path: relPath,
      originalName: base,
      tags: entryTags,
      meta: {
        format: ext.replace('.', ''),
        bytes: bytes.length,
        magic: magic || null,
        environmentMap: isEnvMap,
        ...(extraMeta && typeof extraMeta === 'object' ? extraMeta : {}),
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const registry = await mutateRegistry(async (reg) => {
      reg.assets.push(entry);
      if (entryFolder && Array.isArray(reg.folders) && !reg.folders.includes(entryFolder)) {
        reg.folders = [...reg.folders, entryFolder];
      }
      return { ok: true, asset: entry, registry: reg };
    });
    return registry;
  } catch (err) {
    // Roll back orphan files so a failed registry write cannot leave broken refs.
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/** Overwrite an existing texture's bytes while preserving id / path / registry entry. */
export async function replaceTextureBuffer(id, buffer) {
  if (!id) throw new Error('Missing texture id');
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new Error('Texture replace requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) throw new Error('Empty upload');
  if (bytes.length > DEFAULT_UPLOAD_LIMIT) {
    const err = new Error(`Texture exceeds ${DEFAULT_UPLOAD_LIMIT} bytes`);
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }
  const magic = detectImageMagic(bytes);
  if (!magic) {
    throw Object.assign(new Error('Texture rejected: unrecognized image signature'), {
      code: 'INVALID_IMAGE',
    });
  }

  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'texture');
    if (!entry) throw new Error('Texture not found');
    const full = resolveSafeAssetPath(entry.path);
    await atomicWriteFile(full, bytes);
    entry.meta = {
      ...(entry.meta || {}),
      format: extensionForImageMagic(magic)?.replace('.', '') || entry.meta?.format,
      bytes: bytes.length,
      magic,
    };
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry };
  });
}

async function importBinaryAsset(req, kind, allowedExts) {
  const url = new URL(req.url || '/', 'http://localhost');
  const originalName = url.searchParams.get('name') || `import${kind === 'mesh' ? '.glb' : '.png'}`;
  const base = path.basename(originalName);
  const ext = path.extname(base).toLowerCase();
  if (!allowedExts.has(ext)) {
    throw new Error(`Unsupported ${kind} extension: ${ext}`);
  }

  const buffer = await readBodyBuffer(req, DEFAULT_MESH_UPLOAD_LIMIT);
  if (!buffer.length) throw new Error('Empty upload');

  if (kind === 'texture') {
    return importTextureBuffer(buffer, base);
  }

  let meta = {};
  const metaRaw = url.searchParams.get('meta');
  if (metaRaw) {
    try { meta = JSON.parse(metaRaw); } catch { meta = {}; }
  }
  const tagsParam = url.searchParams.get('tags');
  const tags = tagsParam ? tagsParam.split(',').map((t) => t.trim()).filter(Boolean) : [];
  const assetName = url.searchParams.get('assetName');
  const folder = await sanitizeImportFolder(url.searchParams.get('folder'));

  return importMeshBuffer(buffer, {
    originalName: base,
    name: assetName || stripExt(base),
    tags,
    meta,
    folder: folder || undefined,
  });
}

/**
 * Import target folder from the client: normalized, never `..`, never a hidden/system dir.
 * Returns '' to fall back to the kind default (Textures / Meshes).
 */
async function sanitizeImportFolder(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const { normalizeFolderPath } = await import('../src/assets/contentFolders.js');
  const { isHiddenAssetRelPath } = await import('../src/assets/assetDiskLayout.js');
  const folder = normalizeFolderPath(raw);
  if (!folder || isHiddenAssetRelPath(folder)) return '';
  return folder;
}

/** Preserve foreign-format source bytes next to a mesh asset (Batch 7). */
export async function storeMeshSourceOriginal(id, buffer, ext = '.bin') {
  if (!id) throw new Error('Missing mesh id');
  if (!buffer?.length) throw new Error('Empty source upload');
  const safeExt = String(ext || '.bin').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
  const rel = `${KIND_DIRS.mesh}/originals/${id}${safeExt.startsWith('.') ? safeExt : `.${safeExt}`}`;
  const full = resolveSafeAssetPath(rel);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteFile(full, buffer);
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'mesh');
    if (!entry) {
      const err = new Error('Mesh not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    entry.meta = {
      ...(entry.meta || {}),
      sourceOriginalPath: rel,
      sourceOriginalBytes: buffer.length,
    };
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry, sourceOriginalPath: rel };
  });
}

export async function patchMeshAssetMeta(id, metaPatch = {}) {
  if (!id) throw new Error('Missing mesh id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'mesh');
    if (!entry) {
      const err = new Error('Mesh not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    entry.meta = { ...(entry.meta || {}), ...metaPatch };
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry };
  });
}

/**
 * Import an audio buffer (MP3/WAV/…) into Sounds/ as kind `audio`.
 */
export async function importAudioBuffer(buffer, {
  originalName = 'sound.mp3',
  name = null,
  tags = [],
  meta = {},
  folder = null,
} = {}) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new Error('Audio import requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) throw new Error('Empty audio upload');
  const base = path.basename(originalName || 'sound.mp3');
  let ext = path.extname(base).toLowerCase() || '.mp3';
  if (!AUDIO_EXTS.has(ext)) {
    throw Object.assign(new Error(`Unsupported audio extension: ${ext}`), { code: 'INVALID_AUDIO' });
  }
  const id = `aud_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const storedName = `${id}${ext}`;
  const entryFolder = (typeof folder === 'string' && folder.trim())
    ? folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Sounds';
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, storedName));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteFile(full, bytes);
  try {
    const now = Date.now();
    const entry = {
      id,
      kind: 'audio',
      name: name || stripExt(base),
      folder: entryFolder,
      path: relPath,
      originalName: base,
      tags: Array.isArray(tags) ? [...tags] : [],
      meta: {
        format: ext.replace('.', ''),
        bytes: bytes.length,
        ...(meta && typeof meta === 'object' ? meta : {}),
      },
      createdAt: now,
      updatedAt: now,
    };
    return await mutateRegistry(async (reg) => {
      reg.assets.push(entry);
      if (entryFolder && Array.isArray(reg.folders) && !reg.folders.includes(entryFolder)) {
        reg.folders = [...reg.folders, entryFolder];
      }
      return { ok: true, asset: entry, registry: reg };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/**
 * Import a video buffer (MP4/WebM/…) into Videos/ as kind `video`.
 */
export async function importVideoBuffer(buffer, {
  originalName = 'clip.mp4',
  name = null,
  tags = [],
  meta = {},
  folder = null,
} = {}) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new Error('Video import requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) throw new Error('Empty video upload');
  const base = path.basename(originalName || 'clip.mp4');
  let ext = path.extname(base).toLowerCase() || '.mp4';
  if (!VIDEO_EXTS.has(ext)) {
    throw Object.assign(new Error(`Unsupported video extension: ${ext}`), { code: 'INVALID_VIDEO' });
  }
  const id = `vid_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const storedName = `${id}${ext}`;
  const entryFolder = (typeof folder === 'string' && folder.trim())
    ? folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Videos';
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, storedName));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteFile(full, bytes);
  try {
    const now = Date.now();
    const entry = {
      id,
      kind: 'video',
      name: name || stripExt(base),
      folder: entryFolder,
      path: relPath,
      originalName: base,
      tags: Array.isArray(tags) ? [...tags] : [],
      meta: {
        format: ext.replace('.', ''),
        bytes: bytes.length,
        ...(meta && typeof meta === 'object' ? meta : {}),
      },
      createdAt: now,
      updatedAt: now,
    };
    return await mutateRegistry(async (reg) => {
      reg.assets.push(entry);
      if (entryFolder && Array.isArray(reg.folders) && !reg.folders.includes(entryFolder)) {
        reg.folders = [...reg.folders, entryFolder];
      }
      return { ok: true, asset: entry, registry: reg };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/**
 * Duplicate a texture or mesh: new id, copied primary file (and preview when present),
 * same folder/tags/meta. Definition-backed kinds are duplicated from the editor client.
 */
export async function duplicateBinaryAsset(id) {
  if (!id) throw new Error('Missing asset id');
  const {
    duplicateAssetDisplayName,
  } = await import('../src/assets/duplicateAsset.js');
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');

  const registry = await readRegistry();
  const source = registry.assets.find((a) => a.id === id);
  if (!source) {
    const err = new Error('Asset not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (source.kind !== 'texture' && source.kind !== 'mesh') {
    const err = new Error('Use the editor Duplicate for this asset kind.');
    err.code = 'INVALID_NAME';
    throw err;
  }

  const ext = path.extname(source.path || '') || (source.kind === 'mesh' ? '.glb' : '.png');
  const prefix = source.kind === 'mesh' ? 'mesh_' : 'tex_';
  const newId = `${prefix}${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const folder = source.folder || (source.kind === 'mesh' ? 'Meshes' : 'Textures');
  const storedName = `${newId}${ext}`;
  const relPath = alignKindRootCase(assetPathInFolder(folder, storedName));
  const fromAbs = resolveSafeAssetPath(source.path);
  const toAbs = resolveSafeAssetPath(relPath);

  await fs.mkdir(path.dirname(toAbs), { recursive: true });
  await fs.copyFile(fromAbs, toAbs);

  const meta = { ...(source.meta || {}) };
  // Drop links that still point at the source asset's private sidecars.
  delete meta.sourceOriginalPath;
  delete meta.sourceOriginalBytes;

  if (meta.previewPath) {
    try {
      const previewFrom = resolveSafeAssetPath(meta.previewPath);
      const previewExt = path.extname(meta.previewPath) || '.png';
      const previewRel = source.kind === 'mesh'
        ? `previews/${newId}_mesh${previewExt}`
        : `previews/${newId}${previewExt}`;
      const previewTo = resolveSafeAssetPath(previewRel);
      await fs.mkdir(path.dirname(previewTo), { recursive: true });
      await fs.copyFile(previewFrom, previewTo);
      meta.previewPath = previewRel;
    } catch {
      delete meta.previewPath;
      delete meta.previewBytes;
    }
  }

  const now = Date.now();
  const entry = {
    id: newId,
    kind: source.kind,
    name: duplicateAssetDisplayName(source.name),
    folder,
    path: relPath,
    originalName: source.originalName || storedName,
    tags: Array.isArray(source.tags) ? [...source.tags] : [],
    meta,
    createdAt: now,
    updatedAt: now,
  };

  try {
    return await mutateRegistry(async (reg) => {
      reg.assets.push(entry);
      if (folder && Array.isArray(reg.folders) && !reg.folders.includes(folder)) {
        reg.folders = [...reg.folders, folder];
      }
      return { ok: true, asset: entry, registry: reg };
    });
  } catch (err) {
    try { await fs.unlink(toAbs); } catch { /* ignore */ }
    if (meta.previewPath) {
      try { await fs.unlink(resolveSafeAssetPath(meta.previewPath)); } catch { /* ignore */ }
    }
    throw err;
  }
}

/**
 * Rename an asset's display name in the registry (and definition JSON when that kind
 * stores `name`). Does not rename the file on disk; levels are refused.
 */
export async function renameAssetDisplayName(id, rawName) {
  if (!id) throw new Error('Missing asset id');
  const { applyAssetDisplayRename } = await import('../src/assets/renameAsset.js');
  let restoreDefinition = null;
  try {
    return await mutateRegistry(async (registry) => {
      const index = registry.assets.findIndex((a) => a.id === id);
      if (index < 0) {
        const err = new Error('Asset not found');
        err.code = 'NOT_FOUND';
        throw err;
      }
      const current = registry.assets[index];
      const applied = applyAssetDisplayRename(current, rawName);
      if (applied.error) {
        const err = new Error(applied.error);
        err.code = 'INVALID_NAME';
        throw err;
      }
      if (applied.unchanged) {
        return { ok: true, asset: current, registry, unchanged: true };
      }
      const next = applied.entry;
      registry.assets[index] = next;
      if (applied.syncDefinition && next.path) {
        const full = resolveSafeAssetPath(next.path);
        let raw;
        try {
          raw = await fs.readFile(full, 'utf8');
        } catch (err) {
          if (err?.code === 'ENOENT') {
            const missing = new Error(`Source file is missing: ${next.path}`);
            missing.code = 'NOT_FOUND';
            throw missing;
          }
          throw err;
        }
        const definition = JSON.parse(raw);
        if (definition && typeof definition === 'object' && !Array.isArray(definition)) {
          restoreDefinition = async () => {
            await atomicWriteJson(full, JSON.parse(raw));
          };
          definition.name = next.name;
          if ('updatedAt' in definition) definition.updatedAt = next.updatedAt;
          await atomicWriteJson(full, definition);
        }
      }
      return { ok: true, asset: next, registry, unchanged: false };
    });
  } catch (err) {
    if (restoreDefinition) {
      try { await restoreDefinition(); } catch { /* registry was not written */ }
    }
    throw err;
  }
}

export async function patchTextureAssetMeta(id, metaPatch = {}) {
  if (!id) throw new Error('Missing texture id');
  const { mergeTextureMetaPatch } = await import('../src/assets/textureSampling.js');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'texture');
    if (!entry) {
      const err = new Error('Texture not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    entry.meta = mergeTextureMetaPatch(entry.meta || {}, metaPatch || {});
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry };
  });
}

/** Save a browser-baked mesh thumbnail PNG and attach meta.previewPath. */
export async function saveMeshPreviewPng(id, buffer) {
  if (!id) throw new Error('Missing mesh id');
  if (!buffer?.length) throw new Error('Empty mesh preview upload');
  const magic = detectImageMagic(buffer);
  if (magic !== 'png') {
    const err = new Error('Mesh preview must be a PNG');
    err.code = 'INVALID_IMAGE';
    throw err;
  }

  const previewRel = `previews/${id}_mesh.png`;
  const previewFull = resolveSafeAssetPath(previewRel);
  await fs.mkdir(path.dirname(previewFull), { recursive: true });
  await atomicWriteFile(previewFull, buffer);

  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'mesh');
    if (!entry) {
      const err = new Error('Mesh not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    entry.meta = {
      ...(entry.meta || {}),
      previewPath: previewRel,
      previewBytes: buffer.length,
    };
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry, previewPath: previewRel };
  });
}

/** Save a browser-baked prefab thumbnail PNG and attach meta.previewPath. */
export async function savePrefabPreviewPng(id, buffer) {
  if (!id) throw new Error('Missing prefab id');
  if (!buffer?.length) throw new Error('Empty prefab preview upload');
  const magic = detectImageMagic(buffer);
  if (magic !== 'png') {
    const err = new Error('Prefab preview must be a PNG');
    err.code = 'INVALID_IMAGE';
    throw err;
  }

  const previewRel = `previews/${id}_prefab.png`;
  const previewFull = resolveSafeAssetPath(previewRel);
  await fs.mkdir(path.dirname(previewFull), { recursive: true });
  await atomicWriteFile(previewFull, buffer);

  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'prefab');
    if (!entry) {
      const err = new Error('Prefab not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    entry.meta = {
      ...(entry.meta || {}),
      previewPath: previewRel,
      previewBytes: buffer.length,
    };
    entry.updatedAt = Date.now();
    return { ok: true, asset: entry, registry, previewPath: previewRel };
  });
}

/**
 * Save a browser-captured material sphere PNG (from Asset Viewer detailed preview)
 * and attach previewPath on both the definition JSON and registry meta.
 */
export async function saveMaterialPreviewPng(id, buffer) {
  if (!id) throw new Error('Missing material id');
  if (!buffer?.length) throw new Error('Empty material preview upload');
  const magic = detectImageMagic(buffer);
  if (magic !== 'png') {
    const err = new Error('Material preview must be a PNG');
    err.code = 'INVALID_IMAGE';
    throw err;
  }

  const previewRel = `previews/${id}_sphere.png`;
  const previewFull = resolveSafeAssetPath(previewRel);
  await fs.mkdir(path.dirname(previewFull), { recursive: true });
  await atomicWriteFile(previewFull, buffer);

  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
    if (!entry) {
      const err = new Error('Material not found');
      err.code = 'NOT_FOUND';
      throw err;
    }

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeMaterialDefinition({
      ...current,
      id,
      previewPath: previewRel,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, materialDefinitionForDisk(definition));

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    const effective = await effectiveMaterialDefinition(definition, registry);
    entry.meta = {
      ...materialRegistryMeta(effective),
      previewBytes: buffer.length,
      // Marks browser WebGL bake (studio IBL) vs CPU script approximation.
      previewRenderer: 'webgl',
      // Sphere-only, tightly framed (no ground disc).
      previewStyle: 'sphere-fill',
    };
    return { ok: true, asset: entry, definition, registry, previewPath: previewRel };
  });
}

/** Public helper — import a GLB/GLTF buffer into the mesh registry. */
export async function importMeshBuffer(buffer, {
  originalName = 'import.glb',
  name = null,
  tags = [],
  meta = {},
  folder = null,
} = {}) {
  if (!buffer?.length) throw new Error('Empty mesh upload');
  const base = path.basename(originalName);
  const ext = path.extname(base).toLowerCase() || '.glb';
  if (!MESH_EXTS.has(ext)) {
    throw new Error(`Unsupported mesh extension: ${ext}`);
  }

  const id = `mesh_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const storedName = `${id}${ext}`;
  const entryFolder = (typeof folder === 'string' && folder.trim())
    ? folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Meshes';
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, storedName));
  const full = resolveSafeAssetPath(relPath);

  // No originals/ copy of a GLB/GLTF: it would be byte-identical. Foreign-format sources
  // (FBX, OBJ, ...) are still preserved separately by storeMeshSourceOriginal.
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteFile(full, buffer);
  try {
    const entry = {
      id,
      kind: 'mesh',
      name: name || stripExt(base),
      folder: entryFolder,
      path: relPath,
      originalName: base,
      tags: Array.isArray(tags) ? [...tags] : [],
      meta: {
        format: ext === '.gltf' ? 'gltf' : 'glb',
        bytes: buffer.length,
        unitAssumption: 'meters',
        editorUnitsPerMeter: 100,
        scaleWarning: null,
        ...meta,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    return await mutateRegistry(async (registry) => {
      registry.assets.push(entry);
      if (entryFolder && Array.isArray(registry.folders) && !registry.folders.includes(entryFolder)) {
        registry.folders = [...registry.folders, entryFolder];
      }
      return { ok: true, asset: entry, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

function postProcessingPresetsPath() {
  return path.join(getActiveAssetsDir(), 'postprocessing-presets.json');
}

async function readPostProcessingPresets() {
  await ensureAssetDirs();
  const full = postProcessingPresetsPath();
  try {
    const raw = await fs.readFile(full, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      schemaVersion: 1,
      presets: Array.isArray(parsed.presets) ? parsed.presets : [],
    };
  } catch {
    return { schemaVersion: 1, presets: [] };
  }
}

async function writePostProcessingPresets(body) {
  await ensureAssetDirs();
  const presets = Array.isArray(body?.presets) ? body.presets : [];
  const cleaned = presets
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id)
    .map((p) => ({
      id: String(p.id),
      label: String(p.label || p.id),
      builtin: false,
      settings: p.settings && typeof p.settings === 'object' ? p.settings : {},
      updatedAt: Number(p.updatedAt) || Date.now(),
    }));
  const payload = { schemaVersion: 1, presets: cleaned };
  await atomicWriteJson(postProcessingPresetsPath(), payload);
  return payload;
}

function stripExt(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

function sendJson(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
}

function readBodyBuffer(req, limit = DEFAULT_UPLOAD_LIMIT) {
  return readBodyBufferLimited(req, limit);
}

/** Test-only handles on the folder-op / sync / controller internals. */
export const __testInternals = {
  applyFolderOpWithDisk: (body) => applyFolderOpWithDisk(body),
  readRegistry: (opts) => readRegistry(opts),
  createControllerAsset: (body) => createControllerAsset(body),
  mutateRegistry: (fn) => mutateRegistry(fn),
  alignKindRootCase: (rel) => alignKindRootCase(rel),
  recoverPendingFolderOps: () => recoverPendingFolderOps(),
  failNextWriteRegistry: () => __testFailNextWriteRegistry(),
};

import fs from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_MESH_UPLOAD_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  atomicWriteJson,
  createAsyncMutex,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  resolveContainedPath,
  atomicWriteFile,
  requireSafeEntityId,
} from './fsSafety.js';
import { revealInFileManager } from './revealInExplorer.js';
import {
  bakeAndWriteMaterialSpherePreview,
  previewAbsPathForMaterial,
} from '../scripts/lib/materialSphereBake.mjs';
import {
  normalizeMaterialDefinition,
  serializeAttenuationDistance,
} from '../src/materials/MaterialDefinition.js';
import {
  normalizeLensflareDefinition,
  lensflareRegistryMeta,
} from '../src/lensflare/LensflareDefinition.js';
import {
  normalizeSkyboxDefinition,
  skyboxRegistryMeta,
} from '../src/skybox/SkyboxDefinition.js';

function materialDefinitionForDisk(definition) {
  return {
    ...definition,
    attenuationDistance: serializeAttenuationDistance(definition.attenuationDistance),
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

let ASSETS_DIR = path.join(PROJECT_ROOT, 'public', 'assets');
let REGISTRY_PATH = path.join(ASSETS_DIR, 'registry.json');
const withRegistryLock = createAsyncMutex();

const KIND_DIRS = {
  texture: 'Project Content/Textures',
  mesh: 'Project Content/Meshes',
  material: 'Project Content/Materials',
  prefab: 'Project Content/Prefabs',
  lensflare: 'Engine Content/Lensflares',
  skybox: 'Engine Content/Skyboxes',
  controller: 'Engine Content/Controllers',
  level: 'Project Content/Levels',
  audio: 'Project Content/Sounds',
  video: 'Project Content/Videos',
  timeline: 'Project Content/Timelines',
};

const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);

const TEXTURE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ktx2', '.hdr', '.exr']);
const ENV_MAP_EXTS = new Set(['.hdr', '.exr']);
const MESH_EXTS = new Set(['.glb', '.gltf']);

/**
 * Point the asset API at an assets directory (active project or test temp).
 * @param {string} assetsDir
 * @param {{ allowDefault?: boolean }} [opts] allowDefault permits public/assets (project switch).
 */
export function setActiveAssetsDir(assetsDir, { allowDefault = false } = {}) {
  const next = path.resolve(assetsDir);
  const production = path.resolve(path.join(PROJECT_ROOT, 'public', 'assets'));
  if (!allowDefault && next === production) {
    throw new Error('Refusing to redirect asset roots onto production public/assets');
  }
  ASSETS_DIR = next;
  REGISTRY_PATH = path.join(ASSETS_DIR, 'registry.json');
}

/** Test-only: redirect asset roots to a temp directory (never public/assets). */
export function __testSetAssetRoots(assetsDir) {
  setActiveAssetsDir(assetsDir, { allowDefault: false });
}

/** Test-only handles on the folder-op / sync / controller internals. */
export const __testInternals = {
  applyFolderOpWithDisk: (body) => applyFolderOpWithDisk(body),
  readRegistry: (opts) => readRegistry(opts),
  createControllerAsset: (body) => createControllerAsset(body),
  mutateRegistry: (fn) => mutateRegistry(fn),
  alignKindRootCase: (rel) => alignKindRootCase(rel),
};

export function __testResetAssetRoots() {
  setActiveAssetsDir(path.join(PROJECT_ROOT, 'public', 'assets'), { allowDefault: true });
}

export function getActiveAssetsDir() {
  return ASSETS_DIR;
}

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
            const registry = await readRegistry({ syncDisk: true });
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
            await writeRegistry(body);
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
                || err?.code === 'INVALID_ID' ? 400
                : 500;
          sendJson(res, status, { error: String(err.message || err), code: err.code || null });
        }
      });
    },
  };
}

async function ensureAssetDirs() {
  await fs.mkdir(ASSETS_DIR, { recursive: true });
  for (const dir of Object.values(KIND_DIRS)) {
    await fs.mkdir(path.join(ASSETS_DIR, dir), { recursive: true });
  }
  await fs.mkdir(path.join(ASSETS_DIR, 'previews'), { recursive: true });
  try {
    await fs.access(REGISTRY_PATH);
  } catch {
    // Seed empty registry directly — do not call writeRegistry (would re-enter ensure).
    await atomicWriteJson(REGISTRY_PATH, {
      schemaVersion: 1,
      folders: [],
      folderMeta: {},
      materialLibrary: { itemOrder: [], categories: {} },
      textureLibrary: { itemOrder: [], categories: {} },
      assets: [],
    });
  }
  await ensurePlayControllerFilesOnDisk();
}

async function ensurePlayControllerFilesOnDisk() {
  const {
    PLAY_CONTROLLER_FOLDER,
    playControllerDefinition,
    playControllerRelPath,
    normalizePlayControllerDefinition,
  } = await import('../src/assets/playControllerAssets.js');
  const { PLAY_CONTROLLER_IDS } = await import('../src/core/worldPlay.js');
  await fs.mkdir(path.join(ASSETS_DIR, PLAY_CONTROLLER_FOLDER), { recursive: true });
  for (const controllerId of PLAY_CONTROLLER_IDS) {
    const rel = playControllerRelPath(controllerId);
    const full = resolveSafeAssetPath(rel);
    let existing = null;
    try {
      existing = JSON.parse(await fs.readFile(full, 'utf8'));
    } catch {
      existing = null;
    }
    const needsUpgrade = !existing
      || !existing.pawn
      || !existing.play
      || existing.schemaVersion == null;
    if (!needsUpgrade) continue;
    const def = normalizePlayControllerDefinition({
      ...playControllerDefinition(controllerId),
      ...existing,
      id: playControllerDefinition(controllerId).id,
      controllerId,
      builtin: true,
      // Preserve authored pawn/play when present.
      pawn: existing?.pawn || playControllerDefinition(controllerId).pawn,
      play: existing?.play || playControllerDefinition(controllerId).play,
    });
    await atomicWriteJson(full, def);
  }
}

/**
 * Walk public/assets and return Content Browser folders + file paths.
 */
export async function scanAssetDiskTree() {
  const {
    inventoryFromDiskEntries,
    isHiddenAssetRelPath,
    toPosixRel,
  } = await import('../src/assets/assetDiskLayout.js');
  await ensureAssetDirs();
  const entries = [];

  async function walk(absDir, relBase) {
    let dirents;
    try {
      dirents = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dent of dirents) {
      const name = dent.name;
      if (name === 'registry.json' && !relBase) continue;
      const rel = toPosixRel(relBase ? `${relBase}/${name}` : name);
      if (isHiddenAssetRelPath(rel)) continue;
      const abs = path.join(absDir, name);
      if (dent.isDirectory()) {
        entries.push({ relPath: rel, isDirectory: true });
        await walk(abs, rel);
      } else if (dent.isFile()) {
        entries.push({ relPath: rel, isDirectory: false });
      }
    }
  }

  await walk(ASSETS_DIR, '');
  return inventoryFromDiskEntries(entries);
}

async function syncRegistryWithDisk(registry) {
  const {
    dedupeCanonicalRegistryFolders,
    mergeDiskFoldersIntoRegistry,
  } = await import('../src/assets/assetDiskLayout.js');
  const {
    ensurePlayControllerAssets,
  } = await import('../src/assets/playControllerAssets.js');
  const {
    ensureLevelAssets,
    LEVELS_FOLDER,
  } = await import('../src/assets/levelAssets.js');
  const {
    normalizeContentFolderList,
    pruneGhostFolders,
  } = await import('../src/assets/contentFolders.js');

  await ensurePlayControllerFilesOnDisk();
  await fs.mkdir(path.join(ASSETS_DIR, LEVELS_FOLDER), { recursive: true });
  const inventory = await scanAssetDiskTree();
  let next = dedupeCanonicalRegistryFolders(registry);
  next = await adoptControllerFilesFromDisk(next, inventory.files);
  next = ensurePlayControllerAssets(next);
  next = ensureLevelAssets(next, inventory.files);
  next.folders = mergeDiskFoldersIntoRegistry(
    next.folders,
    inventory.folders,
    next.assets,
  );
  // Registry folders only accumulate otherwise; ghosts (deleted on disk, mis-created names)
  // would linger forever.
  next.folders = pruneGhostFolders(next.folders, {
    diskFolders: inventory.folders,
    folderMeta: next.folderMeta,
    assets: next.assets,
  });
  next.folders = normalizeContentFolderList(next.folders, next.assets);
  return next;
}

export async function readRegistry({ syncDisk = false } = {}) {
  await ensureAssetDirs();
  const raw = await fs.readFile(REGISTRY_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  let registry = {
    schemaVersion: 1,
    folders: Array.isArray(parsed.folders) ? parsed.folders : [],
    folderMeta: parsed.folderMeta && typeof parsed.folderMeta === 'object' && !Array.isArray(parsed.folderMeta)
      ? parsed.folderMeta
      : {},
    materialLibrary: parsed.materialLibrary && typeof parsed.materialLibrary === 'object'
      ? parsed.materialLibrary
      : { itemOrder: [], categories: {} },
    textureLibrary: parsed.textureLibrary && typeof parsed.textureLibrary === 'object'
      ? parsed.textureLibrary
      : { itemOrder: [], categories: {} },
    assets: Array.isArray(parsed.assets) ? parsed.assets : [],
  };
  if (syncDisk) {
    const synced = await syncRegistryWithDisk(registry);
    const before = JSON.stringify({
      folders: registry.folders,
      assets: registry.assets.map((a) => ({ id: a.id, folder: a.folder, path: a.path })),
    });
    const after = JSON.stringify({
      folders: synced.folders,
      assets: synced.assets.map((a) => ({ id: a.id, folder: a.folder, path: a.path })),
    });
    registry = synced;
    if (before !== after) {
      await writeRegistry(registry);
    }
  }
  return registry;
}

/**
 * Apply Content Browser folder op and mirror create/rename/move/delete on disk.
 */
async function applyFolderOpWithDisk(body) {
  const { applyFolderOp, isContentCategory, FOLDER_KIND_CATEGORY } = await import(
    '../src/assets/contentFolders.js'
  );
  const { toPosixRel } = await import('../src/assets/assetDiskLayout.js');

  return withRegistryLock(async () => {
    const registry = await readRegistry();
    const beforeAssets = new Map(
      (registry.assets || []).map((a) => [a.id, { path: a.path, folder: a.folder }]),
    );
    const beforeFolders = new Set(registry.folders || []);

    const applied = applyFolderOp(registry, body);
    if (!applied.ok) {
      const err = new Error(applied.error || 'Folder operation failed');
      err.code = 'FOLDER_OP';
      throw err;
    }

    const nextFolders = applied.registry.folders || [];
    const nextMeta = applied.registry.folderMeta || {};
    const nextAssets = applied.registry.assets || [];

    // Disk ops for non-category folders.
    const opType = body?.type;
    try {
      if (opType === 'create' && applied.path) {
        const isCat = nextMeta[applied.path]?.kind === FOLDER_KIND_CATEGORY
          || body.kind === FOLDER_KIND_CATEGORY;
        if (!isCat) {
          await fs.mkdir(resolveSafeAssetPath(applied.path), { recursive: true });
        }
      }

      if ((opType === 'rename' || opType === 'move') && body.path && applied.path) {
        const from = toPosixRel(body.path);
        const to = toPosixRel(applied.path);
        const fromIsCat = isContentCategory(from, registry.folderMeta)
          || registry.folderMeta?.[from]?.kind === FOLDER_KIND_CATEGORY;
        if (!fromIsCat && from && to && from !== to) {
          const fromAbs = resolveSafeAssetPath(from);
          const toAbs = resolveSafeAssetPath(to);
          try {
            await fs.access(fromAbs);
            await fs.mkdir(path.dirname(toAbs), { recursive: true });
            await fs.rename(fromAbs, toAbs);
          } catch (err) {
            if (err?.code !== 'ENOENT') throw err;
            // Folder may exist only in registry — create destination.
            await fs.mkdir(toAbs, { recursive: true });
          }
        }
      }

      if (opType === 'delete' && body.path) {
        const del = toPosixRel(body.path);
        const delIsCat = isContentCategory(del, registry.folderMeta)
          || registry.folderMeta?.[del]?.kind === FOLDER_KIND_CATEGORY;
        const { isProtectedDiskContentFolder } = await import('../src/assets/assetDiskLayout.js');
        if (!delIsCat && del && !isProtectedDiskContentFolder(del)) {
          const delAbs = resolveSafeAssetPath(del);
          try {
            await fs.rm(delAbs, { recursive: true, force: true });
          } catch (err) {
            if (err?.code !== 'ENOENT') throw err;
          }
        }
      }

      for (const asset of nextAssets) {
        const prev = beforeAssets.get(asset.id);
        if (prev?.path && asset.path && prev.path !== asset.path) asset.path = alignKindRootCase(asset.path);
      }

      // Move individual asset files when path remapped but folder rename didn't cover them
      // (files that lived in kind buckets while folder was virtual).
      for (const asset of nextAssets) {
        const prev = beforeAssets.get(asset.id);
        if (!prev?.path || !asset.path || prev.path === asset.path) continue;
        const fromAbs = resolveSafeAssetPath(prev.path);
        const toAbs = resolveSafeAssetPath(asset.path);
        try {
          await fs.access(fromAbs);
        } catch (err) {
          if (err?.code === 'ENOENT') continue;
          throw err;
        }
        // Never overwrite a different file (case-only renames hit the same file on Windows).
        if (fromAbs.toLowerCase() !== toAbs.toLowerCase()) {
          let destExists = true;
          try {
            await fs.access(toAbs);
          } catch (err) {
            if (err?.code === 'ENOENT') destExists = false;
            else throw err;
          }
          if (destExists) {
            throw new Error(`Destination file already exists: ${asset.path}`);
          }
        }
        await fs.mkdir(path.dirname(toAbs), { recursive: true });
        await fs.rename(fromAbs, toAbs);
      }

      // Create newly listed empty folders that only exist in registry after create.
      for (const folder of nextFolders) {
        if (beforeFolders.has(folder)) continue;
        if (nextMeta[folder]?.kind === FOLDER_KIND_CATEGORY) continue;
        await fs.mkdir(resolveSafeAssetPath(folder), { recursive: true });
      }
    } catch (err) {
      const wrapped = new Error(err.message || 'Disk folder operation failed');
      wrapped.code = 'FOLDER_OP';
      throw wrapped;
    }

    registry.folders = nextFolders;
    registry.folderMeta = nextMeta;
    registry.assets = nextAssets;
    await writeRegistry(registry);
    return {
      ok: true,
      path: applied.path || null,
      folders: registry.folders,
      folderMeta: registry.folderMeta,
      assets: registry.assets,
    };
  });
}

async function writeRegistry(registry) {
  await fs.mkdir(ASSETS_DIR, { recursive: true });
  const normalized = {
    schemaVersion: 1,
    folders: Array.isArray(registry?.folders) ? registry.folders : [],
    folderMeta: registry?.folderMeta && typeof registry.folderMeta === 'object' && !Array.isArray(registry.folderMeta)
      ? registry.folderMeta
      : {},
    materialLibrary: registry?.materialLibrary && typeof registry.materialLibrary === 'object'
      ? registry.materialLibrary
      : { itemOrder: [], categories: {} },
    textureLibrary: registry?.textureLibrary && typeof registry.textureLibrary === 'object'
      ? registry.textureLibrary
      : { itemOrder: [], categories: {} },
    assets: Array.isArray(registry?.assets) ? registry.assets : [],
  };
  await atomicWriteJson(REGISTRY_PATH, normalized);
  return normalized;
}

/**
 * Kind buckets exist on disk in lowercase (`textures/`) while the Content Browser and
 * `assetPathInFolder` use Title Case (`Textures`). Windows/macOS hide the difference; Linux would
 * fork into two directories. Align the first path segment to a directory that already exists
 * (case-insensitive match) so registry paths and disk ops always agree. No match = unchanged.
 */
export function alignKindRootCase(relPath) {
  const p = String(relPath || '').replace(/\\/g, '/');
  const slash = p.indexOf('/');
  const head = slash < 0 ? p : p.slice(0, slash);
  if (!head) return p;
  try {
    const names = readdirSync(ASSETS_DIR);
    if (names.includes(head)) return p;
    const match = names.find((n) => n.toLowerCase() === head.toLowerCase());
    return match ? match + p.slice(head.length) : p;
  } catch {
    return p;
  }
}

export function resolveSafeAssetPath(relPath) {
  return resolveContainedPath(ASSETS_DIR, alignKindRootCase(relPath));
}

export async function mutateRegistry(mutator) {
  return withRegistryLock(async () => {
    const registry = await readRegistry();
    const result = await mutator(registry);
    await writeRegistry(registry);
    return result;
  });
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
  return mutateRegistry(async (registry) => {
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
      const raw = await fs.readFile(full, 'utf8');
      const definition = JSON.parse(raw);
      if (definition && typeof definition === 'object' && !Array.isArray(definition)) {
        definition.name = next.name;
        if ('updatedAt' in definition) definition.updatedAt = next.updatedAt;
        await atomicWriteJson(full, definition);
      }
    }
    return { ok: true, asset: next, registry, unchanged: false };
  });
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
    entry.meta = {
      ...materialRegistryMeta(definition),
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

/** Public helper for OpenArt (and other) server-side material creation. */
export async function createMaterialAssetFromDefinition(body) {
  return createMaterialAsset(body);
}

/**
 * Backfill lit-sphere PNGs for materials missing previewPath
 * (seeded/legacy assets that never went through create-material).
 */
export async function bakeMissingMaterialPreviews() {
  return mutateRegistry(async (registry) => {
    let baked = 0;
    let skipped = 0;
    let failed = 0;
    const updatedDefs = {};

    for (const entry of registry.assets) {
      if (entry.kind !== 'material') continue;
      const full = resolveSafeAssetPath(entry.path);
      let current;
      try {
        current = JSON.parse(await fs.readFile(full, 'utf8'));
      } catch {
        failed += 1;
        continue;
      }
      const definition = normalizeMaterialDefinition(current);
      if (definition.previewPath || entry.meta?.previewPath) {
        skipped += 1;
        continue;
      }
      const previewPath = bakeMaterialSpherePreview(definition, registry);
      if (!previewPath) {
        failed += 1;
        continue;
      }
      definition.previewPath = previewPath;
      definition.updatedAt = Date.now();
      await atomicWriteJson(full, materialDefinitionForDisk(definition));
      entry.name = definition.name || entry.name;
      entry.updatedAt = definition.updatedAt;
      entry.meta = materialRegistryMeta(definition);
      updatedDefs[definition.id] = definition;
      baked += 1;
    }

    return {
      ok: true,
      baked,
      skipped,
      failed,
      registry,
      definitions: updatedDefs,
    };
  });
}

function resolveTextureAbsPath(registry, textureId) {
  if (!textureId || !registry?.assets) return null;
  const entry = registry.assets.find((a) => a.id === textureId && a.kind === 'texture');
  if (!entry?.path) return null;
  try {
    return resolveSafeAssetPath(entry.path);
  } catch {
    return null;
  }
}

/** Bake lit sphere PNG used by Asset Viewer tiles; non-fatal on failure. */
function bakeMaterialSpherePreview(definition, registry) {
  if (!definition?.id) return definition?.previewPath || null;
  try {
    const { previewPath } = bakeAndWriteMaterialSpherePreview({
      definition,
      resolveTexturePath: (texId) => resolveTextureAbsPath(registry, texId),
      previewAbsPath: previewAbsPathForMaterial(ASSETS_DIR, definition.id),
    });
    return previewPath;
  } catch (err) {
    console.warn(`[assets] sphere preview bake failed for ${definition.id}:`, err.message);
    return definition.previewPath || null;
  }
}

function materialRegistryMeta(definition) {
  return {
    baseColor: definition.baseColor,
    roughness: definition.roughness,
    metalness: definition.metalness,
    shadingModel: definition.shadingModel || 'standard',
    hasBaseMap: Boolean(definition.baseColorMapId),
    hasNormalMap: Boolean(definition.normalMapId),
    hasRoughnessMap: Boolean(definition.roughnessMapId),
    ...(definition.previewPath ? { previewPath: definition.previewPath } : {}),
    ...(definition.pbrGenerator
      ? {
        pbrSourceTextureId: definition.pbrGenerator.sourceTextureId || null,
        tileHorizontal: Boolean(definition.pbrGenerator.tileHorizontal),
        tileVertical: Boolean(definition.pbrGenerator.tileVertical),
      }
      : {}),
  };
}

async function createMaterialAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `mat_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeMaterialDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const registrySnapshot = await readRegistry();
  if (!definition.previewPath) {
    definition.previewPath = bakeMaterialSpherePreview(definition, registrySnapshot);
  }

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Materials';
  const { assetPathInFolder: matPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(matPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await atomicWriteJson(full, materialDefinitionForDisk(definition));

  const entry = {
    id,
    kind: 'material',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: [],
    meta: materialRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

async function updateMaterialAsset(id, body) {
  if (!id) throw new Error('Missing material id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'material');
    if (!entry) throw new Error('Material not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeMaterialDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      previewPath: body.previewPath ?? current.previewPath ?? null,
    });

    const mapsChanged = Object.keys(body || {}).some((key) => (
      key !== 'updatedAt' && key !== 'createdAt' && key !== 'id'
    ));
    if (mapsChanged || !definition.previewPath) {
      definition.previewPath = bakeMaterialSpherePreview(definition, registry) || definition.previewPath;
    }

    await atomicWriteJson(full, materialDefinitionForDisk(definition));

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = materialRegistryMeta(definition);
    return { ok: true, asset: entry, definition, registry };
  });
}

async function createPrefabAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `prefab_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const definition = {
    schemaVersion: 1,
    id,
    name: body.name || 'Prefab',
    type: 'prefab',
    rootTemplateIds: Array.isArray(body.rootTemplateIds) ? body.rootTemplateIds : [],
    actors: Array.isArray(body.actors) ? body.actors : [],
    nestedPrefabIds: Array.isArray(body.nestedPrefabIds) ? body.nestedPrefabIds : [],
    createdAt: body.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Prefabs';
  const { assetPathInFolder: prefabPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(prefabPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });

  const entry = {
    id,
    kind: 'prefab',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : [],
    meta: {
      actorCount: definition.actors.length,
      nestedCount: definition.nestedPrefabIds.length,
      rootCount: definition.rootTemplateIds.length,
    },
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  await atomicWriteJson(full, definition);

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

async function updatePrefabAsset(id, body) {
  if (!id) throw new Error('Missing prefab id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'prefab');
    if (!entry) throw new Error('Prefab not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = {
      ...current,
      ...body,
      id,
      type: 'prefab',
      schemaVersion: 1,
      updatedAt: Date.now(),
    };
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = {
      actorCount: Array.isArray(definition.actors) ? definition.actors.length : 0,
      nestedCount: Array.isArray(definition.nestedPrefabIds)
        ? definition.nestedPrefabIds.length
        : 0,
      rootCount: Array.isArray(definition.rootTemplateIds)
        ? definition.rootTemplateIds.length
        : 0,
    };
    return { ok: true, asset: entry, definition, registry };
  });
}

async function createLensflareAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `flare_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeLensflareDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Lensflares';
  const { assetPathInFolder: flarePathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(flarePathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id,
    kind: 'lensflare',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : ['lensflare'],
    meta: lensflareRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      entry.meta = lensflareRegistryMeta(definition, registry);
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

async function updateLensflareAsset(id, body) {
  if (!id) throw new Error('Missing lensflare id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'lensflare');
    if (!entry) throw new Error('Lensflare not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeLensflareDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = lensflareRegistryMeta(definition, registry);
    return { ok: true, asset: entry, definition, registry };
  });
}

async function createSkyboxAsset(body) {
  if (body.id) requireSafeEntityId(body.id);
  const id = body.id || `sky_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  const definition = normalizeSkyboxDefinition({
    ...body,
    id,
    createdAt: now,
    updatedAt: now,
  });

  const entryFolder = (typeof body.folder === 'string' && body.folder.trim())
    ? body.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    : 'Skyboxes';
  const { assetPathInFolder: skyPathInFolder } = await import('../src/assets/assetDiskLayout.js');
  const relPath = alignKindRootCase(skyPathInFolder(entryFolder, `${id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id,
    kind: 'skybox',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${id}.json`,
    tags: Array.isArray(body.tags) ? body.tags : ['skybox'],
    meta: skyboxRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      entry.meta = skyboxRegistryMeta(definition, registry);
      const existingIdx = registry.assets.findIndex((a) => a.id === id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

async function updateSkyboxAsset(id, body) {
  if (!id) throw new Error('Missing skybox id');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'skybox');
    if (!entry) throw new Error('Skybox not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizeSkyboxDefinition({
      ...current,
      ...body,
      id,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = skyboxRegistryMeta(definition, registry);
    return { ok: true, asset: entry, definition, registry };
  });
}

async function createControllerAsset(body) {
  const {
    createPlayControllerDefinition,
    playControllerRegistryMeta,
    PLAY_CONTROLLER_FOLDER,
  } = await import('../src/assets/playControllerAssets.js');
  const { assetPathInFolder } = await import('../src/assets/assetDiskLayout.js');

  const { normalizeFolderPath } = await import('../src/assets/contentFolders.js');

  // A client-supplied id could replace a built-in or another kind's registry entry.
  const definition = createPlayControllerDefinition({ ...(body || {}), id: undefined, builtin: false });
  // normalizeFolderPath drops `..` segments, so label and disk path cannot disagree.
  const entryFolder = (typeof body?.folder === 'string' && normalizeFolderPath(body.folder))
    || PLAY_CONTROLLER_FOLDER;
  const relPath = alignKindRootCase(assetPathInFolder(entryFolder, `${definition.id}.json`));
  const full = resolveSafeAssetPath(relPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await atomicWriteJson(full, definition);

  const entry = {
    id: definition.id,
    kind: 'controller',
    name: definition.name,
    folder: entryFolder,
    path: relPath,
    originalName: `${definition.id}.json`,
    tags: Array.isArray(body?.tags) ? body.tags : ['controller', 'play', definition.controllerId],
    meta: playControllerRegistryMeta(definition),
    createdAt: definition.createdAt,
    updatedAt: definition.updatedAt,
  };

  try {
    return await mutateRegistry(async (registry) => {
      const existingIdx = registry.assets.findIndex((a) => a.id === definition.id);
      if (existingIdx >= 0) registry.assets[existingIdx] = entry;
      else registry.assets.push(entry);
      if (!registry.folders.includes(entryFolder)) {
        registry.folders = [...registry.folders, entryFolder];
      }
      return { ok: true, asset: entry, definition, registry };
    });
  } catch (err) {
    try { await fs.unlink(full); } catch { /* ignore */ }
    throw err;
  }
}

/**
 * Register user-created controller JSON files that exist on disk but not in the registry
 * (hand-copied, restored from git, created on another machine).
 */
async function adoptControllerFilesFromDisk(registry, diskFiles) {
  const {
    normalizePlayControllerDefinition,
    playControllerRegistryMeta,
    PLAY_CONTROLLER_FOLDER,
  } = await import('../src/assets/playControllerAssets.js');
  const known = new Set((registry.assets || []).map((a) => String(a.path || '').toLowerCase()));
  for (const rel of diskFiles) {
    if (
      !/^(?:(?:project|engine) content\/)?controllers\/.+\.json$/i.test(rel)
      || known.has(rel.toLowerCase())
    ) continue;
    try {
      const raw = JSON.parse(await fs.readFile(resolveSafeAssetPath(rel), 'utf8'));
      const def = normalizePlayControllerDefinition(raw);
      if (registry.assets.some((a) => a.id === def.id)) continue;
      const parts = rel.split('/');
      parts.pop();
      registry.assets.push({
        id: def.id,
        kind: 'controller',
        name: def.name,
        folder: parts.join('/') || PLAY_CONTROLLER_FOLDER,
        path: rel,
        originalName: `${def.id}.json`,
        tags: ['controller', 'play', def.controllerId],
        meta: playControllerRegistryMeta(def),
        createdAt: def.createdAt,
        updatedAt: def.updatedAt,
      });
    } catch {
      // Not a controller document (or unreadable) — leave it alone.
    }
  }
  return registry;
}

async function updateControllerAsset(id, body) {
  if (!id) throw new Error('Missing controller id');
  const {
    normalizePlayControllerDefinition,
    playControllerRegistryMeta,
  } = await import('../src/assets/playControllerAssets.js');
  return mutateRegistry(async (registry) => {
    const entry = registry.assets.find((a) => a.id === id && a.kind === 'controller');
    if (!entry) throw new Error('Controller not found');

    const full = resolveSafeAssetPath(entry.path);
    const current = JSON.parse(await fs.readFile(full, 'utf8'));
    const definition = normalizePlayControllerDefinition({
      ...current,
      ...body,
      id,
      builtin: current.builtin === true || entry.meta?.builtin === true,
      createdAt: current.createdAt,
      updatedAt: Date.now(),
      // Deep-ish merge for nested play / pawn when patching partially.
      play: body?.play != null ? body.play : current.play,
      pawn: body?.pawn != null ? body.pawn : current.pawn,
    });
    await atomicWriteJson(full, definition);

    entry.name = definition.name || entry.name;
    entry.updatedAt = definition.updatedAt;
    entry.meta = playControllerRegistryMeta(definition);
    return { ok: true, asset: entry, definition, registry };
  });
}

function postProcessingPresetsPath() {
  return path.join(ASSETS_DIR, 'postprocessing-presets.json');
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

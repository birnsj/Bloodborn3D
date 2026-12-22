// Registry + asset-root core for the dev asset API: where public/assets lives, the registry file,
// disk sync, folder ops and safe path resolution. Split out of assetFileApi.js; behaviour unchanged.
import fs from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWriteJson, createAsyncMutex, resolveContainedPath } from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PROJECT_ROOT = path.resolve(__dirname, '..');

let ASSETS_DIR = path.join(PROJECT_ROOT, 'public', 'assets');

let REGISTRY_PATH = path.join(ASSETS_DIR, 'registry.json');

const withRegistryLock = createAsyncMutex();

export const KIND_DIRS = {
  texture: 'Project Content/Textures',
  mesh: 'Project Content/Meshes',
  material: 'Project Content/Materials',
  prefab: 'Project Content/Prefabs',
  lensflare: 'Engine Content/Lensflares',
  skybox: 'Engine Content/Skyboxes',
  particle: 'Project Content/Particles',
  controller: 'Engine Content/Controllers',
  level: 'Project Content/Levels',
  audio: 'Project Content/Sounds',
  video: 'Project Content/Videos',
  timeline: 'Project Content/Timelines',
  canvas: 'Project Content/Canvases',
};

export const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac']);

export const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);

export const TEXTURE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ktx2', '.hdr', '.exr']);

export const ENV_MAP_EXTS = new Set(['.hdr', '.exr']);

export const MESH_EXTS = new Set(['.glb', '.gltf']);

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

export function __testResetAssetRoots() {
  setActiveAssetsDir(path.join(PROJECT_ROOT, 'public', 'assets'), { allowDefault: true });
}

export function getActiveAssetsDir() {
  return ASSETS_DIR;
}

export async function ensureAssetDirs() {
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
    dropLegacyBareContentFolders,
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
  next.folders = dropLegacyBareContentFolders(
    normalizeContentFolderList(next.folders, next.assets),
  );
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
export async function applyFolderOpWithDisk(body) {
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

export async function writeRegistry(registry) {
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

/**
 * Disk-mirrored Content Browser helpers (engine-neutral paths).
 * Browser folders = real directories under public/assets (except hidden system dirs).
 */

import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
} from './projectEngineContent.js';

/** Top-level dirs under public/assets that never appear in Content Browser. */
export const HIDDEN_ASSET_ROOT_DIRS = Object.freeze(['previews', 'fixtures', 'fonts']);

/** Relative path prefixes (posix) that are system-only. */
export const HIDDEN_ASSET_PATH_PREFIXES = Object.freeze([
  'previews/',
  'fixtures/',
  'meshes/originals/',
  'project content/meshes/originals/',
  'engine content/meshes/originals/',
]);

/**
 * Kind-bucket roots on disk are often lowercase (`textures/`); Content Browser
 * builtins use Title Case (`Textures`). Collapse case duplicates to the canonical name.
 * Kind buckets may sit at assets root or under Project Content / Engine Content.
 */
export const CANONICAL_KIND_ROOTS = Object.freeze({
  textures: 'Textures',
  meshes: 'Meshes',
  materials: 'Materials',
  prefabs: 'Prefabs',
  lensflares: 'Lensflares',
  skyboxes: 'Skyboxes',
  particles: 'Particles',
  controllers: 'Controllers',
  levels: 'Levels',
  environments: 'Environments',
  audio: 'Sounds',
  sounds: 'Sounds',
  video: 'Videos',
  videos: 'Videos',
  timelines: 'Timelines',
  canvases: 'Canvases',
});

const CONTENT_ROOTS_LOWER = Object.freeze({
  [PROJECT_CONTENT_ROOT.toLowerCase()]: PROJECT_CONTENT_ROOT,
  [ENGINE_CONTENT_ROOT.toLowerCase()]: ENGINE_CONTENT_ROOT,
});

function canonicalizeKindSegment(seg) {
  if (!seg) return seg;
  return CANONICAL_KIND_ROOTS[seg.toLowerCase()] || seg;
}

export const CONTROLLER_SCHEMA_VERSION = 1;

/**
 * @param {string} relPath posix-style path relative to assets root
 */
export function toPosixRel(relPath) {
  return String(relPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function normalizeFolderPathLocal(raw) {
  if (raw == null) return '';
  const parts = String(raw)
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return '';
  if (parts.some((p) => p === '.' || p === '..')) return '';
  return parts.join('/');
}

function folderParentOfLocal(path) {
  const p = normalizeFolderPathLocal(path);
  if (!p) return null;
  const i = p.lastIndexOf('/');
  return i < 0 ? null : p.slice(0, i);
}

/**
 * Map `textures/…` → `Textures/…` (and other kind roots) for browser folder labels.
 * Also canonicalizes under `Project Content/` / `Engine Content/`.
 * Leaves non-kind paths (e.g. Characters/…) unchanged aside from normalizing separators.
 */
export function canonicalizeContentFolderPath(raw) {
  const p = normalizeFolderPathLocal(raw);
  if (!p) return '';
  const parts = p.split('/');
  const contentRoot = CONTENT_ROOTS_LOWER[parts[0].toLowerCase()];
  if (contentRoot) {
    parts[0] = contentRoot;
    if (parts[1]) parts[1] = canonicalizeKindSegment(parts[1]);
    return parts.join('/');
  }
  parts[0] = canonicalizeKindSegment(parts[0]);
  return parts.join('/');
}

/**
 * True for a leftover pre-split kind root (`Materials`, `Canvases/cv.json`) that
 * must not appear beside Project Content / Engine Content.
 */
export function isLegacyBareContentPath(relPath) {
  const p = toPosixRel(relPath);
  if (!p) return false;
  const rootLower = p.split('/')[0].toLowerCase();
  if (CONTENT_ROOTS_LOWER[rootLower]) return false;
  if (rootLower === 'fonts') return true;
  return Boolean(CANONICAL_KIND_ROOTS[rootLower]);
}

export function isHiddenAssetRelPath(relPath) {
  const p = toPosixRel(relPath);
  if (!p) return true;
  if (p === 'registry.json' || p.endsWith('/registry.json')) return true;
  if (p === '.bb-folder-op.json' || p.startsWith('.bb-folder-op-trash-')) return true;
  if (p === '.bb-line-producer-apply.json' || p === '.bb-line-producer-last-apply.json') return true;
  const root = p.split('/')[0];
  const rootLower = root.toLowerCase();
  if (HIDDEN_ASSET_ROOT_DIRS.includes(root) || HIDDEN_ASSET_ROOT_DIRS.includes(rootLower)) {
    return true;
  }
  return HIDDEN_ASSET_PATH_PREFIXES.some((prefix) => {
    const lower = p.toLowerCase();
    const pref = prefix.toLowerCase();
    return lower === pref.slice(0, -1) || lower.startsWith(pref);
  });
}

/** A type folder such as Project Content/Textures: assets live in it, but it is never removed. */
export function isContentKindFolder(relPath) {
  const parts = toPosixRel(relPath).split('/').filter(Boolean);
  return parts.length === 2
    && Boolean(CONTENT_ROOTS_LOWER[parts[0].toLowerCase()])
    && Boolean(CANONICAL_KIND_ROOTS[parts[1].toLowerCase()]);
}

/**
 * Folders that must never be created/renamed-over/deleted via Content Browser disk ops.
 * Includes kind roots (any casing), hidden system dirs, fonts, and meshes/originals.
 */
export function isProtectedDiskContentFolder(relPath) {
  const p = toPosixRel(relPath);
  if (!p) return true;
  if (isHiddenAssetRelPath(p)) return true;
  const parts = p.split('/').filter(Boolean);
  if (!parts.length) return true;
  const rootLower = parts[0].toLowerCase();
  if (rootLower === 'fonts') return true;
  // Top-level Project / Engine content roots are not deletable.
  if (parts.length === 1 && CONTENT_ROOTS_LOWER[rootLower]) return true;
  // Shipped Academy starter levels are loaded by fixed path (src/tutorials).
  if (rootLower === 'levels' && parts[1] && parts[1].toLowerCase() === 'tutorials') return true;
  if (
    CONTENT_ROOTS_LOWER[rootLower]
    && parts[1]
    && parts[1].toLowerCase() === 'levels'
    && parts[2]
    && parts[2].toLowerCase() === 'tutorials'
  ) {
    return true;
  }
  // Kind buckets at assets root or under a content root.
  if (parts.length === 1 && CANONICAL_KIND_ROOTS[rootLower]) return true;
  if (
    parts.length === 2
    && CONTENT_ROOTS_LOWER[rootLower]
    && CANONICAL_KIND_ROOTS[parts[1].toLowerCase()]
  ) {
    return true;
  }
  if (rootLower === 'meshes' && parts[1] && parts[1].toLowerCase() === 'originals') {
    return true;
  }
  if (
    CONTENT_ROOTS_LOWER[rootLower]
    && parts[1]
    && parts[1].toLowerCase() === 'meshes'
    && parts[2]
    && parts[2].toLowerCase() === 'originals'
  ) {
    return true;
  }
  return false;
}

/** Folder path for an asset file path (parent dir), or '' for root files. */
export function folderFromAssetPath(relPath) {
  const p = toPosixRel(relPath);
  if (!p || isHiddenAssetRelPath(p)) return '';
  const parent = folderParentOfLocal(p);
  return parent ? canonicalizeContentFolderPath(parent) : '';
}

/**
 * Remap asset.path when a content folder is renamed/moved.
 * Only remaps when path is under the old folder (as a path prefix).
 */
export function remapAssetFilePath(relPath, fromFolder, toFolder) {
  const p = toPosixRel(relPath);
  const from = normalizeFolderPathLocal(fromFolder);
  const to = normalizeFolderPathLocal(toFolder);
  if (!p || !from) return p;
  // A real subfolder under a kind bucket may sit on disk as `textures/Walls/…` while the
  // browser path is `Textures/Walls`; match the kind root case-insensitively (never the
  // bare root itself: flat kind-bucket files stay put under a virtual folder).
  const caseTolerant = from.includes('/') && Boolean(CANONICAL_KIND_ROOTS[from.split('/')[0].toLowerCase()]);
  const a = caseTolerant ? canonicalizeContentFolderPath(p) : p;
  const b = caseTolerant ? canonicalizeContentFolderPath(from) : from;
  if (a === b || a.startsWith(`${b}/`)) {
    const rest = p.slice(from.length);
    if (!to) return rest.replace(/^\//, '');
    return `${to}${rest}`;
  }
  return p;
}

/**
 * Merge disk-discovered folders into registry folders list (preserve order hints).
 * @param {string[]} persisted
 * @param {string[]} diskFolders
 * @param {object[]} assets
 */
export function mergeDiskFoldersIntoRegistry(persisted, diskFolders, assets = []) {
  const set = new Set();
  const add = (raw) => {
    const p = canonicalizeContentFolderPath(raw);
    if (!p || isHiddenAssetRelPath(p)) return;
    const parts = p.split('/');
    for (let i = 1; i <= parts.length; i += 1) {
      const part = parts.slice(0, i).join('/');
      if (!isHiddenAssetRelPath(part)) set.add(part);
    }
  };
  for (const f of Array.isArray(persisted) ? persisted : []) add(f);
  for (const f of Array.isArray(diskFolders) ? diskFolders : []) add(f);
  for (const asset of assets || []) {
    add(asset?.folder);
    const fromPath = folderFromAssetPath(asset?.path);
    if (fromPath) add(fromPath);
  }
  const out = [];
  const seen = new Set();
  const push = (raw) => {
    const p = canonicalizeContentFolderPath(raw);
    if (!p || seen.has(p) || !set.has(p)) return;
    seen.add(p);
    out.push(p);
  };
  for (const f of Array.isArray(persisted) ? persisted : []) push(f);
  for (const f of Array.isArray(diskFolders) ? diskFolders : []) push(f);
  for (const p of set) push(p);
  return out;
}

/** True when path is `textures/file.ext` or `Project Content/Textures/file.ext` (flat kind bucket). */
function isFlatKindBucketFilePath(relPath) {
  const p = toPosixRel(relPath);
  const parts = p.split('/');
  if (parts.length === 2) {
    return Boolean(CANONICAL_KIND_ROOTS[parts[0].toLowerCase()]);
  }
  if (parts.length === 3 && CONTENT_ROOTS_LOWER[parts[0].toLowerCase()]) {
    return Boolean(CANONICAL_KIND_ROOTS[parts[1].toLowerCase()]);
  }
  return false;
}

/**
 * Canonicalize asset.folder labels.
 * - Nested on-disk paths win (Characters/Textures/Foo/…).
 * - Flat kind-bucket files keep an explicit nested browser folder (Textures/Walls).
 * - Case-only kind-root mismatches are fixed (textures → Textures).
 */
export function reconcileAssetFoldersFromPaths(assets) {
  return (Array.isArray(assets) ? assets : []).map((asset) => {
    if (!asset || typeof asset !== 'object') return asset;
    const path = toPosixRel(asset.path);
    const fromPath = path && !isHiddenAssetRelPath(path)
      ? folderFromAssetPath(path)
      : '';
    let folder = asset.folder
      ? canonicalizeContentFolderPath(asset.folder)
      : '';
    if (!folder && fromPath) {
      folder = fromPath;
    } else if (folder && fromPath && folder.toLowerCase() === fromPath.toLowerCase()) {
      folder = fromPath;
    } else if (folder && fromPath && path && !isFlatKindBucketFilePath(path)) {
      folder = fromPath;
    }
    if (folder === asset.folder) return asset;
    return { ...asset, folder };
  });
}

/**
 * Drop case-duplicate folders and canonicalize asset.folder labels.
 * Does not rewrite asset.path (disk may stay lowercase on Windows).
 */
export function dedupeCanonicalRegistryFolders(registry) {
  const assets = reconcileAssetFoldersFromPaths(registry?.assets || []);
  const folders = mergeDiskFoldersIntoRegistry(
    registry?.folders || [],
    [],
    assets,
  );
  const folderMeta = {};
  const prevMeta = registry?.folderMeta && typeof registry.folderMeta === 'object'
    ? registry.folderMeta
    : {};
  for (const [key, value] of Object.entries(prevMeta)) {
    const canon = canonicalizeContentFolderPath(key) || key;
    folderMeta[canon] = value;
  }
  return {
    ...registry,
    folders,
    folderMeta,
    assets,
  };
}

/**
 * Build inventory from a recursive dir listing callback result.
 * @param {Array<{ relPath: string, isDirectory: boolean }>} entries
 */
export function inventoryFromDiskEntries(entries) {
  const folders = new Set();
  const files = [];
  for (const entry of entries || []) {
    const rel = toPosixRel(entry.relPath);
    if (!rel || isHiddenAssetRelPath(rel)) continue;
    if (entry.isDirectory) {
      const canon = canonicalizeContentFolderPath(rel);
      folders.add(canon);
      const parts = canon.split('/');
      for (let i = 1; i < parts.length; i += 1) {
        const parent = parts.slice(0, i).join('/');
        if (!isHiddenAssetRelPath(parent)) folders.add(parent);
      }
    } else {
      files.push(rel);
      const parent = folderFromAssetPath(rel);
      if (parent) {
        folders.add(parent);
        const parts = parent.split('/');
        for (let i = 1; i < parts.length; i += 1) {
          folders.add(parts.slice(0, i).join('/'));
        }
      }
    }
  }
  return {
    folders: [...folders].sort((a, b) => a.localeCompare(b)),
    files: files.sort((a, b) => a.localeCompare(b)),
  };
}

/** Join folder + filename into a posix asset path. */
export function assetPathInFolder(folder, fileName) {
  const base = String(fileName || '').replace(/^.*[/\\]/, '');
  const f = normalizeFolderPathLocal(folder);
  if (!f) return base;
  return `${f}/${base}`;
}

/**
 * Level assets for the Content Browser (disk under Project/Engine Content/Levels/).
 * Level JSON remains the same format used by the level file API / player.
 */

import {
  ENGINE_LEVELS_FOLDER,
  LEVELS_FOLDER,
  PROJECT_LEVELS_FOLDER,
  isAbsoluteLevelsRel,
  levelPublicUrl as levelPublicUrlFromRoots,
  preferredLevelsFolderForName,
} from './levelRoots.js';
import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
} from './projectEngineContent.js';

/** Keep literal to avoid circular import with AssetRegistry. */
const KIND_LEVEL = 'level';

export { LEVELS_FOLDER, PROJECT_LEVELS_FOLDER, ENGINE_LEVELS_FOLDER };
export { levelPublicUrlFromRoots as levelPublicUrl };

/**
 * Shipped Academy starter levels (…/Levels/tutorials/…) are loaded by fixed path, so they can
 * never be renamed, deleted or overwritten from the editor.
 * @param {string} relInsideLevels path relative to a Levels/ root (e.g. tutorials/empty.json)
 */
export function isProtectedLevelName(relInsideLevels) {
  const raw = String(relInsideLevels || '').replace(/\\/g, '/').replace(/^\/+/, '');
  // Absolute asset paths: …/Levels/tutorials/…
  const absMatch = raw.match(/(?:^|\/)Levels\/(.+)$/i);
  const inside = absMatch ? absMatch[1] : raw;
  const parts = inside.split('/');
  return parts.length > 1 && parts[0].toLowerCase() === 'tutorials';
}

/**
 * Same folder, new base name: `sub/a.json` with `b` gives `sub/b.json`. Null for an empty name.
 * Folder moves are not a rename: only the last segment changes.
 */
export function renamedLevelFile(relInsideLevels, newBaseName) {
  const base = String(newBaseName || '').trim().replace(/\.json$/i, '');
  if (!base) return null;
  const parts = String(relInsideLevels || '').replace(/\\/g, '/').split('/');
  parts[parts.length - 1] = `${base}.json`;
  return parts.join('/');
}

/** Registry asset id for a level file path relative to Levels/ (or a rooted Levels path). */
export function levelAssetIdFromRel(relInsideLevels) {
  let rel = String(relInsideLevels || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\.json$/i, '');
  const abs = rel.match(/(?:^|\/)Levels\/(.+)$/i);
  if (abs) rel = abs[1];
  const safe = rel.replace(/[^a-zA-Z0-9/_-]+/g, '_').replace(/\//g, '__');
  const base = `level_${safe || 'untitled'}`;
  // Sanitizing is lossy: "a b" / "a_b" and "t/x" / "t__x" would share an id and one level
  // would vanish from the browser. Only those ambiguous names get a stable hash suffix, so
  // every id that was already unambiguous keeps its value.
  const lossy = rel !== rel.replace(/[^a-zA-Z0-9/_-]+/g, '_') || rel.includes('__');
  return lossy ? `${base}_${shortHash(rel)}` : base;
}

/** FNV-1a 32-bit, 6 hex chars. Deterministic id disambiguator (not security). */
function shortHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0').slice(0, 6);
}

/**
 * @param {string} diskRel path relative to public/assets
 */
export function isLevelAssetDiskPath(diskRel) {
  const p = String(diskRel || '').replace(/\\/g, '/');
  if (!p.toLowerCase().endsWith('.json')) return false;
  if (/^(Project|Engine) Content\/Levels\//i.test(p)) return true;
  return /^Levels\//i.test(p);
}

function levelsRootAndInside(diskRel) {
  const p = String(diskRel || '').replace(/\\/g, '/');
  const m = p.match(/^(Project Content|Engine Content)\/Levels\/(.+)$/i);
  if (m) {
    const rootLabel = m[1].toLowerCase().startsWith('engine')
      ? ENGINE_LEVELS_FOLDER
      : PROJECT_LEVELS_FOLDER;
    return { root: rootLabel, inside: m[2] };
  }
  if (/^Levels\//i.test(p)) {
    return { root: 'Levels', inside: p.replace(/^Levels\//i, '') };
  }
  return null;
}

/**
 * Build a registry entry for a level JSON on disk.
 * @param {string} diskRel path relative to public/assets
 */
export function levelRegistryEntryFromDiskPath(diskRel, now = Date.now()) {
  const p = String(diskRel || '').replace(/\\/g, '/');
  if (!isLevelAssetDiskPath(p)) return null;
  const parsed = levelsRootAndInside(p);
  if (!parsed) return null;
  const { root, inside } = parsed;
  const base = inside.split('/').pop() || inside;
  const name = base.replace(/\.json$/i, '') || 'Level';
  const folderParts = inside.split('/');
  folderParts.pop();
  const folder = folderParts.length
    ? `${root}/${folderParts.join('/')}`
    : root;
  const canonPath = root === 'Levels'
    ? `Levels/${inside}`
    : `${root}/${inside}`;
  return {
    id: levelAssetIdFromRel(inside),
    kind: KIND_LEVEL,
    name,
    folder,
    path: canonPath,
    originalName: base,
    tags: ['level', ...(folderParts.length ? ['tutorial'] : [])],
    meta: {
      levelFile: inside,
    },
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Ensure every Levels JSON on disk has a Content Browser registry entry.
 * Removes stale level assets whose files disappeared.
 * @param {object} registry
 * @param {string[]} [diskFiles] paths relative to public/assets
 */
export function ensureLevelAssets(registry, diskFiles = []) {
  const levelFiles = (Array.isArray(diskFiles) ? diskFiles : [])
    .map((f) => String(f || '').replace(/\\/g, '/'))
    .filter((f) => isLevelAssetDiskPath(f) && !/^Levels\//i.test(f));
  const byId = new Map((registry?.assets || []).map((a) => [a.id, a]));
  const keepLevelIds = new Set();
  const now = Date.now();

  for (const diskRel of levelFiles) {
    const entry = levelRegistryEntryFromDiskPath(diskRel, now);
    if (!entry) continue;
    keepLevelIds.add(entry.id);
    const prev = byId.get(entry.id);
    if (prev && prev.kind === KIND_LEVEL) {
      byId.set(entry.id, {
        ...entry,
        name: prev.name || entry.name,
        createdAt: prev.createdAt || entry.createdAt,
        // Keep the stored stamp: re-stamping every sync rewrote registry.json for no reason.
        updatedAt: prev.updatedAt || entry.updatedAt,
        tags: entry.tags,
        meta: { ...entry.meta, ...(prev.meta || {}) },
      });
    } else if (!prev) {
      byId.set(entry.id, entry);
    } else {
      // Prefer disk level entry over a conflicting non-level id.
      byId.set(entry.id, entry);
    }
  }

  for (const [id, entry] of [...byId.entries()]) {
    if (entry?.kind !== KIND_LEVEL) continue;
    if (!keepLevelIds.has(id)) byId.delete(id);
  }

  const folders = new Set(registry?.folders || []);
  folders.add(PROJECT_LEVELS_FOLDER);
  folders.add(ENGINE_LEVELS_FOLDER);
  for (const diskRel of levelFiles) {
    const entry = levelRegistryEntryFromDiskPath(diskRel, now);
    if (entry?.folder) folders.add(entry.folder);
  }

  return {
    ...registry,
    folders: [...folders],
    assets: [...byId.values()],
  };
}

/** @deprecated Prefer levelPublicUrl; kept for callers that imported the old helper shape. */
export function levelRelInsideFromAssetPath(diskRel) {
  const parsed = levelsRootAndInside(diskRel);
  return parsed?.inside || '';
}

export function defaultLevelsFolderForNewLevel(name = '') {
  return preferredLevelsFolderForName(name) || LEVELS_FOLDER;
}

export {
  PROJECT_CONTENT_ROOT,
  ENGINE_CONTENT_ROOT,
  isAbsoluteLevelsRel,
};

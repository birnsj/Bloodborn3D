// Project Art Library storage: roots, library JSON load/save/migrate, ids and safe path helpers.
// Split out of projectArtApi.js; behaviour unchanged.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import {
  DEFAULT_FOLDER_TREE,
  PROJECT_ART_SCHEMA_VERSION,
  createEmptyLibrary,
  migrateConceptLibraryToProjectArt,
  normalizeLibrary,
  toPosixPath,
} from '../src/editor/projectArt/schema.js';
import { defaultStagingRoot } from '../src/dev/openart/openArtCli.js';
import { atomicWriteJson, createAsyncMutex, resolveContainedPath } from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const PROJECT_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_ART_ROOT = path.join(PROJECT_ROOT, 'project-art');

export let ART_ROOT = DEFAULT_ART_ROOT;

export let META_DIR = path.join(ART_ROOT, '.bb-art');

export let LIBRARY_JSON = path.join(META_DIR, 'library.json');

export let THUMBS_DIR = path.join(META_DIR, 'thumbs');

export const CONCEPT_LIBRARY_ROOT = path.join(PROJECT_ROOT, 'concept-library');

export const CONCEPT_LIBRARY_JSON = path.join(CONCEPT_LIBRARY_ROOT, 'library.json');

export const STAGING_ROOT = defaultStagingRoot(PROJECT_ROOT);

export const withLibraryLock = createAsyncMutex();

export const BB_ART_SEGMENT = '.bb-art';

/** Point Project Art at a project-art directory (active project or default). */
export function setActiveProjectArtDir(artDir) {
  ART_ROOT = path.resolve(artDir);
  META_DIR = path.join(ART_ROOT, '.bb-art');
  LIBRARY_JSON = path.join(META_DIR, 'library.json');
  THUMBS_DIR = path.join(META_DIR, 'thumbs');
}

export function getActiveProjectArtDir() {
  return ART_ROOT;
}

/** Test-only: restore the repo project-art root. */
export function __testResetProjectArtRoot() {
  setActiveProjectArtDir(DEFAULT_ART_ROOT);
}

export async function ensureRoot() {
  await fs.mkdir(ART_ROOT, { recursive: true });
  await fs.mkdir(META_DIR, { recursive: true });
  await fs.mkdir(THUMBS_DIR, { recursive: true });
  for (const rel of DEFAULT_FOLDER_TREE) {
    await fs.mkdir(path.join(ART_ROOT, ...rel.split('/')), { recursive: true });
  }
}

export async function loadLibrary() {
  await ensureRoot();
  try {
    const raw = JSON.parse(await fs.readFile(LIBRARY_JSON, 'utf8'));
    const library = normalizeLibrary(raw);
    if (isLibraryEmpty(library)) {
      const migrated = await tryMigrateFromConceptLibrary(library);
      if (migrated) return migrated;
    }
    return library;
  } catch (err) {
    if (err.code === 'ENOENT') {
      const empty = createEmptyLibrary();
      const migrated = await tryMigrateFromConceptLibrary(empty);
      if (migrated) return migrated;
      await saveLibraryUnlocked(empty);
      return empty;
    }
    throw err;
  }
}

function isLibraryEmpty(library) {
  return !library.items.length
    && !library.prompts.length
    && !library.collections.length
    && !library.referenceSets.length
    && !library.migratedFrom;
}

async function tryMigrateFromConceptLibrary(current) {
  let conceptRaw;
  try {
    conceptRaw = JSON.parse(await fs.readFile(CONCEPT_LIBRARY_JSON, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  const hasContent = Array.isArray(conceptRaw?.areas) && conceptRaw.areas.length > 0
    && Array.isArray(conceptRaw?.concepts) && conceptRaw.concepts.length > 0;
  if (!hasContent) return null;

  const { library, fileCopies } = migrateConceptLibraryToProjectArt(conceptRaw);
  for (const copy of fileCopies) {
    try {
      const src = resolveContainedPath(CONCEPT_LIBRARY_ROOT, copy.sourceRelative);
      const dest = resolveUserPath(copy.destRelative, { allowBbArt: false });
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.copyFile(src, dest);
    } catch {
      // Missing source image — keep metadata item; skip file.
    }
  }
  const saved = await saveLibraryUnlocked(library);
  return saved || current;
}

async function saveLibraryUnlocked(library) {
  const normalized = normalizeLibrary(library);
  normalized.schemaVersion = PROJECT_ART_SCHEMA_VERSION;
  normalized.updatedAt = new Date().toISOString();
  await fs.mkdir(META_DIR, { recursive: true });
  await atomicWriteJson(LIBRARY_JSON, normalized);
  return normalized;
}

export async function saveLibrary(library) {
  return saveLibraryUnlocked(library);
}

export function newId(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`;
}

export function fail(code, message, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  throw err;
}

/**
 * Resolve a user-facing path under project-art/. Rejects traversal and .bb-art writes
 * unless allowBbArt is set for internal reads.
 */
export function resolveUserPath(relPath, { allowBbArt = false } = {}) {
  const cleaned = toPosixPath(relPath);
  if (!cleaned) {
    return ART_ROOT;
  }
  if (cleaned.includes('..')) fail('PATH_TRAVERSAL', 'Path traversal rejected');
  const segments = cleaned.split('/').filter(Boolean);
  if (!allowBbArt && segments[0] === BB_ART_SEGMENT) {
    fail('INVALID', 'Cannot access .bb-art via user folder operations');
  }
  const abs = resolveContainedPath(ART_ROOT, cleaned);
  return abs;
}

export function relativeFromArt(absPath) {
  return toPosixPath(path.relative(ART_ROOT, absPath));
}

export async function uniqueFileName(dirAbs, fileName) {
  const ext = path.extname(fileName);
  const stem = path.basename(fileName, ext);
  let candidate = fileName;
  let i = 1;
  while (true) {
    try {
      await fs.access(path.join(dirAbs, candidate));
      candidate = `${stem}_${i}${ext}`;
      i += 1;
    } catch {
      return candidate;
    }
  }
}

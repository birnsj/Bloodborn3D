import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLevelGeometry, validateLevelData } from '../src/serialization/LevelDeserializer.js';
import { isProtectedLevelName, renamedLevelFile } from '../src/assets/levelAssets.js';
import {
  ENGINE_LEVELS_FOLDER,
  LEVEL_SEARCH_FOLDERS,
  PROJECT_LEVELS_FOLDER,
  isAbsoluteLevelsRel,
  levelDiskPathCandidates,
  preferredLevelsFolderForName,
} from '../src/assets/levelRoots.js';
import { GAME_SETTINGS_REL } from '../src/core/gameSettings.js';
import { retargetStartingMap } from './gameSettingsLevelRefs.js';
import { moveLevelChecklist, removeLevelChecklist } from './levelChecklistFile.js';
import { pickOpenFileDialog, pickSaveFileDialog } from './pickNativeFile.js';
import {
  atomicWriteFile,
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEFAULT_ASSETS_DIR = path.join(PROJECT_ROOT, 'public', 'assets');
let ASSETS_DIR = DEFAULT_ASSETS_DIR;
let PRODUCTION_WRITE_LEVELS_DIR = path.join(ASSETS_DIR, ...PROJECT_LEVELS_FOLDER.split('/'));
/** When set (tests), all level ops use this single directory instead of multi-root search. */
let OVERRIDE_LEVELS_DIR = null;
let TEST_SETTINGS_FILE = null;

/**
 * Game Settings file whose Starting Map follows a renamed/deleted level. Under the test override the
 * shipped file is never touched: tests must pass their own `settingsFile`.
 */
function startingMapSettingsFile() {
  if (OVERRIDE_LEVELS_DIR) return TEST_SETTINGS_FILE;
  return path.join(ASSETS_DIR, GAME_SETTINGS_REL);
}

/** Best effort: the file operation already happened, so a settings problem must not fail it. */
async function followStartingMap(fromLevel, toLevel) {
  const file = startingMapSettingsFile();
  if (!file) return;
  try {
    await retargetStartingMap(file, fromLevel, toLevel);
  } catch {
    /* leave the settings alone; Find References / the dependency report will show the dangling link */
  }
}

/** Point level search/write at an assets root (active project). Clears test override. */
export function setLevelsAssetsRoot(assetsDir) {
  ASSETS_DIR = path.resolve(assetsDir);
  PRODUCTION_WRITE_LEVELS_DIR = path.join(ASSETS_DIR, ...PROJECT_LEVELS_FOLDER.split('/'));
  OVERRIDE_LEVELS_DIR = null;
}

/** Test-only: point the level API at a temp directory (never the shipped Levels folders). */
export function __testSetLevelsDir(dir, { settingsFile = null } = {}) {
  TEST_SETTINGS_FILE = settingsFile ? path.resolve(settingsFile) : null;
  if (dir == null) {
    OVERRIDE_LEVELS_DIR = null;
    return;
  }
  const next = path.resolve(dir);
  if (next === path.resolve(path.join(DEFAULT_ASSETS_DIR, ...PROJECT_LEVELS_FOLDER.split('/')))
    || next === path.resolve(path.join(DEFAULT_ASSETS_DIR, 'Levels'))
    || next === path.resolve(path.join(DEFAULT_ASSETS_DIR, ...ENGINE_LEVELS_FOLDER.split('/')))) {
    throw new Error('Refusing to redirect level root onto production Levels folders');
  }
  OVERRIDE_LEVELS_DIR = next;
}

/** Levels can be larger than typical editor JSON; keep well under memory DoS. */
export const LEVEL_JSON_BODY_LIMIT = Math.max(DEFAULT_JSON_BODY_LIMIT, 8 * 1024 * 1024);

/**
 * Development-only Vite middleware for reading/writing level JSON under
 * Project Content/Levels and Engine Content/Levels.
 * Rejects path traversal and non-.json writes. Not available in production builds.
 * Writes are validated + atomic (temp file then rename) — Phase 2F.7E / C6.
 * Localhost-only + body size limit — C6 foundation API safety.
 */
export function levelFileApiPlugin() {
  return {
    name: 'bloodbound-level-file-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/levels', async (req, res, _next) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Level API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method === 'GET') {
            await handleListOrRead(req, res);
            return;
          }
          if (req.method === 'POST') {
            await handleNativePick(req, res);
            return;
          }
          if (req.method === 'PUT') {
            await handleWrite(req, res);
            return;
          }
          if (req.method === 'PATCH') {
            await handleRename(req, res);
            return;
          }
          if (req.method === 'DELETE') {
            await handleDelete(req, res);
            return;
          }
          sendJson(res, 405, { error: 'Method not allowed' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, {
              ok: false,
              error: String(err.message || err),
              code: 'BODY_TOO_LARGE',
            });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, {
              ok: false,
              error: 'Invalid JSON body',
              code: 'INVALID_JSON',
            });
            return;
          }
          const invalid = err?.name === 'LevelGeometryValidationError'
            || err?.name === 'LevelValidationError';
          sendJson(res, invalid ? 422 : 500, {
            error: String(err.message || err),
            ...(invalid && err.diagnostics ? { diagnostics: err.diagnostics } : {}),
          });
        }
      });
    },
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function levelsWriteDir() {
  return OVERRIDE_LEVELS_DIR || PRODUCTION_WRITE_LEVELS_DIR;
}

/**
 * Map an absolute level file path to the short/rooted name the editor API uses.
 * @param {string} absPath
 * @returns {string|null}
 */
export function levelNameFromAbsolutePath(absPath) {
  const abs = path.resolve(String(absPath || ''));
  if (!abs.toLowerCase().endsWith('.json')) return null;

  if (OVERRIDE_LEVELS_DIR) {
    const rel = path.relative(OVERRIDE_LEVELS_DIR, abs);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return rel.replace(/\\/g, '/');
  }

  const root = path.resolve(ASSETS_DIR);
  const relFromAssets = path.relative(root, abs).replace(/\\/g, '/');
  if (!relFromAssets || relFromAssets.startsWith('..') || path.isAbsolute(relFromAssets)) {
    return null;
  }
  for (const folder of LEVEL_SEARCH_FOLDERS) {
    const prefix = `${folder}/`;
    if (relFromAssets.toLowerCase().startsWith(prefix.toLowerCase())) {
      return relFromAssets.slice(prefix.length);
    }
  }
  return null;
}

function sameDiskPath(a, b) {
  const left = path.resolve(String(a || ''));
  const right = path.resolve(String(b || ''));
  return process.platform === 'win32'
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

/**
 * The editor loads and saves levels by short name, and the server then chooses the Levels
 * folder itself (existing file first, else Engine/Project by name). An Explorer choice is only
 * safe when that resolution lands on the exact file the user picked; otherwise a save would
 * silently go to another folder (or overwrite a different same-named level).
 * @returns {Promise<string|null>} an error message when the choice would resolve elsewhere
 */
export async function levelPickMismatch(name, chosenAbsPath) {
  let resolved;
  try {
    resolved = await resolveExistingLevelPath(name);
  } catch {
    return 'That level name is not valid.';
  }
  if (sameDiskPath(resolved, chosenAbsPath)) return null;
  const base = OVERRIDE_LEVELS_DIR || ASSETS_DIR;
  const where = path.relative(base, path.dirname(resolved)).replace(/\\/g, '/') || '.';
  return `A level named “${name}” is stored in ${where}, not in the folder you chose. `
    + `Pick that folder, or use a different file name.`;
}

async function handleNativePick(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const action = url.searchParams.get('action') || '';
  const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
  const writeDir = levelsWriteDir();
  await fs.mkdir(writeDir, { recursive: true });

  if (action === 'pick-open') {
    const chosen = await pickOpenFileDialog({
      title: body?.title || 'Open Level',
      initialDir: body?.initialDir || writeDir,
      filter: 'Level JSON (*.json)|*.json|All files (*.*)|*.*',
    });
    if (!chosen) {
      sendJson(res, 200, { ok: true, cancelled: true, name: null, path: null });
      return;
    }
    const name = levelNameFromAbsolutePath(chosen);
    if (!name) {
      sendJson(res, 400, {
        ok: false,
        error: 'Choose a .json level inside this project’s Levels folders (Project Content/Levels or Engine Content/Levels).',
        code: 'LEVEL_OUTSIDE_PROJECT',
      });
      return;
    }
    const mismatch = await levelPickMismatch(name, chosen);
    if (mismatch) {
      sendJson(res, 400, { ok: false, error: mismatch, code: 'LEVEL_LOCATION_MISMATCH' });
      return;
    }
    sendJson(res, 200, { ok: true, cancelled: false, name, path: chosen });
    return;
  }

  if (action === 'pick-save') {
    const suggested = String(body?.fileName || 'untitled.json').trim() || 'untitled.json';
    const chosen = await pickSaveFileDialog({
      title: body?.title || 'Save Level As',
      initialDir: body?.initialDir || writeDir,
      fileName: suggested.toLowerCase().endsWith('.json') ? suggested : `${suggested}.json`,
      filter: 'Level JSON (*.json)|*.json|All files (*.*)|*.*',
    });
    if (!chosen) {
      sendJson(res, 200, { ok: true, cancelled: true, name: null, path: null });
      return;
    }
    let target = chosen;
    if (!target.toLowerCase().endsWith('.json')) target = `${target}.json`;
    const name = levelNameFromAbsolutePath(target);
    if (!name) {
      sendJson(res, 400, {
        ok: false,
        error: 'Save the level inside this project’s Project Content/Levels (or Engine Content/Levels) folder.',
        code: 'LEVEL_OUTSIDE_PROJECT',
      });
      return;
    }
    const mismatch = await levelPickMismatch(name, target);
    if (mismatch) {
      sendJson(res, 400, { ok: false, error: mismatch, code: 'LEVEL_LOCATION_MISMATCH' });
      return;
    }
    sendJson(res, 200, { ok: true, cancelled: false, name, path: target });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Unknown action', code: 'UNKNOWN_ACTION' });
}

/** One path segment of a level file name: no dots-only, no separators, no trailing dot/space. */
const LEVEL_SEGMENT_RE = /^[\w][\w .+-]*$/;

function assertValidLevelRel(filename) {
  if (!filename || typeof filename !== 'string') {
    throw new Error('Missing filename');
  }
  const segments = filename.split('/');
  const last = segments[segments.length - 1] || '';
  const ok = filename.toLowerCase().endsWith('.json')
    && !filename.includes('\\')
    && !filename.includes('..')
    && segments.every((s) => LEVEL_SEGMENT_RE.test(s) && !/[. ]$/.test(s.replace(/\.json$/i, '')))
    && last.length > '.json'.length;
  if (!ok) {
    throw new Error('Invalid level filename');
  }
}

/**
 * Level names are short (`test-room.json`, `tutorials/empty.json`) or rooted under assets
 * (`Project Content/Levels/…`). Short names resolve across Project/Engine/legacy Levels roots.
 */
export function resolveSafeLevelPath(filename) {
  assertValidLevelRel(filename);

  if (OVERRIDE_LEVELS_DIR) {
    // Test mode: names are relative to the override directory (legacy single-root contract).
    const short = isAbsoluteLevelsRel(filename)
      ? filename.replace(/^(?:Project|Engine) Content\/Levels\//i, '').replace(/^Levels\//i, '')
      : filename;
    return resolveContainedPath(OVERRIDE_LEVELS_DIR, short);
  }

  const candidates = levelDiskPathCandidates(filename);
  // Resolve without requiring existence — write creates parents. Use preferred candidate.
  const preferredRel = candidates[0];
  return resolveContainedPath(ASSETS_DIR, preferredRel);
}

/** Resolve to an existing file when possible (read/rename/delete). */
export async function resolveExistingLevelPath(filename) {
  assertValidLevelRel(filename);
  if (OVERRIDE_LEVELS_DIR) {
    const short = isAbsoluteLevelsRel(filename)
      ? filename.replace(/^(?:Project|Engine) Content\/Levels\//i, '').replace(/^Levels\//i, '')
      : filename;
    return resolveContainedPath(OVERRIDE_LEVELS_DIR, short);
  }
  for (const rel of levelDiskPathCandidates(filename)) {
    const abs = resolveContainedPath(ASSETS_DIR, rel);
    if (await pathExists(abs)) return abs;
  }
  return resolveContainedPath(ASSETS_DIR, levelDiskPathCandidates(filename)[0]);
}

async function listLevelFiles(dir, prefix = '') {
  const out = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...await listLevelFiles(path.join(dir, entry.name), rel));
    else if (entry.isFile() && entry.name.endsWith('.json')) out.push(rel);
  }
  return out;
}

async function handleListOrRead(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const name = url.searchParams.get('name');

  if (OVERRIDE_LEVELS_DIR) {
    await fs.mkdir(OVERRIDE_LEVELS_DIR, { recursive: true });
  } else {
    await fs.mkdir(PRODUCTION_WRITE_LEVELS_DIR, { recursive: true });
  }

  if (!name) {
    // Default stays top-level only (File ▸ Open); ?recursive=1 includes Levels/tutorials/….
    const recursive = url.searchParams.get('recursive') === '1';
    if (OVERRIDE_LEVELS_DIR) {
      const levels = recursive
        ? (await listLevelFiles(OVERRIDE_LEVELS_DIR)).sort()
        : (await fs.readdir(OVERRIDE_LEVELS_DIR)).filter((f) => f.endsWith('.json'));
      sendJson(res, 200, { levels });
      return;
    }
    const seen = new Set();
    const levels = [];
    for (const folder of LEVEL_SEARCH_FOLDERS) {
      const dir = path.join(ASSETS_DIR, ...folder.split('/'));
      let files = [];
      try {
        files = recursive
          ? await listLevelFiles(dir)
          : (await fs.readdir(dir)).filter((f) => f.endsWith('.json'));
      } catch {
        files = [];
      }
      for (const f of files) {
        if (seen.has(f)) continue;
        seen.add(f);
        levels.push(f);
      }
    }
    levels.sort();
    sendJson(res, 200, { levels });
    return;
  }

  const filePath = await resolveExistingLevelPath(name);
  const data = await fs.readFile(filePath, 'utf8');
  JSON.parse(data);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(data);
}

async function pathExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/** Rename inside the same folder. Moving between folders is deliberately not offered. */
async function handleRename(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const name = url.searchParams.get('name');
  const fromPath = await resolveExistingLevelPath(name);
  if (isProtectedLevelName(name)) {
    sendJson(res, 403, { ok: false, error: 'Academy starter levels cannot be renamed', code: 'PROTECTED_LEVEL' });
    return;
  }
  const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
  const to = renamedLevelFile(name, body?.to);
  if (!to || String(body.to).includes('/') || String(body.to).includes('\\')) {
    sendJson(res, 400, { ok: false, error: 'Enter a file name only (no folders)', code: 'INVALID_NAME' });
    return;
  }
  // Keep rename in the same Levels root as the source file.
  let toPath;
  if (OVERRIDE_LEVELS_DIR) {
    toPath = resolveSafeLevelPath(to);
  } else {
    const fromRel = path.relative(ASSETS_DIR, fromPath).replace(/\\/g, '/');
    const root = preferredLevelsFolderForName(fromRel.includes('/Levels/')
      ? fromRel.split('/Levels/').pop()
      : name);
    // If source lived under a specific root, stay there.
    const matchedRoot = LEVEL_SEARCH_FOLDERS.find((f) => fromRel.startsWith(`${f}/`)) || root;
    const inside = to.replace(/^(?:Project|Engine) Content\/Levels\//i, '').replace(/^Levels\//i, '');
    toPath = resolveContainedPath(ASSETS_DIR, `${matchedRoot}/${inside}`);
  }
  if (!(await pathExists(fromPath))) {
    sendJson(res, 404, { ok: false, error: `Level not found: ${name}`, code: 'NOT_FOUND' });
    return;
  }
  // A case-only rename points at the same file on case-insensitive disks; that is allowed.
  const sameFile = fromPath.toLowerCase() === toPath.toLowerCase();
  if (!sameFile && (await pathExists(toPath))) {
    sendJson(res, 409, { ok: false, error: `A level named ${to} already exists`, code: 'EXISTS' });
    return;
  }
  await fs.rename(fromPath, toPath);
  await moveLevelChecklist(fromPath, toPath);
  await followStartingMap(name, to);
  sendJson(res, 200, { ok: true, name: to });
}

async function handleDelete(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const name = url.searchParams.get('name');
  const filePath = await resolveExistingLevelPath(name);
  if (isProtectedLevelName(name)) {
    sendJson(res, 403, { ok: false, error: 'Academy starter levels cannot be deleted', code: 'PROTECTED_LEVEL' });
    return;
  }
  if (!(await pathExists(filePath))) {
    sendJson(res, 404, { ok: false, error: `Level not found: ${name}`, code: 'NOT_FOUND' });
    return;
  }
  await fs.unlink(filePath);
  await removeLevelChecklist(filePath);
  await followStartingMap(name, null);
  sendJson(res, 200, { ok: true, name });
}

// Writes to Levels/tutorials stay allowed on purpose: that is how starters are authored.
// Only rename/delete (Content Browser actions) are blocked for them.
async function handleWrite(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const name = url.searchParams.get('name');
  // Read the body before any awaits that could miss the request's data/end events.
  const body = await readBodyLimited(req, LEVEL_JSON_BODY_LIMIT);

  // Prefer overwriting an existing file in whichever root it already lives.
  let filePath;
  if (OVERRIDE_LEVELS_DIR) {
    filePath = resolveSafeLevelPath(name);
  } else {
    const existing = await resolveExistingLevelPath(name);
    if (await pathExists(existing)) {
      filePath = existing;
    } else {
      const preferred = preferredLevelsFolderForName(name);
      const inside = String(name)
        .replace(/\\/g, '/')
        .replace(/^(?:Project|Engine) Content\/Levels\//i, '')
        .replace(/^Levels\//i, '');
      const withExt = inside.toLowerCase().endsWith('.json') ? inside : `${inside}.json`;
      assertValidLevelRel(withExt);
      filePath = resolveContainedPath(ASSETS_DIR, `${preferred}/${withExt}`);
    }
  }

  const parsed = JSON.parse(body);
  // Reject malformed levels before touching disk (same rules as editor load).
  validateLevelData(parsed);
  // Geometry payloads + solid limit (Phase 2G D2/D3): refuse to persist a level
  // that would load back rejected or with cutters silently omitted.
  assertLevelGeometry(parsed);

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const payload = `${JSON.stringify(parsed, null, 2)}\n`;
  await atomicWriteFile(filePath, payload, 'utf8');

  sendJson(res, 200, { ok: true, name });
}

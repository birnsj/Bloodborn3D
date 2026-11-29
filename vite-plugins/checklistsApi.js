/**
 * Dev-only localhost API for editor project + per-level checklists.
 *
 * Split files under `.editor-local/` (never level JSON):
 *   checklists.json         — panel prefs (visible, size)
 *   project-checklist.json  — Project tab (this workspace)
 *   level-checklists.json   — Level tab keyed by level filename
 *
 * Legacy monolith `checklists.json` (with project/byLevel) is migrated on read.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  atomicWriteJson,
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LOCAL_DIR = path.join(PROJECT_ROOT, '.editor-local');
const PREFS_FILE = path.join(LOCAL_DIR, 'checklists.json');
const PROJECT_FILE = path.join(LOCAL_DIR, 'project-checklist.json');
const LEVEL_FILE = path.join(LOCAL_DIR, 'level-checklists.json');

const EMPTY_DOC = {
  schemaVersion: 2,
  visible: false,
  w: 280,
  h: 360,
  project: [],
  byLevel: {},
};

export function checklistsApiPlugin() {
  return {
    name: 'bloodbound-checklists-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/checklists', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Checklists API is restricted to localhost',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method === 'GET') {
            const doc = await readDoc();
            sendJson(res, 200, { ok: true, doc });
            return;
          }
          if (req.method === 'PUT') {
            const body = await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
            const parsed = JSON.parse(body);
            const doc = normalizeDoc(parsed);
            await writeSplitFiles(doc);
            sendJson(res, 200, { ok: true, doc });
            return;
          }
          sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          sendJson(res, 500, { ok: false, error: String(err.message || err) });
        }
      });
    },
  };
}

async function readJsonIfExists(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

async function readDoc() {
  const prefsRaw = await readJsonIfExists(PREFS_FILE);
  const projectRaw = await readJsonIfExists(PROJECT_FILE);
  const levelRaw = await readJsonIfExists(LEVEL_FILE);

  const prefsIsMonolith = Boolean(
    prefsRaw
    && (Array.isArray(prefsRaw.project) || (prefsRaw.byLevel && typeof prefsRaw.byLevel === 'object')),
  );

  // Split files present → assemble. Else migrate legacy monolith in checklists.json.
  if (projectRaw || levelRaw || (prefsRaw && !prefsIsMonolith)) {
    const doc = assembleFromParts({
      prefs: prefsRaw || {},
      projectFile: projectRaw || {},
      levelFile: levelRaw || {},
      legacy: prefsIsMonolith ? prefsRaw : null,
    });
    // Persist split form once so git tracks the new files.
    if (prefsIsMonolith || !projectRaw || !levelRaw) {
      await writeSplitFiles(doc);
    }
    return doc;
  }

  if (prefsIsMonolith) {
    const doc = normalizeDoc(prefsRaw);
    await writeSplitFiles(doc);
    return doc;
  }

  return { ...EMPTY_DOC, project: [], byLevel: {} };
}

async function writeSplitFiles(doc) {
  const normalized = normalizeDoc(doc);
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await atomicWriteJson(PREFS_FILE, {
    schemaVersion: 2,
    visible: normalized.visible,
    w: normalized.w,
    h: normalized.h,
  });
  await atomicWriteJson(PROJECT_FILE, {
    schemaVersion: 1,
    items: normalized.project,
  });
  await atomicWriteJson(LEVEL_FILE, {
    schemaVersion: 1,
    byLevel: normalized.byLevel,
  });
}

function assembleFromParts({ prefs, projectFile, levelFile, legacy }) {
  const fromLegacy = legacy && typeof legacy === 'object' ? legacy : null;
  const project = Array.isArray(projectFile?.items)
    ? projectFile.items
    : (Array.isArray(prefs?.project) ? prefs.project : (fromLegacy?.project || []));

  let byLevel = {};
  if (levelFile?.byLevel && typeof levelFile.byLevel === 'object') {
    byLevel = levelFile.byLevel;
  } else if (prefs?.byLevel && typeof prefs.byLevel === 'object') {
    byLevel = prefs.byLevel;
  } else if (fromLegacy?.byLevel && typeof fromLegacy.byLevel === 'object') {
    byLevel = fromLegacy.byLevel;
  }

  return normalizeDoc({
    visible: prefs?.visible ?? fromLegacy?.visible,
    w: prefs?.w ?? fromLegacy?.w,
    h: prefs?.h ?? fromLegacy?.h,
    scale: prefs?.scale ?? fromLegacy?.scale,
    project,
    byLevel,
  });
}

function normalizeLevelKey(levelName) {
  let name = String(levelName || '').trim();
  if (!name) name = 'untitled.json';
  name = name.split(/[/\\]/).pop() || 'untitled.json';
  if (!/\.json$/i.test(name)) name = `${name}.json`;
  return name;
}

function normalizeDoc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const byLevel = {};
  const incoming = src.byLevel && typeof src.byLevel === 'object' ? src.byLevel : {};
  for (const [key, list] of Object.entries(incoming)) {
    if (typeof key !== 'string' || !key) continue;
    if (!Array.isArray(list)) continue;
    const levelKey = normalizeLevelKey(key);
    byLevel[levelKey] = Array.isArray(byLevel[levelKey])
      ? [...byLevel[levelKey], ...list]
      : list;
  }
  const clamp = (n, min, max, fallback) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, Math.round(v)));
  };
  const hasW = Number.isFinite(Number(src.w));
  const hasH = Number.isFinite(Number(src.h));
  let w = hasW ? clamp(src.w, 200, 640, 280) : 280;
  let h = hasH ? clamp(src.h, 180, 720, 360) : 360;
  if (!hasW || !hasH) {
    const scaleN = Number(src.scale);
    if (Number.isFinite(scaleN) && scaleN > 0) {
      if (!hasW) w = clamp(268 * scaleN, 200, 640, 280);
      if (!hasH) h = clamp(320 * scaleN, 180, 720, 360);
    }
  }
  return {
    schemaVersion: 2,
    visible: src.visible === true,
    w,
    h,
    project: Array.isArray(src.project) ? src.project : [],
    byLevel,
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

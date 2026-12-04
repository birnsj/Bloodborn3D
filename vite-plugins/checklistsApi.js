/**
 * Dev-only localhost API for editor checklists.
 *
 * Workspace (under `.editor-local/`, never level data):
 *   /api/checklists         — GET/PUT the doc with the files below
 *   checklists.json         — panel prefs (visible, size)
 *   project-checklist.json  — Project tab (this workspace, git-tracked)
 *
 * Per level (next to the level JSON, see levelChecklistFile.js):
 *   /api/level-checklist?level=<name>.json — GET/PUT `Levels/<name>.checklist`
 *
 * Legacy monolith `checklists.json` (with project/byLevel) is migrated on read; its
 * byLevel entries are dropped (they were moved into the levels by hand).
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
import { resolveSafeLevelPath } from './levelFileApi.js';
import {
  readLevelChecklist,
  sidecarPathForLevel,
  writeLevelChecklist,
} from './levelChecklistFile.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LOCAL_DIR = path.join(PROJECT_ROOT, '.editor-local');
const PREFS_FILE = path.join(LOCAL_DIR, 'checklists.json');
const PROJECT_FILE = path.join(LOCAL_DIR, 'project-checklist.json');

const EMPTY_DOC = {
  schemaVersion: 2,
  visible: false,
  w: 280,
  h: 360,
  project: [],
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

      // Level tasks: sidecar `Levels/<name>.checklist`, one per level (see levelChecklistFile.js).
      server.middlewares.use('/api/level-checklist', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Checklists API is restricted to localhost',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          const url = new URL(req.url || '/', 'http://localhost');
          let sidecarPath;
          try {
            sidecarPath = sidecarPathForLevel(resolveSafeLevelPath(url.searchParams.get('level')));
          } catch {
            sendJson(res, 400, { ok: false, error: 'Invalid level name', code: 'INVALID_LEVEL' });
            return;
          }
          if (req.method === 'GET') {
            const items = await readLevelChecklist(sidecarPath);
            sendJson(res, 200, { ok: true, items });
            return;
          }
          if (req.method === 'PUT') {
            const body = await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
            const parsed = JSON.parse(body);
            const items = await writeLevelChecklist(sidecarPath, parsed?.items);
            sendJson(res, 200, { ok: true, items });
            return;
          }
          sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        } catch (err) {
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

  const prefsIsMonolith = Boolean(
    prefsRaw && Array.isArray(prefsRaw.project),
  );

  // Split file present → assemble. Else migrate legacy monolith in checklists.json.
  if (projectRaw || (prefsRaw && !prefsIsMonolith)) {
    const doc = assembleFromParts({
      prefs: prefsRaw || {},
      projectFile: projectRaw || {},
      legacy: prefsIsMonolith ? prefsRaw : null,
    });
    // Persist split form once so git tracks the new files.
    if (prefsIsMonolith || !projectRaw) {
      await writeSplitFiles(doc);
    }
    return doc;
  }

  if (prefsIsMonolith) {
    const doc = normalizeDoc(prefsRaw);
    await writeSplitFiles(doc);
    return doc;
  }

  return { ...EMPTY_DOC, project: [] };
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
}

function assembleFromParts({ prefs, projectFile, legacy }) {
  const fromLegacy = legacy && typeof legacy === 'object' ? legacy : null;
  const project = Array.isArray(projectFile?.items)
    ? projectFile.items
    : (Array.isArray(prefs?.project) ? prefs.project : (fromLegacy?.project || []));

  return normalizeDoc({
    visible: prefs?.visible ?? fromLegacy?.visible,
    w: prefs?.w ?? fromLegacy?.w,
    h: prefs?.h ?? fromLegacy?.h,
    scale: prefs?.scale ?? fromLegacy?.scale,
    project,
  });
}

function normalizeDoc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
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
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

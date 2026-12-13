/**
 * Dev API for project game settings (`game-settings.json` under the active assets root).
 * Localhost-only writes. The standalone player reads the same file via `/assets/…`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_REL,
  mergeGameSettings,
  normalizeGameSettings,
  normalizeStartingMapRef,
} from '../src/core/gameSettings.js';
import { normalizeRenderQualityId } from '../src/core/renderQuality.js';
import { getAssetsDir } from './projectWorkspace.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  atomicWriteJson,
  isLocalDevHost,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function settingsPath() {
  return resolveContainedPath(getAssetsDir(), GAME_SETTINGS_REL);
}

async function readSettingsFromDisk() {
  const file = settingsPath();
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8'));
    return normalizeGameSettings(raw);
  } catch (err) {
    if (err?.code === 'ENOENT') return { ...DEFAULT_GAME_SETTINGS };
    throw err;
  }
}

async function writeSettingsToDisk(settings) {
  const file = settingsPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const normalized = normalizeGameSettings(settings);
  await atomicWriteJson(file, normalized);
  return normalized;
}

export function gameSettingsApiPlugin() {
  return {
    name: 'bloodbound-game-settings-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/game-settings', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Game settings API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          if (req.method === 'GET') {
            const settings = await readSettingsFromDisk();
            sendJson(res, 200, { ok: true, settings });
            return;
          }

          if (req.method === 'POST') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const patch = body?.settings && typeof body.settings === 'object'
              ? body.settings
              : body;
            if (patch && 'startingMap' in patch) {
              const ref = normalizeStartingMapRef(patch.startingMap);
              // Allow clearing with null / "".
              if (patch.startingMap != null && String(patch.startingMap).trim() && !ref) {
                sendJson(res, 400, {
                  ok: false,
                  error: 'Starting Map must be a level file name (for example test-room.json)',
                  code: 'INVALID_STARTING_MAP',
                });
                return;
              }
            }
            if (patch && 'defaultQuality' in patch) {
              const q = patch.defaultQuality;
              // Allow clearing with null / "".
              if (q != null && String(q).trim() && !normalizeRenderQualityId(q)) {
                sendJson(res, 400, {
                  ok: false,
                  error: 'Default Quality must be low, medium, high or ultra',
                  code: 'INVALID_DEFAULT_QUALITY',
                });
                return;
              }
            }
            const current = await readSettingsFromDisk();
            const next = await writeSettingsToDisk(mergeGameSettings(current, patch));
            sendJson(res, 200, { ok: true, settings: next });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          sendJson(res, 500, {
            ok: false,
            error: String(err?.message || err),
            code: err?.code || 'GAME_SETTINGS_ERROR',
          });
        }
      });
    },
  };
}

/** Test helpers */
export async function __testReadGameSettings() {
  return readSettingsFromDisk();
}

export async function __testWriteGameSettings(settings) {
  return writeSettingsToDisk(settings);
}

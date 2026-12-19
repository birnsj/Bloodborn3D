import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLevelGeometry, deserializeLevel, validateLevelData } from '../src/serialization/LevelDeserializer.js';
import { findSkyboxActor } from '../src/rules/skyboxActorRule.js';
import { normalizeSkySceneLevel } from '../src/skybox/SkyboxDefinition.js';
import {
  atomicWriteFile,
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PRODUCTION_SKY_DIR = path.join(PROJECT_ROOT, 'public', 'assets', 'Engine Content', 'Skyboxes');
let SKY_DIR = PRODUCTION_SKY_DIR;

/** Point sky scenes at Engine Content/Skyboxes under an assets root (active project). */
export function setSkySceneAssetsRoot(assetsDir) {
  SKY_DIR = path.join(path.resolve(assetsDir), 'Engine Content', 'Skyboxes');
}

/** Test-only: point the sky scene API at a temp directory (never the shipped skyboxes folder). */
export function __testSetSkySceneDir(dir) {
  const next = dir == null ? PRODUCTION_SKY_DIR : path.resolve(dir);
  if (dir != null && next === path.resolve(PRODUCTION_SKY_DIR)) {
    throw new Error('Refusing to redirect sky scene root onto production Engine Content/Skyboxes');
  }
  SKY_DIR = next;
}

/**
 * Development-only middleware for sky scene level files (Engine Content/Skyboxes/<name>.json).
 * Read and write only: sky scenes are not in the Levels list, so there is no rename or delete here.
 * Names are the same single-part names the runtime accepts (`normalizeSkySceneLevel`). A sky scene
 * may not hold a Skybox actor, because the runtime refuses to draw one (no recursion).
 * Localhost-only, body size limit, validated, atomic writes.
 */
export function skySceneFileApiPlugin() {
  return {
    name: 'bloodbound-sky-scene-file-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/sky-scenes', async (req, res, _next) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Sky scene API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method === 'GET') {
            const name = nameFrom(req);
            if (!name) {
              await handleList(req, res);
              return;
            }
            await handleRead(req, res);
            return;
          }
          if (req.method === 'PUT') {
            await handleWrite(req, res);
            return;
          }
          sendJson(res, 405, { error: 'Method not allowed' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          const invalid = err?.name === 'LevelGeometryValidationError'
            || err?.name === 'LevelValidationError'
            || err?.code === 'SKYBOX_IN_SKY_SCENE';
          sendJson(res, invalid ? 422 : 500, {
            ok: false,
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

/** Sky scene file path for a name, or a 400 response when the name is not a safe sky scene name. */
function filePathFor(name) {
  const safe = normalizeSkySceneLevel(name);
  if (!safe || safe !== name) {
    const err = new Error('Invalid sky scene name');
    err.code = 'INVALID_NAME';
    throw err;
  }
  return resolveContainedPath(SKY_DIR, `${safe}.json`);
}

function nameFrom(req) {
  return new URL(req.url || '/', 'http://localhost').searchParams.get('name');
}

/** List bare sky scene names in Engine Content/Skyboxes (skip Skybox asset definitions). */
async function handleList(_req, res) {
  let entries = [];
  try {
    entries = await fs.readdir(SKY_DIR, { withFileTypes: true });
  } catch (err) {
    if (err?.code === 'ENOENT') {
      sendJson(res, 200, { ok: true, scenes: [] });
      return;
    }
    throw err;
  }
  const scenes = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.json')) continue;
    const bare = ent.name.slice(0, -'.json'.length);
    if (!normalizeSkySceneLevel(bare) || normalizeSkySceneLevel(bare) !== bare) continue;
    let text;
    try {
      text = await fs.readFile(path.join(SKY_DIR, ent.name), 'utf8');
    } catch {
      continue;
    }
    if (!isSkySceneLevelText(text)) continue;
    scenes.push({ name: bare });
  }
  scenes.sort((a, b) => a.name.localeCompare(b.name));
  sendJson(res, 200, { ok: true, scenes });
}

async function handleRead(req, res) {
  const name = nameFrom(req);
  let filePath;
  try {
    filePath = filePathFor(name);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message, code: err.code });
    return;
  }
  let data;
  try {
    data = await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') {
      sendJson(res, 404, { ok: false, error: `Sky scene not found: ${name}`, code: 'NOT_FOUND' });
      return;
    }
    throw err;
  }
  // The folder also holds Skybox asset definitions; those are not sky scenes.
  if (!isSkySceneLevelText(data)) {
    sendJson(res, 409, { ok: false, error: NOT_A_SKY_SCENE_MESSAGE(name), code: NOT_A_SKY_SCENE });
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(data);
}

async function handleWrite(req, res) {
  const name = nameFrom(req);
  let filePath;
  try {
    filePath = filePathFor(name);
  } catch (err) {
    sendJson(res, 400, { ok: false, error: err.message, code: err.code });
    return;
  }
  const body = await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
  const parsed = JSON.parse(body);
  // Same checks the level API applies, so a saved sky scene loads back like any level.
  validateLevelData(parsed);
  assertLevelGeometry(parsed);
  const world = deserializeLevel(parsed);
  if (findSkyboxActor(world)) {
    const err = new Error('A sky scene cannot hold a Skybox actor');
    err.code = 'SKYBOX_IN_SKY_SCENE';
    throw err;
  }
  // Never write over a Skybox asset definition that shares the name (the folder holds both).
  const existing = await readIfExists(filePath);
  if (existing != null && !isSkySceneLevelText(existing)) {
    sendJson(res, 409, { ok: false, error: NOT_A_SKY_SCENE_MESSAGE(name), code: NOT_A_SKY_SCENE });
    return;
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await atomicWriteFile(filePath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
  sendJson(res, 200, { ok: true, name });
}

const NOT_A_SKY_SCENE = 'NOT_A_SKY_SCENE';
const NOT_A_SKY_SCENE_MESSAGE = (name) => `"${name}" is a Skybox asset file, not a sky scene. Choose another sky scene name.`;

/**
 * A sky scene is a level: an object with an `actors` list and no `type: "skybox"` (Skybox asset
 * definitions share the folder but have that type and no actors).
 */
function isSkySceneLevelText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return false;
  }
  return Boolean(parsed)
    && typeof parsed === 'object'
    && parsed.type !== 'skybox'
    && Array.isArray(parsed.actors);
}

/** File text, or null when the file does not exist yet. */
async function readIfExists(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

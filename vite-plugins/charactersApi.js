/**
 * Dev-only Characters library API (`apply: 'serve'`).
 * Files: public/characters/index.json + public/characters/<id>.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  atomicWriteJson,
  createAsyncMutex,
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  isSafeEntityId,
  readBodyLimited,
} from './fsSafety.js';
import {
  createCharacterDoc,
  createEmptyCharacterIndex,
  normalizeCharacter,
  normalizeCharacterIndex,
} from '../src/characters/characterSchema.js';
import {
  createEmptyRagdollPresetIndex,
  createRagdollPresetDoc,
  normalizeRagdollPresetIndex,
} from '../src/characters/ragdollPresets.js';
import {
  copyCharacterPrefab,
  deleteCharacterPrefab,
  loadOrCreateCharacterPrefab,
  writeCharacterPrefab,
} from './characterPrefabFiles.js';
import { prefabFromWorld } from '../src/characters/characterPrefab.js';
import { deleteCharacterMap } from './characterMapFiles.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
export const CHAR_ROOT = path.join(PROJECT_ROOT, 'public', 'characters');
const INDEX_FILE = path.join(CHAR_ROOT, 'index.json');
const RAGDOLL_PRESET_ROOT = path.join(CHAR_ROOT, 'ragdoll-presets');
const RAGDOLL_PRESET_INDEX = path.join(RAGDOLL_PRESET_ROOT, 'index.json');

/** Serialize index read-modify-write (ragdoll pad can fire overlapping updates). */
const withCharactersLock = createAsyncMutex();

export function charactersApiPlugin() {
  return {
    name: 'bloodbound-characters-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/characters', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Characters API is restricted to localhost',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && (action === 'list' || action === '')) {
            sendJson(res, 200, { ok: true, index: await withCharactersLock(() => loadIndex()) });
            return;
          }

          if (req.method === 'GET' && action === 'get') {
            const id = url.searchParams.get('id');
            const character = await readCharacter(id);
            if (!character) {
              sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Character not found' });
              return;
            }
            sendJson(res, 200, { ok: true, character });
            return;
          }

          if (req.method === 'POST' && action === 'create') {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || `char_${randomUUID().replace(/-/g, '').slice(0, 12)}`);
            if (!isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'id must be letters, digits, _ - . only' });
              return;
            }
            const character = createCharacterDoc({
              id,
              name: body.name,
              meshAssetId: body.meshAssetId,
              heightMeters: body.heightMeters,
              meshyRigTaskId: body.meshyRigTaskId,
              settings: body.settings,
              ragdoll: body.ragdoll,
              play: body.play,
              pawn: body.pawn,
            });
            if (!character) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_CHARACTER',
                error: 'name and meshAssetId are required',
              });
              return;
            }
            const index = await withCharactersLock(async () => {
              await ensureRoot();
              await atomicWriteJson(path.join(CHAR_ROOT, `${character.id}.json`), character);
              await loadOrCreateCharacterPrefab(CHAR_ROOT, character);
              const copyFrom = String(body.copyMapFrom || body.copyPrefabFrom || '').trim();
              if (copyFrom && isSafeEntityId(copyFrom)) {
                const source = await readCharacter(copyFrom);
                if (source) await copyCharacterPrefab(CHAR_ROOT, source, character);
              }
              const next = await loadIndex();
              next.characters = [
                ...next.characters.filter((c) => c.id !== character.id),
                summarize(character),
              ];
              await atomicWriteJson(INDEX_FILE, next);
              return next;
            });
            sendJson(res, 200, { ok: true, character, index });
            return;
          }

          if (req.method === 'POST' && action === 'update') {
            const body = JSON.parse(await readBody(req));
            const result = await withCharactersLock(async () => {
              const existing = await readCharacter(body.id);
              if (!existing) {
                return { status: 404, payload: { ok: false, code: 'NOT_FOUND', error: 'Character not found' } };
              }
              let character;
              try {
                character = normalizeCharacter({
                  ...existing,
                  ...body,
                  // Preserve disk schemaVersion unless the client sends a supported one.
                  schemaVersion: body.schemaVersion ?? existing.schemaVersion,
                  id: existing.id,
                  updatedAt: Date.now(),
                });
              } catch (err) {
                return { status: 400, payload: { ok: false, code: 'INVALID_SCHEMA', error: err.message } };
              }
              if (!character) {
                return {
                  status: 400,
                  payload: {
                    ok: false,
                    code: 'INVALID_CHARACTER',
                    error: 'Character failed schema validation (unsupported schemaVersion or missing mesh).',
                  },
                };
              }
              await atomicWriteJson(path.join(CHAR_ROOT, `${character.id}.json`), character);
              const index = await loadIndex();
              index.characters = index.characters.map((c) => (
                c.id === character.id ? summarize(character) : c
              ));
              if (!index.characters.some((c) => c.id === character.id)) {
                index.characters.push(summarize(character));
              }
              await atomicWriteJson(INDEX_FILE, index);
              return { status: 200, payload: { ok: true, character, index } };
            });
            sendJson(res, result.status, result.payload);
            return;
          }

          if (req.method === 'POST' && action === 'set-library') {
            const body = JSON.parse(await readBody(req));
            const index = await withCharactersLock(async () => {
              const next = await loadIndex();
              next.library = body.library && typeof body.library === 'object'
                ? {
                  itemOrder: Array.isArray(body.library.itemOrder)
                    ? body.library.itemOrder.map(String).filter(Boolean)
                    : [],
                  categories: body.library.categories && typeof body.library.categories === 'object'
                    ? body.library.categories
                    : {},
                }
                : { itemOrder: [], categories: {} };
              await atomicWriteJson(INDEX_FILE, next);
              return next;
            });
            sendJson(res, 200, { ok: true, index });
            return;
          }

          if (req.method === 'POST' && action === 'delete') {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || '').trim();
            if (!isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'valid id required' });
              return;
            }
            const index = await withCharactersLock(async () => {
              const existing = await readCharacter(id);
              try {
                await fs.unlink(path.join(CHAR_ROOT, `${id}.json`));
              } catch (err) {
                if (err?.code !== 'ENOENT') throw err;
              }
              await deleteCharacterPrefab(CHAR_ROOT, existing?.prefabId);
              await deleteCharacterMap(CHAR_ROOT, id);
              const next = await loadIndex();
              next.characters = next.characters.filter((c) => c.id !== id);
              await atomicWriteJson(INDEX_FILE, next);
              return next;
            });
            sendJson(res, 200, { ok: true, index });
            return;
          }

          if (req.method === 'GET' && (action === 'prefab' || action === 'map')) {
            const id = url.searchParams.get('id');
            if (!isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'valid id required' });
              return;
            }
            const character = await readCharacter(id);
            if (!character) {
              sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Character not found' });
              return;
            }
            const prefab = await withCharactersLock(() => loadOrCreateCharacterPrefab(CHAR_ROOT, character));
            sendJson(res, 200, { ok: true, prefab, character });
            return;
          }

          if (req.method === 'POST' && (action === 'save-prefab' || action === 'save-map')) {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || '').trim();
            if (!isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'valid id required' });
              return;
            }
            const character = await readCharacter(id);
            if (!character) {
              sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Character not found' });
              return;
            }
            try {
              const prefab = await withCharactersLock(async () => {
                if (body.prefab) {
                  return writeCharacterPrefab(CHAR_ROOT, character.prefabId, {
                    ...body.prefab,
                    id: character.prefabId,
                    name: body.prefab.name || character.name,
                  });
                }
                if (body.map) {
                  const { deserializeLevel } = await import('../src/serialization/LevelDeserializer.js');
                  const world = deserializeLevel(body.map);
                  const definition = prefabFromWorld(world, {
                    id: character.prefabId,
                    name: character.name,
                  });
                  return writeCharacterPrefab(CHAR_ROOT, character.prefabId, definition);
                }
                const err = new Error('prefab or map required');
                err.code = 'INVALID_PREFAB';
                throw err;
              });
              sendJson(res, 200, { ok: true, prefab });
            } catch (err) {
              sendJson(res, 422, { ok: false, code: err.code || 'INVALID_PREFAB', error: String(err.message || err) });
            }
            return;
          }

          if (req.method === 'GET' && action === 'list-ragdoll-presets') {
            sendJson(res, 200, { ok: true, index: await loadRagdollPresetIndex() });
            return;
          }

          if (req.method === 'POST' && action === 'create-ragdoll-preset') {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || `rdp_${randomUUID().replace(/-/g, '').slice(0, 12)}`);
            if (!id.startsWith('builtin:') && !isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'id must be letters, digits, _ - . only' });
              return;
            }
            if (id.startsWith('builtin:')) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_ID',
                error: 'Cannot overwrite a built-in preset id',
              });
              return;
            }
            const preset = createRagdollPresetDoc({
              id,
              name: body.name,
              settings: body.settings,
            });
            if (!preset) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_PRESET',
                error: 'Valid id and name are required',
              });
              return;
            }
            const index = await withCharactersLock(async () => {
              await ensureRagdollPresetRoot();
              await atomicWriteJson(path.join(RAGDOLL_PRESET_ROOT, `${preset.id}.json`), preset);
              const next = await loadRagdollPresetIndex();
              next.presets = [
                ...next.presets.filter((p) => p.id !== preset.id),
                summarizeRagdollPreset(preset),
              ];
              await atomicWriteJson(RAGDOLL_PRESET_INDEX, next);
              return next;
            });
            sendJson(res, 200, { ok: true, preset, index });
            return;
          }

          if (req.method === 'POST' && action === 'delete-ragdoll-preset') {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || '').trim();
            if (!id || id.startsWith('builtin:') || !isSafeEntityId(id)) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_ID',
                error: id?.startsWith('builtin:')
                  ? 'Built-in presets cannot be deleted'
                  : 'id required',
              });
              return;
            }
            const index = await withCharactersLock(async () => {
              try {
                await fs.unlink(path.join(RAGDOLL_PRESET_ROOT, `${id}.json`));
              } catch (err) {
                if (err?.code !== 'ENOENT') throw err;
              }
              const next = await loadRagdollPresetIndex();
              next.presets = next.presets.filter((p) => p.id !== id);
              await atomicWriteJson(RAGDOLL_PRESET_INDEX, next);
              return next;
            });
            sendJson(res, 200, { ok: true, index });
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

function summarize(character) {
  return {
    id: character.id,
    name: character.name,
    meshAssetId: character.meshAssetId,
    heightMeters: character.heightMeters,
    meshyRigTaskId: character.meshyRigTaskId,
    settings: character.settings,
    ragdoll: character.ragdoll,
    play: character.play,
    pawn: character.pawn,
    prefabId: character.prefabId,
    updatedAt: character.updatedAt,
  };
}

async function ensureRoot() {
  await fs.mkdir(CHAR_ROOT, { recursive: true });
}

/**
 * Rebuild a characters index from on-disk docs. Used when `index.json` is
 * missing or empty while character files still exist (Windows write races).
 * @param {{ itemOrder?: string[], categories?: Record<string, unknown> } | null} [library]
 * @param {string} [root] defaults to `public/characters` (tests pass a temp dir)
 */
export async function rebuildCharacterIndexFromFiles(library = null, root = CHAR_ROOT) {
  await fs.mkdir(root, { recursive: true });
  const names = await fs.readdir(root);
  const characters = [];
  for (const name of names) {
    if (!name.endsWith('.json') || name === 'index.json' || name.startsWith('.')) continue;
    const id = name.slice(0, -'.json'.length);
    if (!isSafeEntityId(id)) continue;
    const character = await readCharacterAt(root, id);
    if (character) characters.push(summarize(character));
  }
  characters.sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));
  const index = createEmptyCharacterIndex();
  index.characters = characters;
  if (library && typeof library === 'object') {
    index.library = {
      itemOrder: Array.isArray(library.itemOrder) ? library.itemOrder.map(String).filter(Boolean) : [],
      categories: library.categories && typeof library.categories === 'object' ? library.categories : {},
    };
  }
  return index;
}

async function loadIndex() {
  let fromDisk = null;
  try {
    const raw = await fs.readFile(INDEX_FILE, 'utf8');
    fromDisk = normalizeCharacterIndex(JSON.parse(raw));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  if (fromDisk && fromDisk.characters.length > 0) return fromDisk;
  const rebuilt = await rebuildCharacterIndexFromFiles(fromDisk?.library ?? null);
  if (rebuilt.characters.length === 0) {
    return fromDisk || createEmptyCharacterIndex();
  }
  await atomicWriteJson(INDEX_FILE, rebuilt);
  return rebuilt;
}

async function readCharacter(id) {
  return readCharacterAt(CHAR_ROOT, id);
}

async function readCharacterAt(root, id) {
  const safe = String(id || '').trim();
  if (!safe || safe.includes('..') || safe.includes('/') || safe.includes('\\')) return null;
  try {
    const raw = await fs.readFile(path.join(root, `${safe}.json`), 'utf8');
    return normalizeCharacter(JSON.parse(raw));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function summarizeRagdollPreset(preset) {
  return {
    id: preset.id,
    name: preset.name,
    settings: preset.settings,
    updatedAt: preset.updatedAt,
  };
}

async function ensureRagdollPresetRoot() {
  await fs.mkdir(RAGDOLL_PRESET_ROOT, { recursive: true });
}

async function loadRagdollPresetIndex() {
  try {
    const raw = await fs.readFile(RAGDOLL_PRESET_INDEX, 'utf8');
    return normalizeRagdollPresetIndex(JSON.parse(raw));
  } catch (err) {
    if (err?.code === 'ENOENT') return createEmptyRagdollPresetIndex();
    throw err;
  }
}

async function readBody(req) {
  return readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

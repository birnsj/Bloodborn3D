/**
 * Dev-only Animation library API (`apply: 'serve'`).
 * Files: public/animations/index.json + public/animations/<id>.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import {
  atomicWriteJson,
  createAsyncMutex,
  isLocalDevHost,
  isSafeEntityId,
  readBodyLimited,
} from './fsSafety.js';
import {
  createAnimationClipDoc,
  createEmptyAnimationIndex,
  normalizeAnimationClip,
  normalizeAnimationIndex,
  summarizeAnimationClip,
} from '../src/animation/animationClipSchema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
export const ANIM_ROOT = path.join(PROJECT_ROOT, 'public', 'animations');
const INDEX_FILE = path.join(ANIM_ROOT, 'index.json');

/** Clip track payloads can exceed the default 2 MB JSON body. */
const ANIM_JSON_BODY_LIMIT = 16 * 1024 * 1024;

/** Serialize index read-modify-write so overlapping saves cannot wipe the list. */
const withAnimationsLock = createAsyncMutex();

export function animationsApiPlugin() {
  return {
    name: 'bloodbound-animations-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/animations', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Animations API is restricted to localhost',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && (action === 'list' || action === '')) {
            sendJson(res, 200, { ok: true, index: await withAnimationsLock(() => loadIndex()) });
            return;
          }

          if (req.method === 'GET' && action === 'get') {
            const id = url.searchParams.get('id');
            const animation = await readAnimation(id);
            if (!animation) {
              sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Animation not found' });
              return;
            }
            sendJson(res, 200, { ok: true, animation });
            return;
          }

          if (req.method === 'POST' && action === 'create') {
            const body = JSON.parse(await readBody(req));
            const id = String(body.id || `anim_${randomUUID().replace(/-/g, '').slice(0, 12)}`);
            if (!isSafeEntityId(id)) {
              sendJson(res, 400, { ok: false, code: 'INVALID_ID', error: 'id must be letters, digits, _ - . only' });
              return;
            }
            const animation = createAnimationClipDoc({
              id,
              name: body.name,
              duration: body.duration,
              tracks: body.tracks,
              characterId: body.characterId,
              meshAssetId: body.meshAssetId,
              source: body.source,
            });
            if (!animation) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_ANIMATION',
                error: 'name and tracks are required',
              });
              return;
            }
            const index = await withAnimationsLock(async () => {
              await ensureRoot();
              await atomicWriteJson(path.join(ANIM_ROOT, `${animation.id}.json`), animation);
              const next = await loadIndex();
              next.animations = [
                ...next.animations.filter((a) => a.id !== animation.id),
                summarizeAnimationClip(animation),
              ];
              await atomicWriteJson(INDEX_FILE, next);
              return next;
            });
            sendJson(res, 200, { ok: true, animation, index });
            return;
          }

          if (req.method === 'POST' && action === 'update') {
            const body = JSON.parse(await readBody(req));
            const result = await withAnimationsLock(async () => {
              const existing = await readAnimation(body.id);
              if (!existing) {
                return { status: 404, payload: { ok: false, code: 'NOT_FOUND', error: 'Animation not found' } };
              }
              const animation = normalizeAnimationClip({
                ...existing,
                ...body,
                id: existing.id,
                tracks: body.tracks != null ? body.tracks : existing.tracks,
                updatedAt: Date.now(),
              });
              if (!animation) {
                return {
                  status: 400,
                  payload: {
                    ok: false,
                    code: 'INVALID_ANIMATION',
                    error: 'Update produced an invalid animation',
                  },
                };
              }
              await atomicWriteJson(path.join(ANIM_ROOT, `${animation.id}.json`), animation);
              const index = await loadIndex();
              index.animations = index.animations.map((a) => (
                a.id === animation.id ? summarizeAnimationClip(animation) : a
              ));
              if (!index.animations.some((a) => a.id === animation.id)) {
                index.animations.push(summarizeAnimationClip(animation));
              }
              await atomicWriteJson(INDEX_FILE, index);
              return { status: 200, payload: { ok: true, animation, index } };
            });
            sendJson(res, result.status, result.payload);
            return;
          }

          if (req.method === 'POST' && action === 'set-library') {
            const body = JSON.parse(await readBody(req));
            const index = await withAnimationsLock(async () => {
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
            const index = await withAnimationsLock(async () => {
              try {
                await fs.unlink(path.join(ANIM_ROOT, `${id}.json`));
              } catch (err) {
                if (err?.code !== 'ENOENT') throw err;
              }
              const next = await loadIndex();
              next.animations = next.animations.filter((a) => a.id !== id);
              await atomicWriteJson(INDEX_FILE, next);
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

async function ensureRoot() {
  await fs.mkdir(ANIM_ROOT, { recursive: true });
}

/**
 * Rebuild an animations index from on-disk docs when `index.json` is missing
 * or empty while clip files still exist.
 * @param {{ itemOrder?: string[], categories?: Record<string, unknown> } | null} [library]
 * @param {string} [root] defaults to `public/animations` (tests pass a temp dir)
 */
export async function rebuildAnimationIndexFromFiles(library = null, root = ANIM_ROOT) {
  await fs.mkdir(root, { recursive: true });
  const names = await fs.readdir(root);
  const animations = [];
  for (const name of names) {
    if (!name.endsWith('.json') || name === 'index.json' || name.startsWith('.')) continue;
    const id = name.slice(0, -'.json'.length);
    if (!isSafeEntityId(id)) continue;
    const animation = await readAnimationAt(root, id);
    if (animation) animations.push(summarizeAnimationClip(animation));
  }
  animations.sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));
  const index = createEmptyAnimationIndex();
  index.animations = animations;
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
    fromDisk = normalizeAnimationIndex(JSON.parse(raw));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  if (fromDisk && fromDisk.animations.length > 0) return fromDisk;
  const rebuilt = await rebuildAnimationIndexFromFiles(fromDisk?.library ?? null);
  if (rebuilt.animations.length === 0) {
    return fromDisk || createEmptyAnimationIndex();
  }
  await atomicWriteJson(INDEX_FILE, rebuilt);
  return rebuilt;
}

async function readAnimation(id) {
  return readAnimationAt(ANIM_ROOT, id);
}

async function readAnimationAt(root, id) {
  const safe = String(id || '').trim();
  if (!safe || safe.includes('..') || safe.includes('/') || safe.includes('\\')) return null;
  try {
    const raw = await fs.readFile(path.join(root, `${safe}.json`), 'utf8');
    return normalizeAnimationClip(JSON.parse(raw));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

async function readBody(req) {
  return readBodyLimited(req, ANIM_JSON_BODY_LIMIT);
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

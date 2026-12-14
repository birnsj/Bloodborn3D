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
            sendJson(res, 200, { ok: true, index: await loadIndex() });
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
            await ensureRoot();
            await atomicWriteJson(path.join(ANIM_ROOT, `${animation.id}.json`), animation);
            const index = await loadIndex();
            index.animations = [
              ...index.animations.filter((a) => a.id !== animation.id),
              summarizeAnimationClip(animation),
            ];
            await atomicWriteJson(INDEX_FILE, index);
            sendJson(res, 200, { ok: true, animation, index });
            return;
          }

          if (req.method === 'POST' && action === 'update') {
            const body = JSON.parse(await readBody(req));
            const existing = await readAnimation(body.id);
            if (!existing) {
              sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'Animation not found' });
              return;
            }
            const animation = normalizeAnimationClip({
              ...existing,
              ...body,
              id: existing.id,
              tracks: body.tracks != null ? body.tracks : existing.tracks,
              updatedAt: Date.now(),
            });
            if (!animation) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_ANIMATION',
                error: 'Update produced an invalid animation',
              });
              return;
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
            sendJson(res, 200, { ok: true, animation, index });
            return;
          }

          if (req.method === 'POST' && action === 'set-library') {
            const body = JSON.parse(await readBody(req));
            const index = await loadIndex();
            index.library = body.library && typeof body.library === 'object'
              ? {
                itemOrder: Array.isArray(body.library.itemOrder)
                  ? body.library.itemOrder.map(String).filter(Boolean)
                  : [],
                categories: body.library.categories && typeof body.library.categories === 'object'
                  ? body.library.categories
                  : {},
              }
              : { itemOrder: [], categories: {} };
            await atomicWriteJson(INDEX_FILE, index);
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
            try {
              await fs.unlink(path.join(ANIM_ROOT, `${id}.json`));
            } catch (err) {
              if (err?.code !== 'ENOENT') throw err;
            }
            const index = await loadIndex();
            index.animations = index.animations.filter((a) => a.id !== id);
            await atomicWriteJson(INDEX_FILE, index);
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

async function loadIndex() {
  try {
    const raw = await fs.readFile(INDEX_FILE, 'utf8');
    return normalizeAnimationIndex(JSON.parse(raw));
  } catch (err) {
    if (err?.code === 'ENOENT') return createEmptyAnimationIndex();
    throw err;
  }
}

async function readAnimation(id) {
  const safe = String(id || '').trim();
  if (!safe || safe.includes('..') || safe.includes('/') || safe.includes('\\')) return null;
  try {
    const raw = await fs.readFile(path.join(ANIM_ROOT, `${safe}.json`), 'utf8');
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

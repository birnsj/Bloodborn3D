/**
 * Dev-only ElevenLabs HTTP API (`apply: 'serve'` only).
 * Credentials stay in the ElevenLabs CLI store — never sent to the browser.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ElevenLabsCliError, defaultStagingRoot } from '../src/dev/elevenlabs/elevenLabsCli.js';
import {
  approveAndGenerateElevenLabs,
  approveAndRunElevenLabsTool,
  beginElevenLabsLogin,
  createElevenLabsEstimate,
  createElevenLabsToolEstimate,
  getElevenLabsJob,
  getElevenLabsStatus,
  listVoicesForUi,
  readElevenLabsStagingFile,
  replaceStagingAudio,
  saveSourceAudioToStaging,
  stageSourceFromAssetFile,
} from '../src/dev/elevenlabs/elevenLabsSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';
import { importAudioBuffer } from './assetFileApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const STAGING_ROOT = defaultStagingRoot(PROJECT_ROOT);
const ASSETS_DIR = path.join(PROJECT_ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS_DIR, 'registry.json');

export function elevenLabsApiPlugin() {
  return {
    name: 'bloodbound-elevenlabs-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/elevenlabs', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'ElevenLabs API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getElevenLabsStatus());
            return;
          }

          if (req.method === 'POST' && action === 'login') {
            sendJson(res, 200, await beginElevenLabsLogin());
            return;
          }

          if (req.method === 'GET' && action === 'voices') {
            sendJson(res, 200, await listVoicesForUi());
            return;
          }

          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await createElevenLabsEstimate(body, {
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'generate') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await approveAndGenerateElevenLabs({
              estimateId: body?.estimateId,
              confirmSpend: body?.confirmSpend === true,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'GET' && action === 'job') {
            const jobId = url.searchParams.get('jobId');
            const job = getElevenLabsJob(jobId);
            if (!job) {
              sendJson(res, 404, { ok: false, error: 'Job not found', code: 'NOT_FOUND' });
              return;
            }
            sendJson(res, 200, { ok: true, job });
            return;
          }

          if (req.method === 'GET' && action === 'staging-file') {
            const name = url.searchParams.get('name');
            const file = await readElevenLabsStagingFile(name, { stagingRoot: STAGING_ROOT });
            res.statusCode = 200;
            res.setHeader('Content-Type', contentTypeForName(file.name));
            res.setHeader('Cache-Control', 'no-store');
            res.end(file.buffer);
            return;
          }

          if (req.method === 'POST' && action === 'upload-source') {
            const buf = await readBodyBufferLimited(req, DEFAULT_UPLOAD_LIMIT);
            const filename = url.searchParams.get('name') || 'source.mp3';
            const saved = await saveSourceAudioToStaging({
              buffer: buf,
              originalName: filename,
              stagingRoot: STAGING_ROOT,
            });
            sendJson(res, 200, saved);
            return;
          }

          if (req.method === 'POST' && action === 'replace-staging') {
            const buf = await readBodyBufferLimited(req, DEFAULT_UPLOAD_LIMIT);
            const filename = url.searchParams.get('name') || 'trim.wav';
            const replaceOf = url.searchParams.get('replaceOf') || null;
            const saved = await replaceStagingAudio({
              buffer: buf,
              originalName: filename,
              replaceOf,
              stagingRoot: STAGING_ROOT,
            });
            sendJson(res, 200, {
              ...saved,
              staging: {
                rel: saved.stagingRel,
                path: saved.path,
                url: saved.url,
              },
            });
            return;
          }

          if (req.method === 'POST' && action === 'tool-estimate') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await createElevenLabsToolEstimate(body, {
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'tool-run') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await approveAndRunElevenLabsTool({
              estimateId: body?.estimateId,
              confirmSpend: body?.confirmSpend === true,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'stage-from-asset') {
            const body = JSON.parse(await readBody(req));
            const assetId = String(body?.assetId || '').trim();
            if (!assetId) {
              sendJson(res, 400, {
                ok: false,
                error: 'assetId is required',
                code: 'INVALID_ASSET',
              });
              return;
            }
            const entry = await findAudioAsset(assetId);
            if (!entry) {
              sendJson(res, 404, {
                ok: false,
                error: 'Audio asset not found',
                code: 'NOT_FOUND',
              });
              return;
            }
            const abs = resolveContainedPath(ASSETS_DIR, entry.path);
            const saved = await stageSourceFromAssetFile({
              assetAbsPath: abs,
              originalName: entry.originalName || path.basename(entry.path),
              stagingRoot: STAGING_ROOT,
            });
            sendJson(res, 200, {
              ...saved,
              assetId: entry.id,
              assetName: entry.name || null,
            });
            return;
          }

          if (req.method === 'POST' && action === 'import-audio') {
            const body = JSON.parse(await readBody(req));
            const name = body?.stagingName || body?.name;
            const assetName = body?.assetName || null;
            const file = await readElevenLabsStagingFile(name, { stagingRoot: STAGING_ROOT });
            const result = await importAudioBuffer(file.buffer, {
              originalName: file.name,
              name: assetName || stripExt(file.name),
              folder: body?.folder || 'Project Content/Sounds',
              tags: Array.isArray(body?.tags) ? body.tags : ['elevenlabs'],
              meta: body?.meta && typeof body.meta === 'object' ? body.meta : {},
            });
            sendJson(res, 200, result);
            return;
          }

          sendJson(res, 405, { error: 'Method or action not allowed' });
        } catch (err) {
          const status = err?.code === 'LOCALHOST_ONLY' ? 403
            : err?.code === 'NOT_FOUND' || err?.code === 'ESTIMATE_NOT_FOUND' ? 404
              : err?.code === 'APPROVAL_REQUIRED' || err?.code === 'INVALID_PROMPT'
                || err?.code === 'INVALID_ARGV' || err?.code === 'INVALID_OUTPUT'
                || err?.code === 'INVALID_NAME' || err?.code === 'ALREADY_SPENT'
                || err?.code === 'SPEND_RESERVED' || err?.code === 'INVALID_SOURCE'
                || err?.code === 'INVALID_AUDIO' || err?.code === 'INVALID_ASSET'
                || err?.code === 'INVALID_DIALOGUE' || err?.code === 'INVALID_VOICE'
                || err?.code === 'INVALID_MODE' || err?.code === 'BODY_TOO_LARGE'
                || err?.code === 'INVALID_ALIGN_TEXT' || err?.code === 'INVALID_REGION'
                ? 400
                : err instanceof ElevenLabsCliError ? 400
                  : 500;
          sendJson(res, status, {
            ok: false,
            error: String(err?.message || err),
            code: err?.code || null,
          });
        }
      });
    },
  };
}

async function findAudioAsset(assetId) {
  const raw = await fs.readFile(REGISTRY_PATH, 'utf8');
  const registry = JSON.parse(raw);
  const assets = Array.isArray(registry?.assets) ? registry.assets : [];
  const entry = assets.find((a) => a && a.id === assetId);
  if (!entry) return null;
  if (entry.kind !== 'audio') {
    throw Object.assign(new Error('Asset is not audio (Sounds/)'), { code: 'INVALID_ASSET' });
  }
  if (!entry.path) {
    throw Object.assign(new Error('Audio asset has no path'), { code: 'INVALID_ASSET' });
  }
  return entry;
}

async function readBody(req) {
  return readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function contentTypeForName(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'audio/mpeg';
}

function stripExt(name) {
  const i = String(name || '').lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

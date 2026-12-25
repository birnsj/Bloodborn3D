/**
 * Phase 2H.1A — Dev-only OpenArt HTTP API (`apply: 'serve'` only).
 *
 * Credentials never leave the OpenArt CLI credential store. The browser only
 * talks to this local middleware; paid generate requires confirmSpend:true.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  importTextureBuffer,
  importVideoBuffer,
  createMaterialAssetFromDefinition,
} from './assetFileApi.js';
import {
  OpenArtCliError,
  defaultStagingRoot,
} from '../src/dev/openart/openArtCli.js';
import {
  approveAndGenerate,
  beginOpenArtLogin,
  createEstimate,
  downloadJobToStaging,
  getJobStatus,
  getOpenArtModelForm,
  getOpenArtStatus,
  listOpenArtModels,
  readStagingFile,
  recoverExistingGeneration,
  recoverJobsFromDisk,
  waitForJob,
} from '../src/dev/openart/openArtSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  sendBufferWithRange,
  atomicWriteFile,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const STAGING_ROOT = defaultStagingRoot(PROJECT_ROOT);

export function openArtApiPlugin() {
  return {
    name: 'bloodbound-openart-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/openart', async (req, res) => {
        try {
          // Paid-generation middleware is local-development-only.
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'OpenArt API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'POST' && action === 'recover-jobs') {
            sendJson(res, 200, await recoverJobsFromDisk({ stagingRoot: STAGING_ROOT }));
            return;
          }

          if (req.method === 'POST' && action === 'recover-generation') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await recoverExistingGeneration({
              ...body,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getOpenArtStatus());
            return;
          }

          if (req.method === 'POST' && action === 'login') {
            sendJson(res, 200, await beginOpenArtLogin());
            return;
          }

          if (req.method === 'GET' && action === 'models') {
            sendJson(res, 200, await listOpenArtModels());
            return;
          }

          if (req.method === 'GET' && action === 'form') {
            const modelId = url.searchParams.get('model') || 'nano-banana-2';
            const mode = url.searchParams.get('mode') || 'text2image';
            sendJson(res, 200, await getOpenArtModelForm(modelId, mode));
            return;
          }

          if (req.method === 'GET' && action === 'job') {
            const jobId = url.searchParams.get('jobId');
            const generationId = url.searchParams.get('generationId');
            sendJson(res, 200, await getJobStatus({ jobId, generationId }));
            return;
          }

          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await createEstimate(body));
            return;
          }

          if (req.method === 'POST' && action === 'generate') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await approveAndGenerate(body));
            return;
          }

          if (req.method === 'POST' && action === 'wait') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await waitForJob(body));
            return;
          }

          if (req.method === 'POST' && action === 'download') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await downloadJobToStaging({
              ...body,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'import') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await importStagingToAssets(body));
            return;
          }

          if (req.method === 'POST' && action === 'import-video') {
            const body = JSON.parse(await readBody(req));
            sendJson(res, 200, await importStagingVideo(body));
            return;
          }

          if (req.method === 'POST' && action === 'upload-reference') {
            const url = new URL(req.url || '/', 'http://localhost');
            const originalName = path.basename(url.searchParams.get('name') || 'reference.png');
            let ext = path.extname(originalName).toLowerCase() || '.png';
            const buffer = await readBodyBuffer(req);
            if (!buffer.length) {
              sendJson(res, 400, { ok: false, error: 'Empty upload', code: 'INVALID_IMAGE' });
              return;
            }
            const magic = detectImageMagic(buffer);
            if (!magic) {
              sendJson(res, 400, { ok: false, error: 'Unrecognized image signature', code: 'INVALID_IMAGE' });
              return;
            }
            ext = extensionForImageMagic(magic) || ext;
            await fs.mkdir(STAGING_ROOT, { recursive: true });
            const stagingId = `ref_${Date.now().toString(36)}`;
            const fileName = `${stagingId}${ext}`;
            const absolutePath = path.join(STAGING_ROOT, fileName);
            await atomicWriteFile(absolutePath, buffer);
            sendJson(res, 200, {
              ok: true,
              stagingId,
              fileName,
              originalName,
              absolutePath,
              bytes: buffer.length,
            });
            return;
          }

          if (req.method === 'GET' && action === 'staging-file') {
            const stagingId = url.searchParams.get('stagingId');
            // Reference uploads use ref_* ids (image file only, no job meta JSON).
            // Generation results use stg_* ids with accompanying .json meta.
            if (typeof stagingId === 'string' && /^ref_[a-z0-9]+$/i.test(stagingId)) {
              const absolutePath = await resolveReferenceStagingFile(stagingId);
              const buf = await fs.readFile(absolutePath);
              res.statusCode = 200;
              res.setHeader('Content-Type', contentTypeFor(path.basename(absolutePath)));
              res.setHeader('Cache-Control', 'no-store');
              res.end(buf);
              return;
            }
            const { absolutePath } = await readStagingFile(stagingId, {
              stagingRoot: STAGING_ROOT,
            });
            const buf = await fs.readFile(absolutePath);
            // Range support lets the <video> preview seek (and the video edit tools mark In/Out).
            sendBufferWithRange(req, res, buf, contentTypeFor(path.basename(absolutePath)));
            return;
          }

          sendJson(res, 405, { error: 'Method or action not allowed', action });
        } catch (err) {
          const code = err instanceof OpenArtCliError ? mapErrorStatus(err.code) : 500;
          sendJson(res, code, {
            ok: false,
            error: String(err.message || err),
            code: err.code || 'OPENART_ERROR',
            details: err.details || null,
          });
        }
      });
    },
  };
}

async function importStagingToAssets({
  stagingId,
  createMaterial = true,
  materialName = null,
  textureName = null,
  folder = null,
  materialFolder = null,
  tags = null,
} = {}) {
  const { meta, buffer } = await readStagingFile(stagingId, { stagingRoot: STAGING_ROOT });
  if (meta.media === 'video') {
    throw new OpenArtCliError(
      'INVALID_IMAGE',
      'Staging result is video — use Import to Videos',
    );
  }
  const submittedPrompt = typeof meta.prompt === 'string' ? meta.prompt.trim() : '';
  const importTags = Array.isArray(tags) && tags.length
    ? [...new Set(tags.map((t) => String(t || '').trim()).filter(Boolean))]
    : ['openart', 'generated', 'phase2h1a'];
  const tex = await importTextureBuffer(buffer, meta.fileName || `${stagingId}.png`, {
    name: textureName || `OpenArt ${meta.modelId || 'image'}`,
    tags: importTags,
    folder: folder || null,
    extraMeta: submittedPrompt
      ? {
        generationPrompt: submittedPrompt,
        originalGenerationPrompt: submittedPrompt,
        openArtStagingId: stagingId,
        openArtModelId: meta.modelId || null,
        openArtMode: meta.mode || null,
      }
      : {
        openArtStagingId: stagingId,
        openArtModelId: meta.modelId || null,
        openArtMode: meta.mode || null,
      },
  });

  let material = null;
  if (createMaterial) {
    material = await createMaterialAssetFromDefinition({
      name: materialName || `OpenArt ${meta.modelId || 'Material'}`,
      folder: materialFolder || null,
      baseColorMapId: tex.asset.id,
      baseColor: '#ffffff',
      roughness: 0.85,
      metalness: 0.02,
    });
  }

  return {
    ok: true,
    stagingId,
    texture: tex.asset,
    material: material?.asset || null,
    materialDefinition: material?.definition || null,
    registry: material?.registry || tex.registry,
    previewUrl: `/assets/${tex.asset.path}`,
  };
}

async function importStagingVideo({
  stagingId,
  videoName = null,
  folder = 'Videos',
} = {}) {
  const { meta, buffer } = await readStagingFile(stagingId, { stagingRoot: STAGING_ROOT });
  const ext = path.extname(meta.fileName || '').toLowerCase();
  if (meta.media === 'image' || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    throw new OpenArtCliError(
      'INVALID_VIDEO',
      'Staging result is an image — use Import Texture',
    );
  }
  const imported = await importVideoBuffer(buffer, {
    originalName: meta.fileName || `${stagingId}.mp4`,
    name: videoName || `OpenArt ${meta.modelId || 'video'}`,
    tags: ['openart', 'generated', 'video'],
    folder: folder || 'Videos',
    meta: {
      modelId: meta.modelId || null,
      mode: meta.mode || null,
      openArtStagingId: stagingId,
      ...(typeof meta.prompt === 'string' && meta.prompt.trim()
        ? {
          generationPrompt: meta.prompt.trim(),
          originalGenerationPrompt: meta.prompt.trim(),
        }
        : {}),
    },
  });
  return {
    ok: true,
    stagingId,
    asset: imported.asset,
    registry: imported.registry,
    previewUrl: `/assets/${imported.asset.path}`,
  };
}

function mapErrorStatus(code) {
  switch (code) {
    case 'CLI_MISSING':
    case 'CLI_FAILED':
    case 'SPAWN_FAILED':
      return 503;
    case 'AUTH_FAILED':
      return 401;
    case 'APPROVAL_REQUIRED':
    case 'ESTIMATE_NOT_FOUND':
    case 'ALREADY_SPENT':
    case 'SPEND_RESERVED':
    case 'SPEND_AMBIGUOUS':
    case 'INVALID_PROMPT':
    case 'INVALID_MODEL':
    case 'INVALID_ARGV':
    case 'INVALID_IMAGE':
    case 'INVALID_VIDEO':
    case 'INVALID_DURATION':
    case 'MODE_NOT_CLI_SUBMITTABLE':
    case 'LOCALHOST_ONLY':
      return 400;
    case 'GENERATION_FAILED':
    case 'INSUFFICIENT_CREDITS':
      return 402;
    case 'JOB_NOT_FOUND':
    case 'NO_RESULT_YET':
      return 404;
    case 'TIMEOUT':
      return 504;
    default:
      return 500;
  }
}

async function resolveReferenceStagingFile(stagingId) {
  const root = path.resolve(STAGING_ROOT);
  const exts = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
  for (const ext of exts) {
    const abs = path.resolve(root, `${stagingId}${ext}`);
    if (!abs.startsWith(root + path.sep) && abs !== root) continue;
    try {
      await fs.access(abs);
      return abs;
    } catch {
      // try next extension
    }
  }
  const err = new OpenArtCliError('NOT_FOUND', `Reference staging file not found: ${stagingId}`);
  throw err;
}

function contentTypeFor(name = '') {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  return 'image/png';
}

function sendJson(res, code, data) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
}

function readBodyBuffer(req, limit = DEFAULT_UPLOAD_LIMIT) {
  return readBodyBufferLimited(req, limit);
}

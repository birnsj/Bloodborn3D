/**
 * Dev-only video edit API (`apply: 'serve'` only): trim, fades, speed, audio, join, frame grab on
 * an OpenArt staging clip, run by a local ffmpeg. Nothing here spends credits or leaves the machine.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultStagingRoot } from '../src/dev/openart/openArtCli.js';
import { VideoEditError } from '../src/providers/video/ffmpegArgs.js';
import { probeFile } from '../src/dev/video/ffmpegRunner.js';
import {
  applyVideoEdit,
  extractVideoFrame,
  getVideoToolsStatus,
  probeStagingVideo,
  revertVideoEdits,
  stageVideoAsset,
} from '../src/dev/video/videoEditSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';
import { cancelTimelineRender, getTimelineRender, startTimelineRender } from './timelineRender.js';
import { readTimelineAsset, saveTimelineAsset } from './timelineAssets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const STAGING_ROOT = defaultStagingRoot(PROJECT_ROOT);
const ASSETS_DIR = path.join(PROJECT_ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS_DIR, 'registry.json');

/** Ops that read a second file, and the registry kind that file must have. */
const ASSET_KIND_FOR_OP = { 'replace-audio': 'audio', concat: 'video' };

const BAD_REQUEST = new Set([
  'INVALID_OP', 'INVALID_PARAMS', 'INVALID_REGION', 'INVALID_ASSET', 'INVALID_VIDEO',
  'INVALID_STAGING_ID', 'INVALID_ARGV', 'NO_AUDIO', 'BODY_TOO_LARGE', 'PATH_TRAVERSAL',
  'FFMPEG_FAILED', 'INVALID_SEQUENCE',
]);

export function videoToolsApiPlugin() {
  return {
    name: 'bloodbound-video-tools-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/videotools', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Video tools API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getVideoToolsStatus({
              force: url.searchParams.get('refresh') === '1',
            }));
            return;
          }

          if (req.method === 'GET' && action === 'probe') {
            sendJson(res, 200, await probeStagingVideo({
              stagingId: url.searchParams.get('stagingId'),
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'GET' && action === 'probe-asset') {
            // Length, size, fps and audio of a project clip (or sound) for the Video Editor.
            const kind = url.searchParams.get('kind') === 'audio' ? 'audio' : 'video';
            const { abs } = await resolveAsset(url.searchParams.get('assetId'), kind);
            sendJson(res, 200, { ok: true, probe: await probeFile(abs, { requireVideo: kind === 'video' }) });
            return;
          }

          if (req.method === 'POST' && action === 'edit') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const params = body?.params && typeof body.params === 'object' ? body.params : {};
            const kind = ASSET_KIND_FOR_OP[body?.op];
            const assetPath = kind ? await resolveAssetPath(params.assetId, kind) : null;
            sendJson(res, 200, await applyVideoEdit({
              stagingId: body?.stagingId,
              op: body?.op,
              params,
              assetPath,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'revert') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await revertVideoEdits({
              stagingId: body?.stagingId,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'stage-asset') {
            // Copy a Videos/ asset into staging so the edit tools can work on it (no ffmpeg needed).
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const { abs, entry } = await resolveAsset(body?.assetId, 'video');
            sendJson(res, 200, await stageVideoAsset({
              assetPath: abs,
              assetId: entry.id,
              assetName: entry.name || null,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'extract-frame') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await extractVideoFrame({
              stagingId: body?.stagingId,
              atSec: body?.atSec,
              last: body?.last === true,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          // Video Editor: saved sequences (timeline assets) and the ffmpeg render job.
          if (req.method === 'GET' && action === 'timeline') {
            sendJson(res, 200, await readTimelineAsset(String(url.searchParams.get('assetId') || '')));
            return;
          }

          if (req.method === 'POST' && action === 'save-timeline') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await saveTimelineAsset({ id: body?.assetId || null, sequence: body?.sequence }));
            return;
          }

          if (req.method === 'POST' && action === 'render-timeline') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, { ok: true, job: await startTimelineRender({ sequence: body?.sequence }) });
            return;
          }

          if (req.method === 'GET' && action === 'render-status') {
            sendJson(res, 200, { ok: true, job: getTimelineRender(url.searchParams.get('jobId')) });
            return;
          }

          if (req.method === 'POST' && action === 'render-cancel') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, { ok: true, job: cancelTimelineRender(body?.jobId) });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Method or action not allowed', action });
        } catch (err) {
          // A body that is not valid JSON is the caller's mistake, not a server fault.
          const code = err instanceof SyntaxError ? 'INVALID_PARAMS' : (err?.code || null);
          const status = code === 'LOCALHOST_ONLY' ? 403
            : code === 'NOT_FOUND' ? 404
              : code === 'RENDER_BUSY' ? 409
              : code === 'FFMPEG_MISSING' ? 503
                : code === 'TIMEOUT' ? 504
                  : BAD_REQUEST.has(code) ? 400
                    : 500;
          sendJson(res, status, {
            ok: false,
            error: String(err?.message || err),
            code,
          });
        }
      });
    },
  };
}

/** Resolve a registry asset id to a file under public/assets, requiring the expected kind. */
async function resolveAssetPath(assetId, kind) {
  return (await resolveAsset(assetId, kind)).abs;
}

/** Same lookup, also returning the registry entry (for the name of a staged copy). */
async function resolveAsset(assetId, kind) {
  const id = String(assetId || '').trim();
  if (!id) {
    throw new VideoEditError('INVALID_ASSET', kind === 'audio' ? 'Pick a Sounds/ audio asset' : 'Pick a Videos/ clip');
  }
  const registry = JSON.parse(await fs.readFile(REGISTRY_PATH, 'utf8'));
  const entry = (Array.isArray(registry?.assets) ? registry.assets : []).find((a) => a && a.id === id);
  if (!entry) throw new VideoEditError('NOT_FOUND', 'Asset not found');
  if (entry.kind !== kind) {
    throw new VideoEditError('INVALID_ASSET', `Asset is not ${kind === 'audio' ? 'audio (Sounds/)' : 'video (Videos/)'}`);
  }
  if (!entry.path) throw new VideoEditError('INVALID_ASSET', 'Asset has no file path');
  const abs = resolveContainedPath(ASSETS_DIR, entry.path);
  try {
    await fs.access(abs);
  } catch {
    throw new VideoEditError('NOT_FOUND', 'Asset file is missing on disk');
  }
  return { abs, entry };
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * Dev-only image edit API (`apply: 'serve'` only): stores an edited picture as the current
 * OpenArt staging image, AI-upscales a picture with the local Real-ESRGAN (the Edit Image window
 * sends it and gets the bigger one back), or restores the original.
 * Nothing here needs ffmpeg, spends credits or leaves the machine.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultStagingRoot } from '../src/dev/openart/openArtCli.js';
import {
  applyImageEdit,
  MAX_EDITED_IMAGE_BYTES,
  revertImageEdits,
  upscalePictureBuffer,
} from '../src/dev/image/imageEditSession.js';
import { detectUpscaler } from '../src/dev/image/upscaleRunner.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const STAGING_ROOT = defaultStagingRoot(PROJECT_ROOT);

const BAD_REQUEST = new Set([
  'INVALID_OP', 'INVALID_PARAMS', 'INVALID_IMAGE', 'INVALID_STAGING_ID', 'BODY_TOO_LARGE',
  'PATH_TRAVERSAL', 'UPSCALE_FAILED',
]);

export function imageToolsApiPlugin() {
  return {
    name: 'bloodbound-image-tools-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/imagetools', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Image tools API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'POST' && action === 'apply') {
            // The body is the finished picture; what it is comes from its bytes, not its name.
            const buffer = await readBodyBufferLimited(req, MAX_EDITED_IMAGE_BYTES);
            const ext = extensionForImageMagic(detectImageMagic(buffer));
            let params = {};
            const rawParams = url.searchParams.get('params');
            if (rawParams) params = JSON.parse(rawParams);
            sendJson(res, 200, await applyImageEdit({
              stagingId: url.searchParams.get('stagingId'),
              op: url.searchParams.get('op'),
              params,
              buffer,
              ext,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          if (req.method === 'GET' && action === 'upscale-status') {
            const status = await detectUpscaler({ force: url.searchParams.get('refresh') === '1' });
            sendJson(res, 200, { ok: status.ok, model: status.model, error: status.error || null, code: status.code || null });
            return;
          }

          if (req.method === 'POST' && action === 'upscale-picture') {
            // The Edit Image window sends the picture it shows; the bigger PNG comes straight back.
            const buffer = await readBodyBufferLimited(req, MAX_EDITED_IMAGE_BYTES);
            const ext = extensionForImageMagic(detectImageMagic(buffer));
            const result = await upscalePictureBuffer({
              buffer, ext, scale: url.searchParams.get('scale'),
            });
            res.statusCode = 200;
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Cache-Control', 'no-store');
            res.end(result.buffer);
            return;
          }

          if (req.method === 'POST' && action === 'revert') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await revertImageEdits({
              stagingId: body?.stagingId,
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Method or action not allowed', action });
        } catch (err) {
          const code = err instanceof SyntaxError ? 'INVALID_PARAMS' : (err?.code || null);
          const status = code === 'LOCALHOST_ONLY' ? 403
            : code === 'NOT_FOUND' ? 404
              : code === 'UPSCALER_MISSING' ? 503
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

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

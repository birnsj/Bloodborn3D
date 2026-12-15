/**
 * Dev-only Canvas workspace API: list is via the asset registry; get/save/delete here.
 */
import { isLocalDevHost, readBodyLimited, DEFAULT_JSON_BODY_LIMIT } from './fsSafety.js';
import { deleteCanvasAsset, readCanvasAsset, saveCanvasAsset } from './canvasAssets.js';

const BAD_REQUEST = new Set(['INVALID_CANVAS', 'BODY_TOO_LARGE', 'PATH_TRAVERSAL']);

export function canvasApiPlugin() {
  return {
    name: 'bloodbound-canvas-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/canvas', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Canvas API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'get') {
            sendJson(res, 200, await readCanvasAsset(String(url.searchParams.get('assetId') || '')));
            return;
          }

          if (req.method === 'POST' && action === 'save') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await saveCanvasAsset({
              id: body?.assetId || null,
              canvas: body?.canvas,
            }));
            return;
          }

          if (req.method === 'POST' && action === 'delete') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await deleteCanvasAsset(String(body?.assetId || '')));
            return;
          }

          sendJson(res, 400, { ok: false, error: `Unknown action: ${action}`, code: 'UNKNOWN_ACTION' });
        } catch (err) {
          const code = err?.code || 'SERVER_ERROR';
          const status = code === 'NOT_FOUND' ? 404
            : BAD_REQUEST.has(code) ? 400
              : 500;
          sendJson(res, status, { ok: false, error: err.message || String(err), code });
        }
      });
    },
  };
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

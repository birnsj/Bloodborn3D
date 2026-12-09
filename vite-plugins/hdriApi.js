/**
 * Dev-only multi-site HDRI browse/download API (`apply: 'serve'` only).
 * Sites: Poly Haven, ambientCG. Free CC0 — no key, no spend gate.
 * Also mounted at `/api/polyhaven` for the earlier single-site client.
 */
import { importTextureBuffer } from './assetFileApi.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import {
  downloadHdriCatalog,
  getHdriCatalogFiles,
  listHdriCatalog,
  listHdriSites,
} from '../src/dev/hdriDownload/catalog.js';
import { getHdriSite } from '../src/dev/hdriDownload/shared.js';

function attachMiddleware(server, mountPath) {
  server.middlewares.use(mountPath, async (req, res) => {
    try {
      if (!isLocalDevHost(req)) {
        sendJson(res, 403, {
          ok: false,
          error: 'HDRI download API is restricted to localhost during development',
          code: 'LOCALHOST_ONLY',
        });
        return;
      }

      const url = new URL(req.url || '/', 'http://localhost');
      const action = url.searchParams.get('action') || '';
      const site = url.searchParams.get('site') || 'polyhaven';

      if (req.method === 'GET' && (action === 'sites' || action === 'categories')) {
        const listed = listHdriSites();
        const meta = getHdriSite(site) || listed.sites[0];
        sendJson(res, 200, {
          ok: true,
          sites: listed.sites,
          site: meta.id,
          categories: meta.categories,
          resolutions: meta.resolutions,
        });
        return;
      }

      if (req.method === 'GET' && action === 'list') {
        const category = url.searchParams.get('category') || undefined;
        const search = url.searchParams.get('q') || '';
        const limit = Number(url.searchParams.get('limit')) || 48;
        const offset = Number(url.searchParams.get('offset')) || 0;
        sendJson(res, 200, await listHdriCatalog({
          site,
          category,
          search,
          limit,
          offset,
        }));
        return;
      }

      if (req.method === 'GET' && action === 'files') {
        const id = url.searchParams.get('id') || '';
        sendJson(res, 200, await getHdriCatalogFiles({ site, id }));
        return;
      }

      if (req.method === 'POST' && action === 'download') {
        const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
        sendJson(res, 200, await downloadHdriCatalog({
          site: body?.site || site,
          id: body?.id,
          resolution: body?.resolution,
          importTextureBuffer,
        }));
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Unknown action', code: 'NOT_FOUND' });
    } catch (err) {
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
        return;
      }
      const code = err?.code || 'ERROR';
      const status = code === 'LOCALHOST_ONLY'
        ? 403
        : code === 'BAD_ID' || code === 'BAD_RESOLUTION' || code === 'BAD_SITE' || code === 'INVALID_JSON'
          ? 400
          : code === 'NOT_FOUND' || code === 'NO_HDR'
            ? 404
            : code === 'BODY_TOO_LARGE'
              ? 413
              : 500;
      sendJson(res, status, {
        ok: false,
        error: String(err?.message || err),
        code,
      });
    }
  });
}

export function hdriApiPlugin() {
  return {
    name: 'bloodbound-hdri-api',
    apply: 'serve',
    configureServer(server) {
      attachMiddleware(server, '/api/hdri');
      // Backward-compatible mount used by the first Poly Haven-only client.
      attachMiddleware(server, '/api/polyhaven');
    },
  };
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

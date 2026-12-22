/**
 * Dev-only localhost API for the React file / folder picker.
 */
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import {
  createBrowserFolder,
  defaultBrowserHome,
  listBrowserDir,
  listBrowserRoots,
} from './fsBrowser.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export function fsBrowserApiPlugin() {
  return {
    name: 'bloodbound-fs-browser-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/fs-browser', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'File browser API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && (action === 'roots' || action === '')) {
            sendJson(res, 200, {
              ok: true,
              roots: await listBrowserRoots(),
              home: defaultBrowserHome(),
            });
            return;
          }

          if (req.method === 'GET' && action === 'list') {
            const listing = await listBrowserDir({
              path: url.searchParams.get('path') || '',
              query: url.searchParams.get('query') || '',
            });
            sendJson(res, 200, { ok: true, ...listing });
            return;
          }

          if (req.method === 'POST' && action === 'mkdir') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const created = await createBrowserFolder({
              parent: body?.parent || '',
              name: body?.name || '',
            });
            sendJson(res, 200, { ok: true, ...created });
            return;
          }

          sendJson(res, 404, { ok: false, error: 'Unknown action', code: 'UNKNOWN_ACTION' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          const code = err?.code || 'FS_BROWSER_ERROR';
          const status = code === 'INVALID_PATH' || code === 'INVALID_NAME' || code === 'INVALID_PARENT'
            || code === 'EXISTS'
            ? 400
            : code === 'NOT_FOUND' || code === 'ACCESS_DENIED'
              ? 404
              : 500;
          sendJson(res, status, { ok: false, error: String(err.message || err), code });
        }
      });
    },
  };
}

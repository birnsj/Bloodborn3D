/**
 * Dev-only asset dependency API (`apply: 'serve'`).
 *
 *   GET /api/asset-references   → { ok, graph } for the ACTIVE project, built from disk on each call.
 *
 * Read-only. Localhost-only like every other dev file API. The graph is never stored: see
 * `src/assets/assetDependencies.js`.
 */
import { isLocalDevHost } from './fsSafety.js';
import { getActiveAssetsDir, readRegistry, withRegistryLock } from './assetRegistryCore.js';
import { scanAssetReferences } from './assetReferenceScan.js';
import { CHAR_ROOT } from './charactersApi.js';
import { ANIM_ROOT } from './animationsApi.js';

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export async function buildActiveProjectGraph() {
  // syncDisk so level files created or removed outside the editor are included.
  // The sync can write the registry, so it must not interleave with a move.
  const registry = await withRegistryLock(() => readRegistry({ syncDisk: true }));
  return scanAssetReferences({
    registry,
    assetsDir: getActiveAssetsDir(),
    charactersDir: CHAR_ROOT,
    animationsDir: ANIM_ROOT,
  });
}

export function assetReferencesApiPlugin() {
  return {
    name: 'bloodbound-asset-references-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/asset-references', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Asset references API is restricted to localhost',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method !== 'GET') {
            sendJson(res, 405, { ok: false, error: 'Method not allowed' });
            return;
          }
          sendJson(res, 200, { ok: true, graph: await buildActiveProjectGraph() });
        } catch (err) {
          sendJson(res, 500, { ok: false, error: String(err?.message || err) });
        }
      });
    },
  };
}

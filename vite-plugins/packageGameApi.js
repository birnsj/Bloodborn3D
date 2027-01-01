/**
 * Dev-only Package Game API. Localhost only. One job at a time.
 * Builds with the existing Vite production build, then writes with the existing packager.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageGamePercent } from '../src/editor/packageGame/packageGameProgress.js';
import { assertOutDirWritable, assertSafeOutDir } from '../scripts/lib/gamePackage.mjs';
import { runPackageGameJob } from '../scripts/lib/packageGameJob.mjs';
import { getActiveProject, getAssetsDir } from './projectWorkspace.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';

const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function publicJob(job) {
  if (!job) {
    return { ok: true, state: 'idle', stage: null, message: '', percent: 0, outDir: null, error: null, result: null };
  }
  return {
    ok: true,
    state: job.state,
    stage: job.stage,
    message: job.message,
    percent: job.percent ?? packageGamePercent(job.stage, job.state),
    outDir: job.outDir,
    error: job.error,
    result: job.result,
  };
}

/**
 * @param {{
 *   root?: string,
 *   distDir?: string,
 *   runBuild?: Function,
 *   getAssetsDir?: Function,
 *   getActiveProject?: Function,
 * }} [options]
 */
export function packageGameApiPlugin(options = {}) {
  const root = options.root || TOOL_ROOT;
  let job = null;
  let running = false;

  return {
    name: 'bloodbound-package-game-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/package-game', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Package Game API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && (action === 'status' || action === '')) {
            sendJson(res, 200, publicJob(job));
            return;
          }

          if (req.method === 'POST' && action === 'start') {
            if (running) {
              sendJson(res, 409, {
                ok: false,
                error: 'A package is already being built.',
                code: 'PACKAGE_BUSY',
                ...publicJob(job),
              });
              return;
            }

            let body = {};
            try {
              const raw = await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
              body = raw ? JSON.parse(raw) : {};
            } catch (err) {
              sendJson(res, 400, { ok: false, error: err?.message || 'Invalid request', code: err?.code || 'BAD_REQUEST' });
              return;
            }

            const outDir = String(body.outDir || '').trim();
            if (!outDir) {
              sendJson(res, 400, { ok: false, error: 'Choose a destination folder.', code: 'MISSING_OUT' });
              return;
            }

            const project = (options.getActiveProject || getActiveProject)();
            const assetsDir = (options.getAssetsDir || getAssetsDir)();
            let safeOut;
            try {
              safeOut = assertSafeOutDir(root, outDir, {
                assetsDir,
                projectDir: project?.projectDir || null,
              });
              assertOutDirWritable(safeOut);
            } catch (err) {
              sendJson(res, 400, {
                ok: false,
                error: err?.message || String(err),
                code: 'INVALID_OUT',
              });
              return;
            }

            running = true;
            job = {
              state: 'running',
              stage: 'building',
              message: 'Building the player…',
              percent: packageGamePercent('building'),
              outDir: safeOut,
              error: null,
              result: null,
            };

            void runPackageGameJob({
              root,
              outDir: safeOut,
              assetsDir,
              projectDir: project?.projectDir || null,
              distDir: options.distDir || 'dist',
              runBuild: options.runBuild,
              onProgress: (stage, message) => {
                if (!job) return;
                job.stage = stage;
                job.message = message;
                job.percent = packageGamePercent(stage);
              },
            }).then((result) => {
              job = {
                state: 'ok',
                stage: 'done',
                message: `Package written to ${result.out}`,
                percent: 100,
                outDir: result.out,
                error: null,
                result,
              };
            }).catch((err) => {
              job = {
                state: 'error',
                stage: job?.stage || 'error',
                message: err?.message || String(err),
                percent: job?.percent ?? packageGamePercent(job?.stage),
                outDir: safeOut,
                error: err?.message || String(err),
                result: null,
              };
            }).finally(() => {
              running = false;
            });

            sendJson(res, 202, { ...publicJob(job), ok: true });
            return;
          }

          sendJson(res, 404, { ok: false, error: 'Unknown Package Game action', code: 'UNKNOWN_ACTION' });
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || String(err), code: 'PACKAGE_FAILED' });
        }
      });
    },
  };
}

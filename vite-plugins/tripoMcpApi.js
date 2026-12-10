/**
 * Dev-only Tripo Studio MCP HTTP API (`apply: 'serve'` only).
 * OAuth tokens stay under `.tripo-mcp/` — never expose refresh tokens to the browser.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TRIPO_MCP_SERVER_URL,
  createDefaultTripoMcpFormValues,
  estimateTripoMcpCredits,
} from '../src/providers/tripoMcp/tripoMcpModels.js';
import { normalizeTripoMcpRedirectUrl } from '../src/dev/tripoMcp/tripoMcpAuth.js';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_BY_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
} from '../src/providers/tripo/tripoModels.js';
import { MESHY_HUMAN_HEIGHT_METERS, normalizeMeshyImportGlb } from '../src/dev/mesh/glbPivot.js';
import {
  TripoMcpSessionError,
  approveAndGenerateTripoMcp,
  beginTripoMcpLogin,
  createTripoMcpEstimate,
  defaultTripoMcpStagingRoot,
  ensureTripoMcpStaging,
  finishTripoMcpAuth,
  getTripoMcpJob,
  getTripoMcpStatus,
  logoutTripoMcp,
  nudgeTripoMcpJob,
  loadTripoMcpJobFromDisk,
  recoverLatestTripoMcpJob,
  recoverTripoMcpTask,
  refreshTripoMcpJobNormalize,
  saveTripoMcpReference,
} from '../src/dev/tripoMcp/tripoMcpSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  isLocalDevHost,
  isLocalDevLoopbackHost,
  readBodyBufferLimited,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const STAGING_ROOT = defaultTripoMcpStagingRoot(PROJECT_ROOT);

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(payload);
}

function callbackRedirectUrl(req) {
  const host = req.headers.host || 'localhost:5173';
  // Normalize 127.0.0.1 → localhost so DCR redirect_uris match across Host variants.
  return normalizeTripoMcpRedirectUrl(`http://${host}/api/tripo-mcp?action=oauth-callback`);
}

export function tripoMcpApiPlugin() {
  return {
    name: 'bloodbound-tripo-mcp-api',
    apply: 'serve',
    async configureServer(server) {
      await ensureTripoMcpStaging(STAGING_ROOT);

      server.middlewares.use('/api/tripo-mcp', async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';
          // OAuth IdP → localhost is a top-level cross-site navigation (Sec-Fetch-Site:
          // cross-site). Allow loopback Host only for that GET; all other actions keep the
          // full CSRF-aware gate.
          const localOk = (req.method === 'GET' && action === 'oauth-callback')
            ? isLocalDevLoopbackHost(req)
            : isLocalDevHost(req);
          if (!localOk) {
            sendJson(res, 403, {
              ok: false,
              error: 'Tripo Studio MCP API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }

          const redirectUrl = callbackRedirectUrl(req);

          if (req.method === 'GET' && action === 'oauth-callback') {
            const code = url.searchParams.get('code');
            const error = url.searchParams.get('error');
            res.statusCode = error || !code ? 400 : 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            if (error || !code) {
              const hint = error === 'invalid_state'
                ? '<p>Close this tab, click <strong>Log in…</strong> again in BloodBound, and finish authorize in the new window (do not reuse an old auth tab).</p>'
                : '';
              res.end(`<!doctype html><html><body><h1>Authorization failed</h1><p>${error || 'Missing code'}</p>${hint}</body></html>`);
              return;
            }
            try {
              const finished = await finishTripoMcpAuth(PROJECT_ROOT, redirectUrl, code);
              const status = finished.connected ? 'connected' : 'tokens-saved';
              const note = finished.connected
                ? 'You can close this window — BloodBound will refresh automatically.'
                : 'Tokens saved. Return to BloodBound; it will finish connecting (or click Refresh).';
              res.end(`<!doctype html><html><body>
                <h1>Tripo Studio ${finished.connected ? 'connected' : 'authorized'}</h1>
                <p>${note}</p>
                <script>
                  (function () {
                    var payload = ${JSON.stringify({
                      status,
                      at: Date.now(),
                      connected: Boolean(finished.connected),
                      tokensSaved: true,
                    })};
                    try { localStorage.setItem('bb.tripoMcp.oauth', JSON.stringify(payload)); } catch (e) {}
                    try {
                      var ch = new BroadcastChannel('bloodbound-tripo-mcp-oauth');
                      ch.postMessage(payload);
                      ch.close();
                    } catch (e) {}
                    setTimeout(function () { window.close(); }, 1500);
                  })();
                </script>
              </body></html>`);
            } catch (err) {
              res.statusCode = 500;
              res.end(`<!doctype html><html><body>
                <h1>Authorization error</h1>
                <p>${String(err.message || err).replace(/</g, '&lt;')}</p>
                <p>Close this tab and click Log in… again in BloodBound.</p>
                <script>
                  try {
                    localStorage.setItem('bb.tripoMcp.oauth', JSON.stringify({
                      status: 'failed',
                      at: Date.now(),
                      error: ${JSON.stringify(String(err.message || err))}
                    }));
                  } catch (e) {}
                </script>
              </body></html>`);
            }
            return;
          }

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getTripoMcpStatus(PROJECT_ROOT, redirectUrl));
            return;
          }

          if (req.method === 'GET' && action === 'defaults') {
            sendJson(res, 200, {
              ok: true,
              defaults: createDefaultTripoMcpFormValues(),
              serverUrl: TRIPO_MCP_SERVER_URL,
              localCredits: estimateTripoMcpCredits(createDefaultTripoMcpFormValues()),
            });
            return;
          }

          if (req.method === 'GET' && action === 'recover-latest') {
            const recovered = await recoverLatestTripoMcpJob({ stagingRoot: STAGING_ROOT });
            sendJson(res, 200, recovered);
            return;
          }

          if (req.method === 'GET' && action === 'staging-file') {
            const rel = String(url.searchParams.get('path') || '').trim();
            if (!rel) {
              sendJson(res, 400, { ok: false, error: 'path required', code: 'PATH_REQUIRED' });
              return;
            }
            const full = resolveContainedPath(STAGING_ROOT, rel);
            const raw = await fs.readFile(full);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'model/gltf-binary');
            res.end(raw);
            return;
          }

          if (req.method === 'POST' && action === 'login') {
            sendJson(res, 200, await beginTripoMcpLogin(PROJECT_ROOT, redirectUrl));
            return;
          }

          if (req.method === 'POST' && action === 'logout') {
            sendJson(res, 200, await logoutTripoMcp(PROJECT_ROOT, redirectUrl));
            return;
          }

          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT) || '{}');
            sendJson(res, 200, createTripoMcpEstimate(body.form || body));
            return;
          }

          if (req.method === 'POST' && action === 'generate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT) || '{}');
            const job = await approveAndGenerateTripoMcp({
              projectRoot: PROJECT_ROOT,
              redirectUrl,
              stagingRoot: STAGING_ROOT,
              estimateId: body.estimateId,
              confirmSpend: body.confirmSpend === true,
              referencePath: body.referencePath || null,
              viewPaths: body.viewPaths || null,
              sourceModelId: body.sourceModelId || null,
            });
            sendJson(res, 200, job);
            return;
          }

          if (req.method === 'POST' && action === 'job') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT) || '{}');
            let job = getTripoMcpJob(body.jobId);
            if (!job && body.jobId) {
              // Same job id on disk (no Studio spend) — do not fall back to a different latest.
              job = await loadTripoMcpJobFromDisk(STAGING_ROOT, body.jobId);
              if (job) {
                sendJson(res, 200, { ok: true, job });
                return;
              }
            }
            if (!job && body.taskId) {
              // HMR / restart lost the in-memory job — recover from Studio task id.
              const recovered = await recoverTripoMcpTask({
                projectRoot: PROJECT_ROOT,
                redirectUrl,
                stagingRoot: STAGING_ROOT,
                taskId: body.taskId,
                modeId: body.mode || 'image_to_model',
              });
              sendJson(res, 200, recovered);
              return;
            }
            if (!job) {
              sendJson(res, 404, { ok: false, error: 'Job not found', code: 'JOB_NOT_FOUND' });
              return;
            }
            // Advance stuck "running" jobs when Studio already finished (nested task.status).
            if (job.phase === 'running' || job.phase === 'exporting' || job.phase === 'submitting') {
              job = await nudgeTripoMcpJob(body.jobId, {
                projectRoot: PROJECT_ROOT,
                redirectUrl,
                stagingRoot: STAGING_ROOT,
              }) || job;
            }
            // Re-bake Adult height / Meshy +Z facing when the staged character GLB is outdated.
            if (job.phase === 'succeeded' && job.relativePath) {
              job = await refreshTripoMcpJobNormalize(
                STAGING_ROOT,
                body.jobId,
                body.form || null,
              ) || job;
            }
            sendJson(res, 200, { ok: true, job });
            return;
          }

          if (req.method === 'POST' && action === 'upload-reference') {
            const name = decodeURIComponent(url.searchParams.get('name') || 'reference.png');
            const buf = await readBodyBufferLimited(req, DEFAULT_UPLOAD_LIMIT);
            sendJson(res, 200, await saveTripoMcpReference(STAGING_ROOT, buf, name));
            return;
          }

          if (req.method === 'POST' && action === 'import-mesh') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT) || '{}');
            const relativePath = String(body.relativePath || '').trim();
            if (!relativePath) {
              sendJson(res, 400, { ok: false, error: 'relativePath required', code: 'PATH_REQUIRED' });
              return;
            }
            const full = resolveContainedPath(STAGING_ROOT, relativePath);
            const raw = await fs.readFile(full);
            const assetName = String(body.name || 'Tripo Studio Model').trim() || 'Tripo Studio Model';
            const character = body.character === true;
            const heightMeters = Number(body.heightMeters);
            const targetHeightMeters = Number.isFinite(heightMeters) && heightMeters > 0.1
              ? heightMeters
              : MESHY_HUMAN_HEIGHT_METERS;
            let meshBuffer = raw;
            let pivotMeta = null;
            if (path.extname(relativePath).toLowerCase() === '.glb') {
              try {
                const facingVersion = Number(body.meshyFacingYawVersion) || 0;
                let yawRadians = 0;
                if (character) {
                  if (body.meshyFacingYaw === true && facingVersion >= MESHY_FACING_YAW_VERSION) {
                    yawRadians = 0;
                  } else if (body.meshyFacingYaw === true) {
                    const baked = TRIPO_CHARACTER_YAW_BY_VERSION[facingVersion] ?? 0;
                    yawRadians = TRIPO_CHARACTER_YAW_TO_MESHY - baked;
                  } else {
                    yawRadians = TRIPO_CHARACTER_YAW_TO_MESHY;
                  }
                }
                const normalized = normalizeMeshyImportGlb(raw, {
                  targetHeightMeters,
                  forceHumanScale: character,
                  yawRadians,
                });
                meshBuffer = normalized.buffer;
                pivotMeta = {
                  pivot: normalized.pivot,
                  pivotOffsetMeters: normalized.offset,
                  importScale: normalized.scaleApplied,
                  yawRadians: normalized.yawRadians || 0,
                  sourceHeightMeters: normalized.sourceHeightMeters,
                  targetHeightMeters: normalized.targetHeightMeters,
                  boundingBoxMeters: normalized.boundingBoxMeters,
                  authoredHeightMeters: normalized.boundingBoxMeters?.y ?? null,
                };
              } catch {
                meshBuffer = raw;
              }
            }
            const { importMeshBuffer } = await import('./assetFileApi.js');
            const result = await importMeshBuffer(meshBuffer, {
              name: assetName,
              originalName: path.basename(relativePath) || `${assetName}.glb`,
              folder: body.folder || null,
              tags: ['tripo-studio', 'mcp', 'ai-generated'],
              meta: {
                source: 'tripo-studio-mcp',
                ...(pivotMeta || {}),
              },
            });
            sendJson(res, 200, { ok: true, asset: result.asset || result });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Method or action not allowed', action });
        } catch (err) {
          const status = err instanceof TripoMcpSessionError ? 400 : 500;
          sendJson(res, status, {
            ok: false,
            error: String(err.message || err),
            code: err.code || 'TRIPO_MCP_ERROR',
            details: err.details || null,
          });
        }
      });
    },
  };
}

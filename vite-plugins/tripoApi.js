/**
 * Dev-only Tripo HTTP API. The API key stays in the Tripo CLI store.
 */
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { TripoCliError, defaultTripoStagingRoot, ensureTripoStaging } from '../src/dev/tripo/tripoCli.js';
import {
  MESHY_HUMAN_HEIGHT_METERS,
  glbDocumentHasSkins,
  normalizeMeshyImportGlb,
} from '../src/dev/mesh/glbPivot.js';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_BY_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
} from '../src/providers/tripo/tripoModels.js';
import {
  approveAndGenerateTripo,
  createTripoEstimate,
  getTripoStatus,
  recoverLatestTripoJob,
  startTripoLogin,
  startTripoTopup,
} from '../src/dev/tripo/tripoSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  resolveContainedPath,
} from './fsSafety.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAGING_ROOT = defaultTripoStagingRoot(PROJECT_ROOT);

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function saveReferenceImage({ buffer, filename }) {
  await ensureTripoStaging(STAGING_ROOT);
  const safeName = String(filename || 'reference.png').replace(/[^\w.-]+/g, '_').slice(0, 80);
  const relativePath = path.join('refs', `${Date.now()}_${safeName}`).replace(/\\/g, '/');
  const full = resolveContainedPath(STAGING_ROOT, relativePath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buffer);
  return { relativePath, absolutePath: full };
}

export function tripoApiPlugin() {
  return {
    name: 'bloodbound-tripo-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/tripo', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Tripo API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          const url = new URL(req.url || '/', 'http://localhost');
          const action = url.searchParams.get('action') || '';

          if (req.method === 'GET' && action === 'status') {
            sendJson(res, 200, await getTripoStatus());
            return;
          }
          if (req.method === 'POST' && action === 'recover-job') {
            sendJson(res, 200, await recoverLatestTripoJob({ stagingRoot: STAGING_ROOT }));
            return;
          }
          if (req.method === 'POST' && action === 'login') {
            sendJson(res, 200, await startTripoLogin());
            return;
          }
          if (req.method === 'POST' && action === 'topup') {
            sendJson(res, 200, await startTripoTopup());
            return;
          }
          if (req.method === 'POST' && action === 'estimate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await createTripoEstimate(body));
            return;
          }
          if (req.method === 'POST' && action === 'generate') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            sendJson(res, 200, await approveAndGenerateTripo({
              estimateId: body?.estimateId,
              confirmSpend: body?.confirmSpend === true,
              inputPath: body?.inputPath || '',
              stagingRoot: STAGING_ROOT,
            }));
            return;
          }
          if (req.method === 'POST' && action === 'upload-reference') {
            const buf = await readBodyBufferLimited(req, DEFAULT_UPLOAD_LIMIT);
            const magic = detectImageMagic(buf);
            if (!magic) {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_IMAGE',
                error: 'Reference must be PNG, JPEG, or WebP',
              });
              return;
            }
            const filename = url.searchParams.get('name') || `reference.${extensionForImageMagic(magic)}`;
            const saved = await saveReferenceImage({ buffer: buf, filename });
            sendJson(res, 200, {
              ok: true,
              ...saved,
              previewUrl: `/api/tripo?action=staging-file&path=${encodeURIComponent(saved.relativePath)}`,
            });
            return;
          }
          if (req.method === 'GET' && action === 'staging-file') {
            const rel = url.searchParams.get('path') || '';
            const full = resolveContainedPath(STAGING_ROOT, rel);
            const buf = await fs.readFile(full);
            const ext = path.extname(rel).toLowerCase();
            const type = ext === '.glb'
              ? 'model/gltf-binary'
              : ext === '.gltf'
                ? 'model/gltf+json'
                : ext === '.jpg' || ext === '.jpeg'
                  ? 'image/jpeg'
                  : ext === '.webp'
                    ? 'image/webp'
                    : 'image/png';
            res.statusCode = 200;
            res.setHeader('Content-Type', type);
            res.end(buf);
            return;
          }
          if (req.method === 'POST' && action === 'import-mesh') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            const relativePath = String(body.relativePath || '').trim();
            if (!relativePath) {
              sendJson(res, 400, { ok: false, error: 'relativePath required', code: 'PATH_REQUIRED' });
              return;
            }
            const full = resolveContainedPath(STAGING_ROOT, relativePath);
            const raw = await fs.readFile(full);
            const assetName = String(body.name || 'Tripo Model').trim() || 'Tripo Model';
            const originalName = path.basename(relativePath) || `${assetName}.glb`;
            const character = body.character === true;
            const heightMeters = Number(body.heightMeters);
            const targetHeightMeters = Number.isFinite(heightMeters) && heightMeters > 0.1
              ? heightMeters
              : MESHY_HUMAN_HEIGHT_METERS;
            let meshBuffer = raw;
            let pivotMeta = null;
            if (path.extname(originalName).toLowerCase() === '.glb') {
              try {
                // Same contract as Meshy: feet at the origin, characters at Age height.
                // Staging facing bake versions: apply only the remaining delta on import.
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
            let skinned = false;
            if (path.extname(originalName).toLowerCase() === '.glb') {
              try {
                skinned = glbDocumentHasSkins(meshBuffer);
              } catch {
                skinned = false;
              }
            }
            const { importMeshBuffer } = await import('./assetFileApi.js');
            const result = await importMeshBuffer(meshBuffer, {
              name: assetName,
              originalName,
              folder: body.folder || null,
              tags: skinned ? ['tripo', 'ai-generated', 'rigged'] : ['tripo', 'ai-generated'],
              meta: {
                ...(pivotMeta || {}),
                ...(skinned ? { hasSkinned: true } : {}),
              },
            });
            sendJson(res, 200, { ok: true, asset: result.asset || result, textureFolder: body.textureFolder || null });
            return;
          }
          sendJson(res, 405, { ok: false, error: 'Method or action not allowed', action });
        } catch (err) {
          const code = err instanceof TripoCliError ? 400 : 500;
          sendJson(res, code, {
            ok: false,
            error: String(err.message || err),
            code: err.code || 'TRIPO_ERROR',
          });
        }
      });
    },
  };
}

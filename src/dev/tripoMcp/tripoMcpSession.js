/**
 * Tripo Studio MCP session — connect, estimate, approve, generate, export.
 * Studio credits (not API). Spend gate mirrors Meshy/Tripo CLI patterns.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TRIPO_MCP_SERVER_URL,
  buildTripoMcpToolCall,
  estimateTripoMcpCredits,
  getTripoMcpMode,
  summarizeTripoMcpSettings,
  validateTripoMcpForm,
} from '../../providers/tripoMcp/tripoMcpModels.js';
import { MESHY_FACING_YAW_VERSION } from '../../providers/tripo/tripoModels.js';
import { MESHY_HUMAN_HEIGHT_METERS } from '../mesh/glbPivot.js';
import {
  bakeTripoCharacterGlb,
  isTripoCharacterNormalizeTarget,
} from '../mesh/tripoCharacterNormalize.js';
import {
  copyTrackedSeedFile,
  THREED_API_SEEDS_REPO_ROOT,
  TRIPO_MCP_SEED_GLB_NAME,
  TRIPO_MCP_SEED_JOB_ID,
} from '../mesh/threeDApiSeeds.js';
import { atomicWriteFile, atomicWriteJson } from '../fsAtomicWrite.js';
import {
  createTripoMcpOAuthProvider,
  defaultTripoMcpAuthDir,
  ensureTripoMcpAuthDir,
} from './tripoMcpAuth.js';
import {
  UnauthorizedError,
  callTripoMcpTool,
  createTripoMcpSdkClient,
  createTripoMcpTransport,
  listTripoMcpToolNames,
} from './tripoMcpClient.js';
import { claimSpend } from '../spend/spendGate.js';
import { writeJobRecord } from '../spend/jobRecords.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ESTIMATES = new Map();
const JOBS = new Map();

let authProvider = null;
let mcpClient = null;
let mcpTransport = null;
let lastAuthUrl = null;
let connectedTools = [];

export class TripoMcpSessionError extends Error {
  constructor(code, message, details = null) {
    super(message || code);
    this.name = 'TripoMcpSessionError';
    this.code = code;
    this.details = details;
  }
}

export function defaultTripoMcpStagingRoot(
  projectRoot = path.resolve(__dirname, '../../..'),
) {
  return path.join(projectRoot, '.tripo-mcp-staging');
}

export async function ensureTripoMcpStaging(stagingRoot) {
  await fs.mkdir(stagingRoot, { recursive: true });
  await fs.mkdir(path.join(stagingRoot, 'jobs'), { recursive: true });
  await fs.mkdir(path.join(stagingRoot, 'refs'), { recursive: true });
  return stagingRoot;
}

function tripoMcpJobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

/**
 * Persist a succeeded Studio job so Results survive Vite reload / page refresh
 * (same idea as CLI Tripo `.tripo-staging/jobs/latest.json`).
 */
export async function writeTripoMcpJobSidecar(stagingRoot, job) {
  if (!job?.id) return;
  const dir = tripoMcpJobsDir(stagingRoot);
  const payload = {
    ...job,
    updatedAt: job.updatedAt || Date.now(),
  };
  await writeJobRecord(stagingRoot, job.id, payload);
  await atomicWriteJson(path.join(dir, 'latest.json'), {
    jobId: job.id,
    updatedAt: payload.updatedAt,
  });
}

async function glbExistsForJob(stagingRoot, job) {
  if (!job?.relativePath || !/\.glb$/i.test(job.relativePath)) return false;
  try {
    await fs.access(path.join(stagingRoot, job.relativePath));
    return true;
  } catch {
    return false;
  }
}

async function tryLoadSucceededTripoMcpJob(stagingRoot, raw) {
  if (!raw || raw.phase === 'failed') return null;
  if (!(await glbExistsForJob(stagingRoot, raw))) return null;
  let job = {
    ...raw,
    phase: 'succeeded',
    message: raw.message || 'Done',
  };
  job = await ensureTripoMcpCharacterNormalize(stagingRoot, job);
  JOBS.set(job.id, job);
  await writeTripoMcpJobSidecar(stagingRoot, job);
  return job;
}

/**
 * Load one job by id from disk (sidecar and/or `jobs/{id}.glb`).
 */
export async function loadTripoMcpJobFromDisk(stagingRoot, jobId) {
  if (!stagingRoot || !jobId) return null;
  await ensureTripoMcpStaging(stagingRoot);
  const dir = tripoMcpJobsDir(stagingRoot);
  try {
    const raw = JSON.parse(await fs.readFile(path.join(dir, `${jobId}.json`), 'utf8'));
    const fixed = await tryLoadSucceededTripoMcpJob(stagingRoot, raw);
    if (fixed) return fixed;
  } catch {
    /* try glb */
  }
  const glbRel = path.posix.join('jobs', `${jobId}.glb`);
  try {
    await fs.access(path.join(stagingRoot, glbRel));
  } catch {
    return null;
  }
  return tryLoadSucceededTripoMcpJob(stagingRoot, {
    id: jobId,
    phase: 'succeeded',
    relativePath: glbRel,
    form: { asset_category: 'character', character_age: 'adult', character_height_meters: 1.75 },
    mode: 'image_to_model',
    resultKind: 'mesh',
    message: 'Recovered from staging',
    updatedAt: Date.now(),
    createdAt: Date.now(),
    meshyFacingYaw: false,
    meshyFacingYawVersion: 0,
  });
}

/**
 * Reload the last succeeded Studio mesh from `.tripo-mcp-staging/jobs`
 * (page refresh / Vite restart wipe the in-memory JOBS map).
 */
/**
 * Copy the tracked goblin into Studio staging when nothing has been generated yet.
 */
export async function installTripoMcpSeedJob({
  stagingRoot,
  projectRoot = THREED_API_SEEDS_REPO_ROOT,
} = {}) {
  if (!stagingRoot) return null;
  await ensureTripoMcpStaging(stagingRoot);
  const relativePath = path.posix.join('jobs', `${TRIPO_MCP_SEED_JOB_ID}.glb`);
  const destAbs = path.join(stagingRoot, 'jobs', `${TRIPO_MCP_SEED_JOB_ID}.glb`);
  const copied = await copyTrackedSeedFile({
    fileName: TRIPO_MCP_SEED_GLB_NAME,
    destAbs,
    projectRoot,
  });
  if (!copied) return null;
  const now = Date.now();
  const job = {
    id: TRIPO_MCP_SEED_JOB_ID,
    phase: 'succeeded',
    form: {
      mode: 'image_to_model',
      prompt: 'Repo seed — Tripo Studio goblin',
      asset_category: 'character',
      pose_mode: 'tpose',
      include_objects: false,
      character_age: 'adult',
      character_height_meters: 1.914,
    },
    mode: 'image_to_model',
    credits: 0,
    relativePath,
    resultKind: 'mesh',
    progress: 100,
    message: 'Done',
    seed: true,
    createdAt: now,
    updatedAt: now,
    // Fixture is already Meshy ±Z facing (same as CLI tripo-goblin). Mark current
    // so bake does not apply residual −90° + self-heal (−180° total).
    meshyFacingYaw: true,
    meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
  };
  return tryLoadSucceededTripoMcpJob(stagingRoot, job);
}

/**
 * Reload the last Studio generate. Goblin seed is only the empty-state default
 * until something has been generated.
 */
export async function recoverLatestTripoMcpJob({
  stagingRoot,
  projectRoot = THREED_API_SEEDS_REPO_ROOT,
} = {}) {
  if (!stagingRoot) return { ok: true, job: null };
  await ensureTripoMcpStaging(stagingRoot);
  const dir = tripoMcpJobsDir(stagingRoot);
  const isSeedJob = (job) => (
    job?.seed === true || job?.id === TRIPO_MCP_SEED_JOB_ID
  );

  let jobId = null;
  try {
    const latest = JSON.parse(await fs.readFile(path.join(dir, 'latest.json'), 'utf8'));
    jobId = latest?.jobId || latest?.stagingId || null;
  } catch {
    /* fall through */
  }

  // Discard / restore-seed points latest at the goblin — honor it over older generates.
  if (jobId === TRIPO_MCP_SEED_JOB_ID) {
    const seeded = await installTripoMcpSeedJob({ stagingRoot, projectRoot });
    if (seeded) return { ok: true, job: seeded };
  }

  if (jobId && jobId !== TRIPO_MCP_SEED_JOB_ID) {
    try {
      const raw = JSON.parse(await fs.readFile(path.join(dir, `${jobId}.json`), 'utf8'));
      if (!isSeedJob(raw)) {
        const fixed = await tryLoadSucceededTripoMcpJob(stagingRoot, raw);
        if (fixed) return { ok: true, job: fixed };
      }
    } catch {
      /* try scan */
    }
  }

  let names = [];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json') && n !== 'latest.json');
  } catch {
    names = [];
  }
  let best = null;
  for (const name of names) {
    try {
      const raw = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
      if (!raw?.relativePath || isSeedJob(raw)) continue;
      if (!best || (raw.updatedAt || 0) > (best.updatedAt || 0)) best = raw;
    } catch {
      /* skip */
    }
  }
  if (best) {
    const fixed = await tryLoadSucceededTripoMcpJob(stagingRoot, best);
    if (fixed) return { ok: true, job: fixed };
  }

  // Pre-sidecar generations: pick the newest non-seed GLB still on disk.
  let glbNames = [];
  try {
    glbNames = (await fs.readdir(dir)).filter((n) => {
      if (!/\.glb$/i.test(n)) return false;
      const id = path.basename(n, path.extname(n));
      return id !== TRIPO_MCP_SEED_JOB_ID;
    });
  } catch {
    glbNames = [];
  }
  let newestGlb = null;
  let newestMtime = 0;
  for (const name of glbNames) {
    try {
      const st = await fs.stat(path.join(dir, name));
      if (st.mtimeMs >= newestMtime) {
        newestMtime = st.mtimeMs;
        newestGlb = name;
      }
    } catch {
      /* skip */
    }
  }
  if (newestGlb) {
    const id = path.basename(newestGlb, path.extname(newestGlb));
    const synthesized = {
      id,
      phase: 'succeeded',
      relativePath: path.posix.join('jobs', newestGlb.replace(/\\/g, '/')),
      form: { asset_category: 'character', character_age: 'adult', character_height_meters: 1.75 },
      mode: 'image_to_model',
      resultKind: 'mesh',
      message: 'Recovered from staging',
      updatedAt: newestMtime || Date.now(),
      createdAt: newestMtime || Date.now(),
      meshyFacingYaw: false,
      meshyFacingYawVersion: 0,
    };
    const fixed = await tryLoadSucceededTripoMcpJob(stagingRoot, synthesized);
    if (fixed) return { ok: true, job: fixed };
  }

  const seeded = await installTripoMcpSeedJob({ stagingRoot, projectRoot });
  if (seeded) return { ok: true, job: seeded };
  return { ok: true, job: null };
}

/**
 * Reinstall the tracked Studio goblin and point latest.json at it.
 */
export async function restoreTripoMcpSeedResult({
  stagingRoot,
  projectRoot = THREED_API_SEEDS_REPO_ROOT,
} = {}) {
  if (!stagingRoot) return { ok: true, job: null };
  const seeded = await installTripoMcpSeedJob({ stagingRoot, projectRoot });
  return { ok: true, job: seeded || null };
}

function isTripoMcpCharacterJob(job) {
  const form = job?.form || {};
  return isTripoCharacterNormalizeTarget({
    assetCategory: form.asset_category,
    mode: job?.mode || form.mode,
  });
}

function tripoMcpTargetHeightMeters(job) {
  const form = job?.form || {};
  const ageHeight = Number(form.character_height_meters);
  if (Number.isFinite(ageHeight) && ageHeight > 0.1) return ageHeight;
  return MESHY_HUMAN_HEIGHT_METERS;
}

/**
 * Bake Adult (or Age) height + Meshy facing into a staged Studio GLB.
 * Same {@link bakeTripoCharacterGlb} path as CLI Tripo — idempotent re-run.
 */
export async function ensureTripoMcpCharacterNormalize(stagingRoot, job) {
  if (!job?.relativePath || !/\.glb$/i.test(job.relativePath)) return job;
  if (!isTripoMcpCharacterJob(job)) return job;
  const abs = path.join(stagingRoot, job.relativePath);
  try {
    const raw = await fs.readFile(abs);
    const baked = bakeTripoCharacterGlb(raw, {
      targetHeightMeters: tripoMcpTargetHeightMeters(job),
      meshyFacingYaw: job.meshyFacingYaw,
      meshyFacingYawVersion: job.meshyFacingYawVersion,
    });
    if (baked.changed) await atomicWriteFile(abs, baked.buffer, null);
    return {
      ...job,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
      updatedAt: Date.now(),
    };
  } catch {
    return job;
  }
}

async function finalizeTripoMcpGlbJob(stagingRoot, jobId, patch = {}) {
  const current = JOBS.get(jobId);
  if (!current) return null;
  let next = { ...current, ...patch, updatedAt: Date.now() };
  next = await ensureTripoMcpCharacterNormalize(stagingRoot, next);
  JOBS.set(jobId, next);
  try {
    await writeTripoMcpJobSidecar(stagingRoot, next);
  } catch {
    /* keep in-memory job even if disk write fails */
  }
  return next;
}

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureAuthProvider(projectRoot, redirectUrl) {
  const authDir = await ensureTripoMcpAuthDir(defaultTripoMcpAuthDir(projectRoot));
  if (!authProvider) {
    authProvider = createTripoMcpOAuthProvider({
      authDir,
      redirectUrl,
      onRedirect: (url) => {
        lastAuthUrl = String(url);
      },
    });
  } else {
    authProvider.setRedirectHandler((url) => {
      lastAuthUrl = String(url);
    });
    await authProvider.setRedirectUrl(redirectUrl);
  }
  return authProvider;
}

export async function getTripoMcpStatus(projectRoot, redirectUrl) {
  const tokensPath = path.join(defaultTripoMcpAuthDir(projectRoot), 'tokens.json');
  let hasTokens = false;
  try {
    await fs.access(tokensPath);
    hasTokens = true;
  } catch {
    hasTokens = false;
  }

  if (!hasTokens) {
    return {
      ok: true,
      connected: false,
      serverUrl: TRIPO_MCP_SERVER_URL,
      tools: [],
      creditPool: 'studio',
    };
  }

  try {
    await ensureConnected(projectRoot, redirectUrl);
    return {
      ok: true,
      connected: true,
      serverUrl: TRIPO_MCP_SERVER_URL,
      tools: connectedTools.slice(),
      creditPool: 'studio',
    };
  } catch (err) {
    return {
      ok: true,
      connected: false,
      serverUrl: TRIPO_MCP_SERVER_URL,
      tools: [],
      creditPool: 'studio',
      error: err.message,
      code: err.code || 'STATUS_ERROR',
    };
  }
}

async function ensureConnected(projectRoot, redirectUrl) {
  if (mcpClient && mcpTransport) return mcpClient;
  const provider = await ensureAuthProvider(projectRoot, redirectUrl);
  const client = createTripoMcpSdkClient();
  const transport = createTripoMcpTransport(provider);
  try {
    await client.connect(transport);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw new TripoMcpSessionError(
        'AUTH_REQUIRED',
        'Tripo Studio MCP authorization required — use Log in',
        { authorizationUrl: lastAuthUrl },
      );
    }
    throw err;
  }
  mcpClient = client;
  mcpTransport = transport;
  connectedTools = await listTripoMcpToolNames(client);
  return client;
}

export async function beginTripoMcpLogin(projectRoot, redirectUrl) {
  await resetMcpConnection();
  lastAuthUrl = null;
  const provider = await ensureAuthProvider(projectRoot, redirectUrl);
  // Access-only tokens (no refresh) die in ~15m. Clear them so Log in starts a
  // clean authorize that can request offline_access / refresh_token.
  const existing = await provider.tokens();
  if (existing && !existing.refresh_token) {
    await provider.clearTokens();
  }
  // New state every Log in — Tripo returns error=invalid_state if authorize reuses a spent state.
  await provider.rotateOAuthState();
  const client = createTripoMcpSdkClient();
  const transport = createTripoMcpTransport(provider);
  // Keep transport so oauth-callback can call finishAuth on the same instance.
  mcpTransport = transport;
  try {
    await client.connect(transport);
    mcpClient = client;
    connectedTools = await listTripoMcpToolNames(client);
    return {
      ok: true,
      connected: true,
      tools: connectedTools.slice(),
      alreadyAuthorized: true,
    };
  } catch (err) {
    if (err instanceof UnauthorizedError || lastAuthUrl) {
      return {
        ok: true,
        connected: false,
        needsAuth: true,
        authorizationUrl: lastAuthUrl || null,
        message: 'Open the authorization URL, then return here — connection finishes on callback.',
      };
    }
    mcpTransport = null;
    throw err;
  }
}

export async function finishTripoMcpAuth(projectRoot, redirectUrl, authorizationCode) {
  if (!authorizationCode) {
    throw new TripoMcpSessionError('MISSING_CODE', 'OAuth authorization code is required');
  }
  const provider = await ensureAuthProvider(projectRoot, redirectUrl);
  // Transport must exist from beginLogin, or create a fresh one to finishAuth.
  let transport = mcpTransport;
  if (!transport) {
    transport = createTripoMcpTransport(provider);
  }
  // Exchanges the code and persists tokens. Even if the follow-up MCP connect fails,
  // tokens on disk let the editor Refresh / poll to finish connecting.
  await transport.finishAuth(String(authorizationCode));
  await resetMcpConnection({ keepAuthProvider: true });
  try {
    const client = createTripoMcpSdkClient();
    const nextTransport = createTripoMcpTransport(provider);
    await client.connect(nextTransport);
    mcpClient = client;
    mcpTransport = nextTransport;
    connectedTools = await listTripoMcpToolNames(client);
    return {
      ok: true,
      connected: true,
      tokensSaved: true,
      tools: connectedTools.slice(),
    };
  } catch (err) {
    return {
      ok: true,
      connected: false,
      tokensSaved: true,
      tools: [],
      connectError: err?.message || String(err),
    };
  }
}

export async function logoutTripoMcp(projectRoot, redirectUrl) {
  await resetMcpConnection();
  const provider = await ensureAuthProvider(projectRoot, redirectUrl);
  await provider.clear();
  authProvider = null;
  return { ok: true, connected: false };
}

async function resetMcpConnection({ keepAuthProvider = false } = {}) {
  try {
    await mcpTransport?.close?.();
  } catch {
    // ignore
  }
  mcpClient = null;
  mcpTransport = null;
  connectedTools = [];
  if (!keepAuthProvider) {
    // keep disk tokens unless logout clears them
  }
}

const ESTIMATE_TTL_MS = 30 * 60 * 1000;

export function createTripoMcpEstimate(formInput = {}) {
  const validated = validateTripoMcpForm(formInput);
  if (!validated.ok) {
    throw new TripoMcpSessionError(validated.code, validated.error);
  }
  const quote = estimateTripoMcpCredits(validated.form);
  const estimateId = newId('est');
  const record = {
    estimateId,
    createdAt: Date.now(),
    form: validated.form,
    credits: quote.credits,
    breakdown: quote.breakdown,
    summary: summarizeTripoMcpSettings(validated.form),
    note: quote.note,
    currency: quote.currency,
  };
  ESTIMATES.set(estimateId, record);
  return { ok: true, ...record };
}

/** Keeps the job on disk while it runs; `latest.json` still points at the last good result. */
async function recordTripoMcpJob(stagingRoot, jobId) {
  const job = JOBS.get(jobId);
  if (!job) return;
  const record = { ...job, updatedAt: Date.now() };
  delete record.startData;
  await writeJobRecord(stagingRoot, jobId, record);
}

function patchJob(jobId, patch) {
  const prev = JOBS.get(jobId);
  if (!prev) return null;
  const next = { ...prev, ...patch };
  JOBS.set(jobId, next);
  return next;
}

/**
 * Finish poll / export / download in the background so the HTTP generate
 * response can return as soon as Studio accepts the task (UI can poll).
 */
async function continueTripoMcpJob({
  projectRoot,
  redirectUrl,
  stagingRoot,
  jobId,
  estimateId,
  built,
  form,
  mode,
  resolvedSourceModelId,
}) {
  const client = await ensureConnected(projectRoot, redirectUrl);
  const job = JOBS.get(jobId);
  if (!job) return;

  try {
    if (built.isExport || mode.id === 'convert') {
      patchJob(jobId, { message: 'Exporting…', phase: 'running' });
      const exportTaskId = job.taskId;
      const exportId = await pollExport(client, exportTaskId, job.startData || {});
      patchJob(jobId, { exportId, modelId: resolvedSourceModelId, message: 'Downloading…' });
      const downloadUrl = await resolveExportDownloadUrl(client, exportId);
      const ext = String(form.export_format || 'glb').toLowerCase();
      const outPath = path.join(stagingRoot, 'jobs', `${jobId}.${ext === 'gltf' ? 'glb' : ext}`);
      await downloadToFile(downloadUrl, outPath);
      await finalizeTripoMcpGlbJob(stagingRoot, jobId, {
        relativePath: path.relative(stagingRoot, outPath).replace(/\\/g, '/'),
        phase: 'succeeded',
        message: 'Done',
        progress: 100,
      });
      ESTIMATES.delete(estimateId);
      return;
    }

    if (mode.result === 'image') {
      patchJob(jobId, { message: 'Image task running…' });
      await pollImageTask(client, job.taskId, {
        onTick: (data) => {
          patchJob(jobId, {
            message: data?.message || data?.status || 'Image task running…',
            progress: readProgressPercent(data),
          });
        },
      });
      patchJob(jobId, {
        phase: 'succeeded',
        resultKind: 'image',
        message: 'Done',
        progress: 100,
      });
      ESTIMATES.delete(estimateId);
      return;
    }

    patchJob(jobId, { message: 'Studio generating mesh…' });
    const modelIds = await pollModelTask(client, job.taskId, {
      onTick: (data) => {
        patchJob(jobId, {
          message: data?.message || data?.status || 'Studio generating mesh…',
          progress: readProgressPercent(data),
        });
      },
    });
    const modelId = modelIds[0];
    if (!modelId) {
      throw new TripoMcpSessionError('NO_MODEL_ID', 'Succeeded task had no model_ids');
    }
    patchJob(jobId, { modelId, message: 'Fetching preview…' });

    const asset = await callTripoMcpTool(client, 'tripo_get_model_asset', { model_id: modelId });
    if (asset.ok && asset.data?.image_url) {
      patchJob(jobId, { previewUrl: asset.data.image_url });
    }

    if (built.exportAfter) {
      patchJob(jobId, { message: 'Exporting GLB…', phase: 'exporting' });
      const exportStarted = await callTripoMcpTool(client, 'tripo_export_model', {
        source_model_id: modelId,
        format: 'glb',
        idempotency_key: newId('exp'),
      });
      if (!exportStarted.ok) {
        throw new TripoMcpSessionError('EXPORT_FAILED', exportStarted.error || 'Export failed');
      }
      const exportTaskId = extractTaskId(exportStarted.data) || exportStarted.data?.task_id;
      const exportId = await pollExport(client, exportTaskId, exportStarted.data);
      patchJob(jobId, { exportId, message: 'Downloading GLB…' });
      const downloadUrl = await resolveExportDownloadUrl(client, exportId);
      const glbPath = path.join(stagingRoot, 'jobs', `${jobId}.glb`);
      await downloadToFile(downloadUrl, glbPath);
      await finalizeTripoMcpGlbJob(stagingRoot, jobId, {
        relativePath: path.relative(stagingRoot, glbPath).replace(/\\/g, '/'),
        phase: 'succeeded',
        message: 'Done',
        progress: 100,
      });
    } else {
      patchJob(jobId, { phase: 'succeeded', message: 'Done', progress: 100 });
    }
    ESTIMATES.delete(estimateId);
  } catch (err) {
    patchJob(jobId, {
      phase: 'failed',
      error: err?.message || String(err),
      errorCode: err?.code || 'GENERATE_FAILED',
      message: err?.message || 'Failed',
    });
    await recordTripoMcpJob(stagingRoot, jobId).catch(() => {});
  }
}

export async function approveAndGenerateTripoMcp({
  projectRoot,
  redirectUrl,
  stagingRoot,
  estimateId,
  confirmSpend = false,
  referencePath = null,
  viewPaths = null,
  sourceModelId = null,
}) {
  const spend = claimSpend({
    estimates: ESTIMATES,
    estimateId,
    confirmSpend,
    createError: (code, message) => new TripoMcpSessionError(code, message),
    ttlMs: ESTIMATE_TTL_MS,
    codes: { APPROVAL_REQUIRED: 'SPEND_NOT_CONFIRMED' },
    messages: { APPROVAL_REQUIRED: 'Generation requires confirmSpend: true after Estimate' },
  });
  const est = spend.record;
  const client = await spend.preflight(async () => {
    const connected = await ensureConnected(projectRoot, redirectUrl);
    await ensureTripoMcpStaging(stagingRoot);
    return connected;
  });

  const form = est.form;
  const mode = getTripoMcpMode(form.mode);
  const jobId = newId('job');
  const idempotencyKey = newId('idem');
  const resolvedSourceModelId = sourceModelId
    || form.source_model_id
    || findLatestSucceededModelId();
  const job = {
    id: jobId,
    estimateId,
    phase: 'submitting',
    form,
    mode: mode.id,
    credits: est.credits,
    createdAt: Date.now(),
    taskId: null,
    modelId: null,
    exportId: null,
    relativePath: null,
    previewUrl: null,
    resultKind: mode.result,
    progress: null,
    message: 'Starting…',
    error: null,
  };
  JOBS.set(jobId, job);

  try {
    let imageKey = null;
    /** @type {{ front?: string, left?: string, right?: string, back?: string }|null} */
    let viewKeys = null;

    if (mode.needsImage || (mode.id === 'texture' && referencePath)) {
      if (!referencePath) {
        throw new TripoMcpSessionError('MISSING_REFERENCE', `${mode.label} needs a reference image`);
      }
      patchJob(jobId, { message: 'Uploading reference…' });
      imageKey = await uploadReferenceImage(client, referencePath);
    }
    if (mode.needsMultiview) {
      const paths = viewPaths || {};
      const frontPath = paths.front || referencePath;
      if (!frontPath) {
        throw new TripoMcpSessionError('MISSING_FRONT', 'Multiview to 3D needs a front view image');
      }
      patchJob(jobId, { message: 'Uploading multiview images…' });
      viewKeys = {
        front: await uploadReferenceImage(client, frontPath),
      };
      for (const side of ['left', 'right', 'back']) {
        if (paths[side]) {
          viewKeys[side] = await uploadReferenceImage(client, paths[side]);
        }
      }
    }

    const built = buildTripoMcpToolCall({
      form,
      idempotencyKey,
      sourceModelId: resolvedSourceModelId,
      imageKey,
      viewKeys,
    });
    if (!built.ok) {
      throw new TripoMcpSessionError(built.code, built.error);
    }

    patchJob(jobId, { message: `Calling ${mode.label}…` });
    // Written before the paid call: if it cannot be, nothing is sent.
    await recordTripoMcpJob(stagingRoot, jobId);
    spend.send();
    const started = await callTripoMcpTool(client, built.toolName, built.args);
    if (!started.ok) {
      throw new TripoMcpSessionError('GENERATE_FAILED', started.error || `${mode.label} failed`);
    }

    const taskId = extractTaskId(started.data) || started.data?.task_id || null;
    if (!taskId && !(built.isExport || mode.id === 'convert')) {
      throw new TripoMcpSessionError(
        'NO_TASK_ID',
        'MCP generate response did not include a task_id',
        started.data,
      );
    }

    patchJob(jobId, {
      taskId,
      phase: 'running',
      message: 'Studio accepted the task — generating…',
      startData: started.data || null,
    });
    spend.confirm();
    await recordTripoMcpJob(stagingRoot, jobId).catch(() => {});

    // Continue poll/export off the request so the editor can show progress.
    void continueTripoMcpJob({
      projectRoot,
      redirectUrl,
      stagingRoot,
      jobId,
      estimateId,
      built,
      form,
      mode,
      resolvedSourceModelId,
    });

    return { ok: true, async: true, job: getTripoMcpJob(jobId) };
  } catch (err) {
    // `spent` is set just before the paid call; before that nothing was sent.
    if (est.spent) spend.ambiguous(err);
    else spend.release();
    patchJob(jobId, {
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'GENERATE_FAILED',
      message: err.message,
    });
    throw err;
  }
}

function findLatestSucceededModelId() {
  let latest = null;
  let latestAt = 0;
  for (const job of JOBS.values()) {
    if (job.phase === 'succeeded' && job.modelId && job.createdAt >= latestAt) {
      latest = job.modelId;
      latestAt = job.createdAt;
    }
  }
  return latest;
}

async function resolveExportDownloadUrl(client, exportId) {
  const exportMeta = await callTripoMcpTool(client, 'tripo_get_model_export', {
    export_id: exportId,
  });
  if (!exportMeta.ok) {
    throw new TripoMcpSessionError('EXPORT_LOOKUP_FAILED', exportMeta.error || 'Export lookup failed');
  }
  const downloadUrl = exportMeta.data?.download_url
    || exportMeta.data?.task?.download_url
    || exportMeta.data?.export?.download_url;
  if (!downloadUrl) {
    throw new TripoMcpSessionError(
      'NO_DOWNLOAD_URL',
      'Export succeeded but no download_url was returned',
      exportMeta.data,
    );
  }
  return downloadUrl;
}

/**
 * Tripo MCP wraps task payloads as `{ task: { status, model_ids, ... } }`.
 * Flatten so pollers can read status / model_ids at the top level.
 */
export function unwrapTripoMcpTaskPayload(data) {
  if (!data || typeof data !== 'object') return {};
  if (data.task && typeof data.task === 'object') {
    return { ...data, ...data.task };
  }
  if (data.export && typeof data.export === 'object') {
    return { ...data, ...data.export };
  }
  return { ...data };
}

function readProgressPercent(data) {
  const flat = unwrapTripoMcpTaskPayload(data);
  const raw = flat.progress ?? flat.percent ?? flat.percentage ?? flat.progress_percent;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n <= 1 ? n * 100 : n)));
}

function taskPhase(data) {
  const flat = unwrapTripoMcpTaskPayload(data);
  return String(flat.status || flat.phase || flat.state || '').toLowerCase();
}

function taskModelIds(data) {
  const flat = unwrapTripoMcpTaskPayload(data);
  if (Array.isArray(flat.model_ids) && flat.model_ids.length) return flat.model_ids;
  if (Array.isArray(flat.modelIds) && flat.modelIds.length) return flat.modelIds;
  if (flat.model_id) return [flat.model_id];
  return [];
}

function isTerminalSuccess(phase) {
  return ['succeeded', 'success', 'completed', 'done'].includes(phase);
}

function isTerminalFailure(phase) {
  return ['failed', 'error', 'cancelled', 'canceled'].includes(phase);
}

async function pollImageTask(client, taskId, { timeoutMs = 10 * 60 * 1000, onTick = null } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const status = await callTripoMcpTool(client, 'tripo_get_image_task', { task_id: taskId });
    if (!status.ok) {
      throw new TripoMcpSessionError('POLL_FAILED', status.error || 'Failed to poll image task');
    }
    const data = unwrapTripoMcpTaskPayload(status.data);
    if (typeof onTick === 'function') onTick(data);
    const phase = taskPhase(data);
    if (isTerminalSuccess(phase)) {
      return data;
    }
    if (isTerminalFailure(phase)) {
      throw new TripoMcpSessionError(
        'TASK_FAILED',
        data.error || data.message || `Image task ${phase}`,
        data,
      );
    }
    await sleep(4000);
  }
  throw new TripoMcpSessionError('POLL_TIMEOUT', 'Timed out waiting for Tripo Studio image task');
}

export function getTripoMcpJob(jobId) {
  const job = JOBS.get(jobId);
  if (!job) return null;
  return { ...job };
}

/**
 * Re-apply Adult height + facing bake on an already-succeeded staged GLB
 * (facing version bumps / Age changes / first open of an old Studio export).
 */
export async function refreshTripoMcpJobNormalize(stagingRoot, jobId, formPatch = null) {
  const job = JOBS.get(jobId);
  if (!job?.relativePath) return job ? { ...job } : null;
  let next = { ...job };
  if (formPatch && typeof formPatch === 'object') {
    next = { ...next, form: { ...(next.form || {}), ...formPatch } };
  }
  next = await ensureTripoMcpCharacterNormalize(stagingRoot, next);
  JOBS.set(jobId, next);
  try {
    await writeTripoMcpJobSidecar(stagingRoot, next);
  } catch {
    /* ignore */
  }
  return { ...next };
}

/**
 * Rebuild a succeeded Studio task into a local job + GLB (when in-memory job was lost
 * after HMR, or the UI poller never saw nested task.status).
 */
export async function recoverTripoMcpTask({
  projectRoot,
  redirectUrl,
  stagingRoot,
  taskId,
  modeId = 'image_to_model',
} = {}) {
  if (!taskId) {
    throw new TripoMcpSessionError('MISSING_TASK', 'taskId is required to recover a Studio job');
  }
  const client = await ensureConnected(projectRoot, redirectUrl);
  await ensureTripoMcpStaging(stagingRoot);
  const status = await callTripoMcpTool(client, 'tripo_get_model_task', { task_id: taskId });
  if (!status.ok) {
    throw new TripoMcpSessionError('RECOVER_FAILED', status.error || 'Could not look up Studio task');
  }
  const data = unwrapTripoMcpTaskPayload(status.data);
  const phase = taskPhase(data);
  if (!isTerminalSuccess(phase)) {
    throw new TripoMcpSessionError(
      'TASK_NOT_READY',
      `Studio task is still "${phase || 'unknown'}" — wait and try again`,
      data,
    );
  }
  const modelId = taskModelIds(data)[0];
  if (!modelId) {
    throw new TripoMcpSessionError('NO_MODEL_ID', 'Succeeded task had no model_ids', data);
  }
  const mode = getTripoMcpMode(modeId);
  const jobId = newId('job');
  const job = {
    id: jobId,
    estimateId: null,
    phase: 'exporting',
    form: { mode: mode.id },
    mode: mode.id,
    credits: null,
    createdAt: Date.now(),
    taskId,
    modelId,
    exportId: null,
    relativePath: null,
    previewUrl: null,
    resultKind: mode.result,
    progress: 100,
    message: 'Recovering finished Studio task…',
    error: null,
  };
  JOBS.set(jobId, job);

  const asset = await callTripoMcpTool(client, 'tripo_get_model_asset', { model_id: modelId });
  if (asset.ok && asset.data?.image_url) {
    patchJob(jobId, { previewUrl: asset.data.image_url });
  }

  const exportStarted = await callTripoMcpTool(client, 'tripo_export_model', {
    source_model_id: modelId,
    format: 'glb',
    idempotency_key: newId('exp'),
  });
  if (!exportStarted.ok) {
    patchJob(jobId, {
      phase: 'failed',
      error: exportStarted.error || 'Export failed',
      errorCode: 'EXPORT_FAILED',
    });
    throw new TripoMcpSessionError('EXPORT_FAILED', exportStarted.error || 'Export failed');
  }
  const exportTaskId = extractTaskId(exportStarted.data) || exportStarted.data?.task_id;
  const exportId = await pollExport(client, exportTaskId, exportStarted.data);
  const downloadUrl = await resolveExportDownloadUrl(client, exportId);
  const glbPath = path.join(stagingRoot, 'jobs', `${jobId}.glb`);
  await downloadToFile(downloadUrl, glbPath);
  await finalizeTripoMcpGlbJob(stagingRoot, jobId, {
    exportId,
    relativePath: path.relative(stagingRoot, glbPath).replace(/\\/g, '/'),
    phase: 'succeeded',
    message: 'Done',
    progress: 100,
  });
  return { ok: true, job: getTripoMcpJob(jobId) };
}

const JOB_NUDGE_INFLIGHT = new Set();

/**
 * If a job is stuck in running after Studio already finished (e.g. nested
 * `task.status` was not read), advance export/download on the next UI poll.
 */
export async function nudgeTripoMcpJob(jobId, {
  projectRoot,
  redirectUrl,
  stagingRoot,
} = {}) {
  const job = JOBS.get(jobId);
  if (!job) return null;
  if (job.phase === 'succeeded' || job.phase === 'failed') return { ...job };
  if (!job.taskId || !projectRoot) return { ...job };
  if (JOB_NUDGE_INFLIGHT.has(jobId)) return { ...job };

  JOB_NUDGE_INFLIGHT.add(jobId);
  try {
    const client = await ensureConnected(projectRoot, redirectUrl);
    const status = await callTripoMcpTool(client, 'tripo_get_model_task', { task_id: job.taskId });
    if (!status.ok) return { ...JOBS.get(jobId) };
    const data = unwrapTripoMcpTaskPayload(status.data);
    const phase = taskPhase(data);
    patchJob(jobId, {
      message: data.message || data.status || job.message,
      progress: readProgressPercent(data),
    });
    if (isTerminalFailure(phase)) {
      patchJob(jobId, {
        phase: 'failed',
        error: data.error || data.message || `Task ${phase}`,
        errorCode: 'TASK_FAILED',
        message: data.error || `Task ${phase}`,
      });
      return { ...JOBS.get(jobId) };
    }
    if (!isTerminalSuccess(phase)) return { ...JOBS.get(jobId) };

    const modelIds = taskModelIds(data);
    const modelId = modelIds[0] || job.modelId;
    if (!modelId) {
      patchJob(jobId, {
        phase: 'failed',
        error: 'Task succeeded without model_ids',
        errorCode: 'NO_MODEL_ID',
      });
      return { ...JOBS.get(jobId) };
    }

    // Studio mesh is done — finish export path (same as continueTripoMcpJob tail).
    patchJob(jobId, { modelId, message: 'Fetching preview…', phase: 'exporting' });
    const asset = await callTripoMcpTool(client, 'tripo_get_model_asset', { model_id: modelId });
    if (asset.ok && asset.data?.image_url) {
      patchJob(jobId, { previewUrl: asset.data.image_url });
    }
    if (job.resultKind !== 'image') {
      patchJob(jobId, { message: 'Exporting GLB…' });
      const exportStarted = await callTripoMcpTool(client, 'tripo_export_model', {
        source_model_id: modelId,
        format: 'glb',
        idempotency_key: newId('exp'),
      });
      if (!exportStarted.ok) {
        throw new TripoMcpSessionError('EXPORT_FAILED', exportStarted.error || 'Export failed');
      }
      const exportTaskId = extractTaskId(exportStarted.data) || exportStarted.data?.task_id;
      const exportId = await pollExport(client, exportTaskId, exportStarted.data);
      patchJob(jobId, { exportId, message: 'Downloading GLB…' });
      const downloadUrl = await resolveExportDownloadUrl(client, exportId);
      const glbPath = path.join(stagingRoot, 'jobs', `${jobId}.glb`);
      await downloadToFile(downloadUrl, glbPath);
      await finalizeTripoMcpGlbJob(stagingRoot, jobId, {
        relativePath: path.relative(stagingRoot, glbPath).replace(/\\/g, '/'),
        phase: 'succeeded',
        message: 'Done',
        progress: 100,
      });
    } else {
      patchJob(jobId, { phase: 'succeeded', message: 'Done', progress: 100 });
    }
    if (job.estimateId) ESTIMATES.delete(job.estimateId);
    return { ...JOBS.get(jobId) };
  } catch (err) {
    patchJob(jobId, {
      phase: 'failed',
      error: err?.message || String(err),
      errorCode: err?.code || 'NUDGE_FAILED',
      message: err?.message || 'Failed',
    });
    return { ...JOBS.get(jobId) };
  } finally {
    JOB_NUDGE_INFLIGHT.delete(jobId);
  }
}

async function uploadReferenceImage(client, filePath) {
  const buf = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = ext === '.jpg' || ext === '.jpeg'
    ? 'image/jpeg'
    : ext === '.webp'
      ? 'image/webp'
      : 'image/png';
  const grant = await callTripoMcpTool(client, 'tripo_create_image_upload_grant', {
    content_type: contentType,
    size_bytes: buf.byteLength,
  });
  if (!grant.ok) {
    throw new TripoMcpSessionError('UPLOAD_GRANT_FAILED', grant.error || 'Image upload grant failed');
  }
  const upload = grant.data?.upload_grant || grant.data;
  const uploadUrl = upload?.upload_url;
  const objectKey = upload?.object_key || grant.data?.object_key;
  const headers = { ...(upload?.required_headers || {}) };
  if (!headers['Content-Type'] && !headers['content-type']) {
    headers['Content-Type'] = contentType;
  }
  if (!uploadUrl || !objectKey) {
    throw new TripoMcpSessionError(
      'UPLOAD_GRANT_INVALID',
      'Upload grant missing upload_url or object_key',
      grant.data,
    );
  }
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers,
    body: buf,
    redirect: 'error',
  });
  if (!putRes.ok) {
    throw new TripoMcpSessionError(
      'UPLOAD_PUT_FAILED',
      `Image upload PUT failed (${putRes.status})`,
    );
  }
  return objectKey;
}

function extractTaskId(data) {
  if (!data || typeof data !== 'object') return null;
  return data.task_id
    || data.taskId
    || data.task?.task_id
    || data.id
    || null;
}

async function pollModelTask(client, taskId, { timeoutMs = 10 * 60 * 1000, onTick = null } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const status = await callTripoMcpTool(client, 'tripo_get_model_task', { task_id: taskId });
    if (!status.ok) {
      throw new TripoMcpSessionError('POLL_FAILED', status.error || 'Failed to poll model task');
    }
    let data = unwrapTripoMcpTaskPayload(status.data);
    try {
      const prog = await callTripoMcpTool(client, 'tripo_get_model_task_progress', { task_id: taskId });
      if (prog.ok && prog.data) {
        data = unwrapTripoMcpTaskPayload({ ...data, ...unwrapTripoMcpTaskPayload(prog.data) });
      }
    } catch {
      // Progress tool is optional.
    }
    if (typeof onTick === 'function') onTick(data);
    const phase = taskPhase(data);
    if (isTerminalSuccess(phase)) {
      const ids = taskModelIds(data);
      if (ids.length) return ids;
      throw new TripoMcpSessionError('NO_MODEL_ID', 'Task succeeded without model_ids', data);
    }
    if (isTerminalFailure(phase)) {
      throw new TripoMcpSessionError(
        'TASK_FAILED',
        data.error || data.message || `Model task ${phase}`,
        data,
      );
    }
    await sleep(4000);
  }
  throw new TripoMcpSessionError('POLL_TIMEOUT', 'Timed out waiting for Tripo Studio model task');
}

async function pollExport(client, exportTaskId, startData, { timeoutMs = 5 * 60 * 1000 } = {}) {
  // Some responses already include export_id.
  const startFlat = unwrapTripoMcpTaskPayload(startData);
  const immediate = startFlat.export_id || startData?.export_id || startData?.task?.export_id;
  if (immediate && !exportTaskId) return immediate;

  const started = Date.now();
  let taskId = exportTaskId;
  while (Date.now() - started < timeoutMs) {
    if (!taskId && immediate) return immediate;
    if (taskId) {
      // Export may share get_model_task or a dedicated poll — try get_model_export if we already have id.
      const asExport = await callTripoMcpTool(client, 'tripo_get_model_export', {
        export_id: taskId,
      });
      const exportFlat = unwrapTripoMcpTaskPayload(asExport.data);
      if (asExport.ok && (exportFlat.download_url || isTerminalSuccess(taskPhase(exportFlat)))) {
        return taskId;
      }
      const status = await callTripoMcpTool(client, 'tripo_get_model_task', { task_id: taskId });
      if (status.ok) {
        const data = unwrapTripoMcpTaskPayload(status.data);
        const phase = taskPhase(data);
        const exportId = data.export_id;
        if (exportId && isTerminalSuccess(phase)) {
          return exportId;
        }
        if (isTerminalFailure(phase)) {
          throw new TripoMcpSessionError('EXPORT_TASK_FAILED', data.error || 'Export task failed', data);
        }
      }
    }
    await sleep(3000);
  }
  if (immediate) return immediate;
  throw new TripoMcpSessionError('EXPORT_TIMEOUT', 'Timed out waiting for Tripo Studio export');
}

async function downloadToFile(url, destPath) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new TripoMcpSessionError('DOWNLOAD_FAILED', `Download failed (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100) {
    throw new TripoMcpSessionError('DOWNLOAD_EMPTY', 'Downloaded file is too small to be a GLB');
  }
  await atomicWriteFile(destPath, buf, null);
}

export async function saveTripoMcpReference(stagingRoot, buffer, filename = 'reference.png') {
  await ensureTripoMcpStaging(stagingRoot);
  const safe = String(filename || 'reference.png').replace(/[^\w.-]+/g, '_');
  const dest = path.join(stagingRoot, 'refs', `${Date.now()}_${safe}`);
  await atomicWriteFile(dest, buffer, null);
  return {
    ok: true,
    absolutePath: dest,
    relativePath: path.relative(stagingRoot, dest).replace(/\\/g, '/'),
  };
}

/** Test helper — clear in-memory estimates/jobs. */
export function clearTripoMcpSessionState() {
  ESTIMATES.clear();
  JOBS.clear();
}

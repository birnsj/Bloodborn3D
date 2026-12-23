/**
 * Estimate → approve → one generate. A spent estimate cannot be reused.
 * Prefer `tripo make --dry-run` credits when the mode is a generation make;
 * otherwise use the published list price (never invent a zero).
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  TripoCliError,
  beginTripoLogin,
  beginTripoTopup,
  buildTripoArgv,
  buildTripoFbxToGlbArgv,
  buildTripoImagePrepArgv,
  defaultTripoStagingRoot,
  ensureTripoStaging,
  finishTripoLogin,
  runTripo,
  runTripoMakeDryRun,
  tripoWhoami,
} from './tripoCli.js';
import { getTripoMode } from '../../providers/tripo/tripoModes.js';
import {
  MESHY_FACING_YAW_VERSION,
  sanitizeTripoFormForModel,
} from '../../providers/tripo/tripoModels.js';
import { tripoCharacterImagePrep } from '../../providers/tripo/tripoFormSchema.js';
import { MESHY_HUMAN_HEIGHT_METERS } from '../mesh/glbPivot.js';
import {
  bakeTripoCharacterGlb,
  isTripoCharacterNormalizeTarget,
} from '../mesh/tripoCharacterNormalize.js';
import { atomicWriteJson } from '../fsAtomicWrite.js';
import { claimSpend } from '../spend/spendGate.js';
import { writeJobRecord } from '../spend/jobRecords.js';
import {
  copyTrackedSeedFile,
  TRIPO_SEED_GLB_NAME,
  TRIPO_SEED_PREVIEW_NAME,
} from '../mesh/threeDApiSeeds.js';

const estimates = new Map();
let pendingLogin = null;

function jobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

/** One job's file, without moving the "latest result" pointer. */
async function writeTripoJobRecord(stagingRoot, job) {
  const id = job.stagingId || job.estimateId;
  if (!id) return;
  await writeJobRecord(stagingRoot, id, job);
}

async function writeTripoJobSidecar(stagingRoot, job) {
  const dir = jobsDir(stagingRoot);
  const id = job.stagingId || job.estimateId;
  if (!id) return;
  await writeTripoJobRecord(stagingRoot, job);
  await atomicWriteJson(path.join(dir, 'latest.json'), {
    stagingId: id,
    updatedAt: job.updatedAt || Date.now(),
  });
}

/**
 * Bake Tripo character height + Meshy facing into a staged GLB (one path with Studio MCP).
 * Idempotent: nested bbImportScale is collapsed; yaw is residual via sidecar version only.
 */
async function ensureTripoCharacterMeshyFacing(stagingRoot, job) {
  if (!job?.modelRelativePath || !/\.glb$/i.test(job.modelRelativePath)) return job;
  if (!isTripoCharacterNormalizeTarget({
    assetCategory: job.estimate?.form?.asset_category,
    mode: job.estimate?.mode,
  })) {
    return job;
  }
  const abs = job.modelAbsolutePath || path.join(stagingRoot, job.modelRelativePath);
  try {
    const raw = await fs.readFile(abs);
    const ageHeight = Number(job.estimate?.form?.character_height_meters);
    const targetHeightMeters = Number.isFinite(ageHeight) && ageHeight > 0.1
      ? ageHeight
      : MESHY_HUMAN_HEIGHT_METERS;
    const baked = bakeTripoCharacterGlb(raw, {
      targetHeightMeters,
      meshyFacingYaw: job.meshyFacingYaw,
      meshyFacingYawVersion: job.meshyFacingYawVersion,
    });
    if (baked.changed) await fs.writeFile(abs, baked.buffer);
    const next = {
      ...job,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
      updatedAt: Date.now(),
    };
    await writeTripoJobSidecar(stagingRoot, next);
    return next;
  } catch {
    return job;
  }
}

export async function getTripoStatus() {
  if (pendingLogin) {
    try {
      await finishTripoLogin({ region: pendingLogin.region || 'ov' });
    } catch {
      /* still pending */
    }
  }
  const status = await tripoWhoami();
  if (status.ok) pendingLogin = null;
  return {
    ...status,
    loginDevice: pendingLogin && !status.ok
      ? {
        userCode: pendingLogin.userCode,
        verificationUrl: pendingLogin.verificationUrl,
        region: pendingLogin.region,
      }
      : null,
  };
}

export async function startTripoLogin() {
  const login = await beginTripoLogin();
  pendingLogin = {
    userCode: login.userCode,
    verificationUrl: login.verificationUrl,
    region: login.region,
    startedAt: Date.now(),
  };
  return { ...login, loginDevice: pendingLogin };
}

export async function startTripoTopup() {
  return beginTripoTopup();
}

export async function createTripoEstimate({ mode, model, prompt = '', form = {}, inputPath = '' } = {}) {
  const spec = getTripoMode(mode);
  const cleanedForm = sanitizeTripoFormForModel(form, model);
  if (spec.needsPrompt && !String(prompt || '').trim()) {
    throw new TripoCliError('PROMPT_REQUIRED', 'This Tripo mode needs a prompt.');
  }
  if (spec.needsImage && !inputPath) {
    // Thinner modes may still estimate from list price without a file.
  }

  let credits = spec.credits;
  let estimated = spec.credits != null;
  let note = spec.credits == null
    ? 'List price is not published for this mode. Approve to run the CLI.'
    : (spec.credits === 0 ? 'Rig check is free.' : 'List-price credits (1 credit = $0.01).');
  let dryRun = null;

  if (spec.group === 'generation' && (spec.id === 'text-to-model' || spec.id === 'image-to-model')) {
    try {
      const plan = await runTripoMakeDryRun({ model, prompt, form: cleanedForm, inputPath });
      dryRun = plan.parsed;
      if (typeof plan.parsed?.generation_credits_estimate === 'number') {
        credits = plan.parsed.generation_credits_estimate;
        estimated = true;
        note = (plan.parsed.cost_notes && plan.parsed.cost_notes[0])
          || 'CLI dry-run credit estimate.';
      }
    } catch (err) {
      note = `Dry-run unavailable (${err.message}). ${note}`;
    }
  }

  const imagePrep = spec.id === 'image-to-model' ? tripoCharacterImagePrep(cleanedForm) : null;
  if (imagePrep) {
    note = `${note} Pose or no held objects adds one image edit before the mesh (a separate charge).`;
  }
  const needsGlbConvert = cleanedForm.topology === 'quad'
    && (spec.id === 'text-to-model' || spec.id === 'image-to-model' || spec.id === 'multiview-to-model');
  if (needsGlbConvert) {
    note = `${note} Quad output is FBX; a triangulated GLB convert follows for Import (~5 credits).`;
  }

  const estimateId = randomUUID();
  const estimate = {
    estimateId,
    mode: spec.id,
    model,
    prompt,
    form: cleanedForm,
    inputPath: inputPath || '',
    credits,
    estimated,
    note,
    dryRun,
    imagePrep: Boolean(imagePrep),
    glbConvert: Boolean(needsGlbConvert),
    spent: false,
  };
  estimates.set(estimateId, estimate);
  return { ok: true, estimate };
}

export async function approveAndGenerateTripo({
  estimateId,
  confirmSpend = false,
  inputPath = '',
  stagingRoot = defaultTripoStagingRoot(),
} = {}) {
  const spend = claimSpend({
    estimates,
    estimateId,
    confirmSpend,
    createError: (code, message) => new TripoCliError(code, message),
    codes: { ESTIMATE_NOT_FOUND: 'NO_ESTIMATE' },
    messages: {
      APPROVAL_REQUIRED: 'Paid Tripo generation requires confirmSpend: true',
      ESTIMATE_NOT_FOUND: 'Estimate the Tripo task before generating.',
      ALREADY_SPENT: 'That estimate was already used. Estimate again.',
    },
  });
  const estimate = spend.record;

  const resolvedInput = inputPath || estimate.inputPath || '';
  const needsPosePrep = estimate.mode === 'image-to-model' && Boolean(tripoCharacterImagePrep(estimate.form));
  await spend.preflight(async () => {
    // The approval covers the input that was estimated, not whatever is selected now.
    if (inputPath && estimate.inputPath && path.resolve(inputPath) !== path.resolve(estimate.inputPath)) {
      throw new TripoCliError('ESTIMATE_MISMATCH', 'The reference changed since the estimate. Estimate again.');
    }
    if (needsPosePrep && !resolvedInput) {
      throw new TripoCliError('IMAGE_REQUIRED', 'Image to 3D needs a reference before a pose edit.');
    }
  });
  spend.send();

  // Written before anything is sent, so a timeout, crash or server restart still leaves a trace of the charge.
  const record = {
    ok: false,
    stagingId: estimateId,
    phase: 'submitted',
    estimate: {
      estimateId,
      mode: estimate.mode,
      model: estimate.model,
      prompt: estimate.prompt,
      form: estimate.form,
      credits: estimate.credits,
      spent: true,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const outDir = path.join(stagingRoot, estimateId);
  try {
    await ensureTripoStaging(stagingRoot);
    await fs.mkdir(outDir, { recursive: true });
    await writeTripoJobRecord(stagingRoot, record);
  } catch (err) {
    spend.release();
    throw new TripoCliError('JOB_RECORD_FAILED', `Could not write the job record, so nothing was sent to Tripo. ${err.message}`);
  }

  try {
    const result = await runApprovedTripoJob({ estimate, estimateId, resolvedInput, needsPosePrep, outDir, stagingRoot });
    spend.confirm();
    return result;
  } catch (err) {
    spend.ambiguous(err);
    const output = `${err?.details?.stdout || ''}\n${err?.details?.stderr || ''}`.trim();
    await writeTripoJobRecord(stagingRoot, {
      ...record,
      phase: 'failed',
      error: String(err?.message || err),
      output: output.slice(-4000),
      files: await listFilesRecursive(outDir),
      updatedAt: Date.now(),
    }).catch(() => {});
    if (err?.code === 'TIMEOUT' || err?.code === 'CLI_FAILED') {
      err.message = `${err.message} Check your Tripo credits before generating again. Job record: .tripo-staging/jobs/${estimateId}.json`;
    }
    throw err;
  }
}

async function runApprovedTripoJob({ estimate, estimateId, resolvedInput: startingInput, needsPosePrep, outDir, stagingRoot }) {
  let resolvedInput = startingInput;
  if (needsPosePrep) {
    const prepDir = path.join(outDir, 'prep');
    await fs.mkdir(prepDir, { recursive: true });
    const prepArgs = buildTripoImagePrepArgv({
      inputPath: resolvedInput,
      form: estimate.form,
    });
    await runTripo([...prepArgs, '-o', prepDir], { timeoutMs: 10 * 60 * 1000 });
    const prepFiles = await listFilesRecursive(prepDir);
    const imageRel = prepFiles.find((f) => /\.(png|jpe?g|webp)$/i.test(f));
    if (!imageRel) {
      throw new TripoCliError(
        'PREP_FAILED',
        'Tripo did not return a pose image. The mesh was not started.',
      );
    }
    resolvedInput = path.join(prepDir, imageRel);
  }

  const args = buildTripoArgv({
    mode: estimate.mode,
    model: estimate.model,
    prompt: estimate.prompt,
    form: estimate.form,
    inputPath: resolvedInput,
  });
  const result = await runTripo([...args, '-o', outDir], { timeoutMs: 15 * 60 * 1000 });
  let files = await listFilesRecursive(outDir);
  const pickMeshRel = (list) => list.find((f) => /\.glb$/i.test(f))
    || list.find((f) => /\.gltf$/i.test(f))
    || list.find((f) => /\.fbx$/i.test(f))
    || null;
  let meshRel = pickMeshRel(files);

  // Quads ship as FBX. Convert to GLTF (Tripo has no GLB convert target) for Import / preview.
  // The result is triangulated — glTF cannot store quads.
  if (
    meshRel
    && /\.fbx$/i.test(meshRel)
    && !files.some((f) => /\.(glb|gltf)$/i.test(f))
  ) {
    const fbxAbs = path.join(outDir, meshRel);
    const convertDir = path.join(outDir, 'gltf');
    await fs.mkdir(convertDir, { recursive: true });
    const convertArgs = buildTripoFbxToGlbArgv({ inputPath: fbxAbs });
    await runTripo([...convertArgs, '-o', convertDir], { timeoutMs: 10 * 60 * 1000 });
    files = await listFilesRecursive(outDir);
    const gltfRel = files.find((f) => /\.glb$/i.test(f))
      || files.find((f) => /\.gltf$/i.test(f));
    if (gltfRel) meshRel = gltfRel;
  }

  // Characters + Auto-rig / retarget: feet + Age height + Meshy facing (shared bake).
  let meshyFacingYaw = false;
  let meshyFacingYawVersion = 0;
  const normalizeAsCharacter = isTripoCharacterNormalizeTarget({
    assetCategory: estimate.form?.asset_category,
    mode: estimate.mode,
  });
  if (
    meshRel
    && /\.glb$/i.test(meshRel)
    && normalizeAsCharacter
  ) {
    const glbAbs = path.join(outDir, meshRel);
    try {
      const raw = await fs.readFile(glbAbs);
      const ageHeight = Number(estimate.form?.character_height_meters);
      const targetHeightMeters = Number.isFinite(ageHeight) && ageHeight > 0.1
        ? ageHeight
        : MESHY_HUMAN_HEIGHT_METERS;
      const normalized = bakeTripoCharacterGlb(raw, { targetHeightMeters });
      if (normalized.changed) await fs.writeFile(glbAbs, normalized.buffer);
      meshyFacingYaw = true;
      meshyFacingYawVersion = MESHY_FACING_YAW_VERSION;
    } catch {
      /* keep the raw GLB if normalize fails */
    }
  }

  const modelRelativePath = meshRel ? `${estimateId}/${meshRel}` : null;
  const modelAbsolutePath = meshRel ? path.join(outDir, meshRel) : null;
  const job = {
    ok: true,
    estimate: {
      estimateId: estimate.estimateId,
      mode: estimate.mode,
      model: estimate.model,
      prompt: estimate.prompt,
      form: estimate.form,
      credits: estimate.credits,
      spent: true,
    },
    argv: args,
    stagingId: estimateId,
    outDir,
    files,
    modelRelativePath,
    modelAbsolutePath,
    meshyFacingYaw,
    meshyFacingYawVersion,
    stdout: result.stdout.slice(0, 2000),
    parsed: result.parsed,
    phase: 'succeeded',
    updatedAt: Date.now(),
    createdAt: Date.now(),
  };
  try {
    await writeTripoJobSidecar(stagingRoot, job);
  } catch {
    /* preview still works for this session even if the sidecar fails */
  }
  return job;
}

/** Fixed staging id for the repo-shipped Tripo character seed. */
export const TRIPO_SEED_STAGING_ID = 'tripo-seed';

/**
 * Tracked goblin used as the empty-state Tripo Results default (until a generate).
 * Lives under fixtures (not Project Content) so the player dist does not ship it.
 */
export const TRIPO_SEED_SOURCE_REL = path.join(
  'public',
  'assets',
  'fixtures',
  '3d-api-seeds',
  'tripo-goblin.glb',
);

function projectRootFromStaging(stagingRoot) {
  return path.resolve(stagingRoot, '..');
}

/**
 * Copy the tracked goblin into `.tripo-staging` when nothing has been generated yet.
 * No-op (returns null) when the seed GLB is missing from the repo checkout.
 */
export async function installTripoSeedJob({
  stagingRoot = defaultTripoStagingRoot(),
  projectRoot = projectRootFromStaging(stagingRoot),
} = {}) {
  await ensureTripoStaging(stagingRoot);
  const relModel = `${TRIPO_SEED_STAGING_ID}/tripo-out/model.glb`;
  const destAbs = path.join(stagingRoot, relModel);
  const copied = await copyTrackedSeedFile({
    fileName: TRIPO_SEED_GLB_NAME,
    destAbs,
    projectRoot,
  });
  if (!copied) return null;

  const previewRel = `${TRIPO_SEED_STAGING_ID}/tripo-out/preview.png`;
  const files = ['tripo-out/model.glb'];
  const previewCopied = await copyTrackedSeedFile({
    fileName: TRIPO_SEED_PREVIEW_NAME,
    destAbs: path.join(stagingRoot, previewRel),
    projectRoot,
  });
  if (previewCopied) files.push('tripo-out/preview.png');

  const now = Date.now();
  const job = {
    ok: true,
    stagingId: TRIPO_SEED_STAGING_ID,
    estimate: {
      estimateId: TRIPO_SEED_STAGING_ID,
      mode: 'image-to-model',
      model: 'P2',
      prompt: 'Repo seed — Tripo goblin',
      form: {
        asset_category: 'character',
        pose_mode: 'tpose',
        include_objects: false,
        texture: 'standard',
        pbr: true,
        topology: 'triangle',
        character_age: 'child',
        character_height_meters: 1.312,
        rig_type: 'biped',
        rig_spec: 'mixamo',
        rig_model: 'v3.0',
        out_format: 'glb',
      },
      credits: 0,
      spent: true,
    },
    files,
    modelRelativePath: relModel.replace(/\\/g, '/'),
    modelAbsolutePath: destAbs,
    meshyFacingYaw: true,
    meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    phase: 'succeeded',
    seed: true,
    updatedAt: now,
    createdAt: now,
  };
  await writeTripoJobSidecar(stagingRoot, job);
  return job;
}

async function tryLoadSucceededJob(stagingRoot, raw) {
  if (!raw?.modelRelativePath) return null;
  const abs = raw.modelAbsolutePath || path.join(stagingRoot, raw.modelRelativePath);
  try {
    await fs.access(abs);
  } catch {
    return null;
  }
  return ensureTripoCharacterMeshyFacing(stagingRoot, { ...raw, phase: 'succeeded' });
}

/**
 * Reload the last succeeded Tripo generate from `.tripo-staging/jobs`.
 * When nothing has been generated yet, installs the tracked goblin as the
 * empty-state Results default (0 credits).
 */
export async function recoverLatestTripoJob({
  stagingRoot = defaultTripoStagingRoot(),
  projectRoot = projectRootFromStaging(stagingRoot),
} = {}) {
  const dir = jobsDir(stagingRoot);
  const isSeedJob = (job) => (
    job?.seed === true || job?.stagingId === TRIPO_SEED_STAGING_ID
  );

  let stagingId = null;
  try {
    const latest = JSON.parse(await fs.readFile(path.join(dir, 'latest.json'), 'utf8'));
    stagingId = latest?.stagingId || null;
  } catch {
    /* fall through to scan */
  }

  // Discard Result points latest at the goblin — honor that even if older generates remain.
  if (stagingId === TRIPO_SEED_STAGING_ID) {
    const seeded = await installTripoSeedJob({ stagingRoot, projectRoot });
    if (!seeded) return { ok: true, job: null };
    const fixedSeed = await tryLoadSucceededJob(stagingRoot, seeded);
    return { ok: true, job: fixedSeed || seeded };
  }

  if (stagingId) {
    try {
      const job = JSON.parse(await fs.readFile(path.join(dir, `${stagingId}.json`), 'utf8'));
      if (!isSeedJob(job)) {
        const fixed = await tryLoadSucceededJob(stagingRoot, job);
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
      if (!raw?.modelRelativePath || isSeedJob(raw)) continue;
      if (!best || (raw.updatedAt || 0) > (best.updatedAt || 0)) best = raw;
    } catch {
      /* skip corrupt */
    }
  }
  if (best) {
    const fixed = await tryLoadSucceededJob(stagingRoot, best);
    if (fixed) return { ok: true, job: fixed };
  }

  const seeded = await installTripoSeedJob({ stagingRoot, projectRoot });
  if (!seeded) return { ok: true, job: null };
  const fixedSeed = await tryLoadSucceededJob(stagingRoot, seeded);
  return { ok: true, job: fixedSeed || seeded };
}

/**
 * Reinstall the tracked goblin and point latest.json at it (Discard Result).
 */
export async function restoreTripoSeedResult({
  stagingRoot = defaultTripoStagingRoot(),
  projectRoot = projectRootFromStaging(stagingRoot),
} = {}) {
  const seeded = await installTripoSeedJob({ stagingRoot, projectRoot });
  if (!seeded) return { ok: true, job: null };
  const fixedSeed = await tryLoadSucceededJob(stagingRoot, seeded);
  return { ok: true, job: fixedSeed || seeded };
}

async function listFilesRecursive(root, prefix = '') {
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  const out = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...await listFilesRecursive(path.join(root, entry.name), rel));
    } else {
      out.push(rel.replace(/\\/g, '/'));
    }
  }
  return out;
}

export function resetTripoEstimatesForTests() {
  estimates.clear();
  pendingLogin = null;
}

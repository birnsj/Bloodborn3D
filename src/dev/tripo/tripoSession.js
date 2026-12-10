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
  TRIPO_CHARACTER_YAW_BY_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
} from '../../providers/tripo/tripoModels.js';
import { tripoCharacterImagePrep } from '../../providers/tripo/tripoFormSchema.js';
import {
  MESHY_HUMAN_HEIGHT_METERS,
  normalizeMeshyImportGlb,
  rebakeGlbYawY,
} from '../mesh/glbPivot.js';

const estimates = new Map();
let pendingLogin = null;

function jobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

async function writeTripoJobSidecar(stagingRoot, job) {
  const dir = jobsDir(stagingRoot);
  await fs.mkdir(dir, { recursive: true });
  const id = job.stagingId || job.estimateId;
  if (!id) return;
  await fs.writeFile(path.join(dir, `${id}.json`), JSON.stringify(job, null, 2), 'utf8');
  await fs.writeFile(
    path.join(dir, 'latest.json'),
    JSON.stringify({ stagingId: id, updatedAt: job.updatedAt || Date.now() }, null, 2),
    'utf8',
  );
}

/**
 * Bake Tripo character facing + force human height into a GLB and mark the sidecar.
 * Facing: v1–v9 history; v10 = −90° (Tripo ±X → Meshy ±Z).
 * Height always re-checked (Tripo can ship ~3 m+); facing yaw skipped when already current.
 */
async function ensureTripoCharacterMeshyFacing(stagingRoot, job) {
  if (!job?.modelRelativePath || !/\.glb$/i.test(job.modelRelativePath)) return job;
  const isCharacter = job.estimate?.form?.asset_category === 'character';
  if (!isCharacter) return job;
  const version = Number(job.meshyFacingYawVersion) || 0;
  const facingCurrent = Boolean(job.meshyFacingYaw) && version >= MESHY_FACING_YAW_VERSION;
  const abs = job.modelAbsolutePath || path.join(stagingRoot, job.modelRelativePath);
  try {
    const raw = await fs.readFile(abs);
    let buffer = raw;
    let changed = false;
    const ageHeight = Number(job.estimate?.form?.character_height_meters);
    const targetHeightMeters = Number.isFinite(ageHeight) && ageHeight > 0.1
      ? ageHeight
      : MESHY_HUMAN_HEIGHT_METERS;
    if (facingCurrent) {
      // Height only — facing already at the current bake.
      const pivoted = normalizeMeshyImportGlb(raw, {
        targetHeightMeters,
        forceHumanScale: true,
        yawRadians: 0,
      });
      buffer = pivoted.buffer;
      changed = pivoted.changed;
    } else if (job.meshyFacingYaw && version < MESHY_FACING_YAW_VERSION) {
      const baked = TRIPO_CHARACTER_YAW_BY_VERSION[version] ?? 0;
      const delta = TRIPO_CHARACTER_YAW_TO_MESHY - baked;
      const flipped = rebakeGlbYawY(raw, delta);
      buffer = flipped.buffer;
      changed = flipped.changed;
      const pivoted = normalizeMeshyImportGlb(buffer, {
        targetHeightMeters,
        forceHumanScale: true,
        yawRadians: 0,
      });
      buffer = pivoted.buffer;
      changed = changed || pivoted.changed;
    } else {
      const normalized = normalizeMeshyImportGlb(raw, {
        targetHeightMeters,
        forceHumanScale: true,
        yawRadians: TRIPO_CHARACTER_YAW_TO_MESHY,
      });
      buffer = normalized.buffer;
      changed = normalized.changed;
    }
    if (changed) await fs.writeFile(abs, buffer);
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
  if (confirmSpend !== true) {
    throw new TripoCliError('APPROVAL_REQUIRED', 'Paid Tripo generation requires confirmSpend: true');
  }
  const estimate = estimates.get(estimateId);
  if (!estimate) throw new TripoCliError('NO_ESTIMATE', 'Estimate the Tripo task before generating.');
  if (estimate.spent) throw new TripoCliError('ALREADY_SPENT', 'That estimate was already used. Estimate again.');
  estimate.spent = true;

  let resolvedInput = inputPath || estimate.inputPath || '';
  await ensureTripoStaging(stagingRoot);
  const outDir = path.join(stagingRoot, estimateId);
  await fs.mkdir(outDir, { recursive: true });

  if (estimate.mode === 'image-to-model' && tripoCharacterImagePrep(estimate.form)) {
    if (!resolvedInput) {
      throw new TripoCliError('IMAGE_REQUIRED', 'Image to 3D needs a reference before a pose edit.');
    }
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

  // Characters + Auto-rig / retarget: feet + Age height + facing bake for the measuring guide.
  let meshyFacingYaw = false;
  let meshyFacingYawVersion = 0;
  const normalizeAsCharacter = estimate.form?.asset_category === 'character'
    || estimate.mode === 'rig'
    || estimate.mode === 'retarget';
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
      const normalized = normalizeMeshyImportGlb(raw, {
        targetHeightMeters,
        forceHumanScale: true,
        yawRadians: TRIPO_CHARACTER_YAW_TO_MESHY,
      });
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
 * Tracked Mixamo-rigged Tripo character used when `.tripo-staging` is empty.
 * Already in Project Content (same bytes as a local Auto-rig result).
 */
export const TRIPO_SEED_SOURCE_REL = path.join(
  'public',
  'assets',
  'Project Content',
  'Meshes',
  'AI Assets',
  'Tripo Model',
  'mesh_ea991b1482f2.glb',
);

function projectRootFromStaging(stagingRoot) {
  return path.resolve(stagingRoot, '..');
}

function tripoSeedSourceAbsolute(projectRoot) {
  return path.join(projectRoot, TRIPO_SEED_SOURCE_REL);
}

/**
 * Copy the tracked Tripo character into `.tripo-staging` so first open has a Result.
 * No-op (returns null) when the seed GLB is missing from the repo checkout.
 */
export async function installTripoSeedJob({
  stagingRoot = defaultTripoStagingRoot(),
  projectRoot = projectRootFromStaging(stagingRoot),
} = {}) {
  const sourceAbs = tripoSeedSourceAbsolute(projectRoot);
  try {
    await fs.access(sourceAbs);
  } catch {
    return null;
  }

  await ensureTripoStaging(stagingRoot);
  const relModel = `${TRIPO_SEED_STAGING_ID}/tripo-out/model.glb`;
  const destAbs = path.join(stagingRoot, relModel);
  await fs.mkdir(path.dirname(destAbs), { recursive: true });
  await fs.copyFile(sourceAbs, destAbs);

  const previewSrc = path.join(
    projectRoot,
    'public',
    'assets',
    'previews',
    'mesh_ea991b1482f2_mesh.png',
  );
  const previewRel = `${TRIPO_SEED_STAGING_ID}/tripo-out/preview.png`;
  const files = ['tripo-out/model.glb'];
  try {
    await fs.copyFile(previewSrc, path.join(stagingRoot, previewRel));
    files.push('tripo-out/preview.png');
  } catch {
    /* preview is optional */
  }

  const now = Date.now();
  const job = {
    ok: true,
    stagingId: TRIPO_SEED_STAGING_ID,
    estimate: {
      estimateId: TRIPO_SEED_STAGING_ID,
      mode: 'rig',
      model: 'P2',
      prompt: 'Repo seed — Tripo Mixamo character',
      form: {
        asset_category: 'character',
        pose_mode: 'tpose',
        include_objects: false,
        texture: 'standard',
        pbr: true,
        topology: 'quad',
        character_age: 'teenager',
        character_height_meters: 1.65,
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
 * Reload the last succeeded Tripo job from `.tripo-staging/jobs` (Meshy parity).
 * When staging is empty, installs the tracked Tripo character seed so first open
 * has a Result preview (does not invent API spend).
 */
export async function recoverLatestTripoJob({
  stagingRoot = defaultTripoStagingRoot(),
  projectRoot = projectRootFromStaging(stagingRoot),
} = {}) {
  const dir = jobsDir(stagingRoot);
  let stagingId = null;
  try {
    const latest = JSON.parse(await fs.readFile(path.join(dir, 'latest.json'), 'utf8'));
    stagingId = latest?.stagingId || null;
  } catch {
    /* fall through to scan */
  }

  if (stagingId) {
    try {
      const job = JSON.parse(await fs.readFile(path.join(dir, `${stagingId}.json`), 'utf8'));
      const fixed = await tryLoadSucceededJob(stagingRoot, job);
      if (fixed) return { ok: true, job: fixed };
    } catch {
      /* try scan / seed */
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
      if (!raw?.modelRelativePath) continue;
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

export function getTripoEstimate(estimateId) {
  return estimates.get(estimateId) || null;
}

export function resetTripoEstimatesForTests() {
  estimates.clear();
  pendingLogin = null;
}

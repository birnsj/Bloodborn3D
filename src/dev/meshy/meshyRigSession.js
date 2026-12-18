/**
 * Meshy Auto-rig and Text-to-Motion sessions (estimate → explicit approve → paid submit → poll).
 * Split out of meshySession.js (file-size budget); the spend gate and argv binding are unchanged.
 * meshySession.js re-exports everything here, so existing imports keep working.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  MeshyCliError,
  buildRiggingCreateArgv,
  buildTextToMotionCreateArgv,
  defaultStagingRoot,
  extractTaskId,
  submitRiggingAsync,
  submitTextToMotionAsync,
  validateGlbBuffer,
} from './meshyCli.js';
import {
  estimateImageTo3dCredits,
  validateImageTo3dSettings,
} from '../../providers/meshy/meshyModels.js';
import {
  estimateRiggingCredits,
} from '../../providers/meshy/meshyRigging.js';
import {
  estimateTextToMotionCredits,
} from './meshyTextToMotion.js';
import { estimates, jobs, PREFLIGHT_FAILURE_CODES, writeJobSidecar } from './meshySessionState.js';
import { getMeshyStatus } from './meshyStatus.js';

/**
 * Resolve a Meshy Auto-rig model_url to an absolute .glb path.
 * Tries absolute path, then `.meshy-staging` relative, then `public/assets/` (project mesh).
 */
export async function resolveMeshyRigModelAbsolutePath(modelUrl, {
  projectRoot,
  stagingRoot = null,
} = {}) {
  const raw = String(modelUrl || '').trim();
  if (!raw) {
    throw new MeshyCliError('SOURCE_REQUIRED', 'Auto-rig needs a GLB path');
  }
  const staging = stagingRoot || defaultStagingRoot(projectRoot);
  const normalized = raw.replace(/\\/g, '/');
  const candidates = [];
  if (path.isAbsolute(raw)) {
    candidates.push(raw);
  } else {
    candidates.push(path.join(staging, raw));
    if (projectRoot) {
      candidates.push(path.join(projectRoot, 'public', 'assets', normalized));
      if (normalized.startsWith('assets/')) {
        candidates.push(path.join(projectRoot, 'public', normalized));
      }
    }
  }
  const tried = [];
  for (const abs of candidates) {
    tried.push(abs);
    try {
      await fs.access(abs);
      return abs;
    } catch {
      /* try next */
    }
  }
  throw new MeshyCliError(
    'SOURCE_REQUIRED',
    `GLB not found for Auto-rig (tried ${tried.length} path(s)): ${raw}`,
  );
}

/**
 * Create a spend estimate for Meshy Auto-rig (humanoid biped).
 * Binds exact CLI argv for later approve+submit.
 */
export async function createMeshyRigEstimate({
  settings = {},
  projectRoot,
  stagingRoot = null,
} = {}) {
  const staging = stagingRoot || defaultStagingRoot(projectRoot);
  const status = await getMeshyStatus(projectRoot);
  if (!status.cli?.ok) {
    throw new MeshyCliError(status.code || 'CLI_MISSING', status.error || 'Meshy CLI missing');
  }
  if (!status.authenticated) {
    throw new MeshyCliError(status.code || 'AUTH_FAILED', status.error || 'Meshy not authenticated');
  }

  const quote = estimateRiggingCredits(settings);
  if (!quote.ok) {
    throw new MeshyCliError(quote.code || 'INVALID_MODEL', quote.error || 'Invalid rig settings');
  }

  // Resolve GLB to absolute path: absolute → staging relative → public/assets (project mesh).
  const resolved = { ...quote.settings };
  if (!resolved.input_task_id && resolved.model_url) {
    resolved.model_url = await resolveMeshyRigModelAbsolutePath(resolved.model_url, {
      projectRoot,
      stagingRoot: staging,
    });
  }

  const operationId = `op_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const cliArgv = buildRiggingCreateArgv({
    settings: resolved,
    async: true,
    operationId,
  });

  const estimateId = `mrig_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const record = {
    estimateId,
    resource: 'rigging',
    createdAt: Date.now(),
    settings: resolved,
    credits: quote.credits,
    breakdown: quote.breakdown,
    cliArgv,
    operationId,
    spent: false,
    reserved: false,
    ambiguous: false,
    jobId: null,
  };
  estimates.set(estimateId, record);

  return {
    ok: true,
    estimateId,
    credits: quote.credits,
    breakdown: quote.breakdown,
    settings: resolved,
    balance: status.balance,
    cliArgv,
    resource: 'rigging',
  };
}

/**
 * Approve a rig estimate and submit exactly one Rigging task.
 * Requires confirmSpend === true. Never auto-retries.
 */
export async function approveAndRigMeshy({
  estimateId,
  confirmSpend = false,
  projectRoot,
  stagingRoot = null,
  _submit = submitRiggingAsync,
} = {}) {
  if (confirmSpend !== true) {
    throw new MeshyCliError('APPROVAL_REQUIRED', 'Paid Meshy Auto-rig requires confirmSpend: true');
  }
  const record = estimates.get(estimateId);
  if (!record || record.resource !== 'rigging') {
    throw new MeshyCliError('ESTIMATE_NOT_FOUND', 'Rig estimate not found or expired — re-estimate first');
  }
  if (record.ambiguous) {
    throw new MeshyCliError(
      'SPEND_AMBIGUOUS',
      'A previous rig submit may have charged credits — recover the task instead of resubmitting',
    );
  }
  if (record.spent || record.jobId) {
    throw new MeshyCliError('ALREADY_SPENT', 'This rig estimate was already used for a paid submission');
  }
  if (record.reserved) {
    throw new MeshyCliError('SPEND_RESERVED', 'A rig submission is already in progress for this estimate');
  }

  const staging = stagingRoot || defaultStagingRoot(projectRoot);
  const status = await getMeshyStatus(projectRoot);
  if (!status.cli?.ok) {
    throw new MeshyCliError(status.code || 'CLI_MISSING', status.error);
  }
  if (!status.authenticated) {
    throw new MeshyCliError(status.code || 'AUTH_FAILED', status.error);
  }

  const expectedArgv = buildRiggingCreateArgv({
    settings: record.settings,
    async: true,
    operationId: record.operationId,
  });
  if (JSON.stringify(expectedArgv) !== JSON.stringify(record.cliArgv)) {
    throw new MeshyCliError(
      'ESTIMATE_MISMATCH',
      'Rig settings changed since estimate — re-estimate before generating',
    );
  }

  record.reserved = true;

  let taskId = null;
  let createEnvelope = null;
  try {
    createEnvelope = await _submit({
      settings: record.settings,
      operationId: record.operationId,
    }, { executable: status.cli.executable });
    taskId = extractTaskId(createEnvelope);
    if (!taskId) {
      throw new MeshyCliError(
        'SPEND_AMBIGUOUS',
        'Rig create returned no task id — reconcile with meshy rigging list before retrying',
        { envelope: createEnvelope },
      );
    }
  } catch (err) {
    record.reserved = false;
    if (err instanceof MeshyCliError && PREFLIGHT_FAILURE_CODES.has(err.code) && err.code !== 'SPEND_AMBIGUOUS') {
      throw err;
    }
    record.ambiguous = true;
    await writeJobSidecar(staging, {
      jobId: `ambiguous_${record.estimateId}`,
      estimateId: record.estimateId,
      resource: 'rigging',
      phase: 'ambiguous',
      settings: record.settings,
      credits: record.credits,
      cliArgv: record.cliArgv,
      operationId: record.operationId,
      error: err.message,
      code: err.code || 'SPEND_AMBIGUOUS',
      updatedAt: Date.now(),
    });
    throw new MeshyCliError(
      'SPEND_AMBIGUOUS',
      `Rig submit failed after reservation — do not retry: ${err.message}. `
      + 'Run meshy rigging list / recover before another paid submission.',
      { exitCode: err.exitCode, envelope: err.envelope },
    );
  }

  record.spent = true;
  record.reserved = false;
  const jobId = `mrg_${String(taskId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  record.jobId = jobId;

  const job = {
    jobId,
    taskId: String(taskId),
    estimateId: record.estimateId,
    resource: 'rigging',
    phase: 'pending',
    status: 'PENDING',
    progress: 0,
    settings: record.settings,
    creditsEstimated: record.credits,
    creditsConsumed: null,
    provenance: {
      kind: 'meshy-rigging',
      inputTaskId: record.settings.input_task_id || null,
    },
    imageStagingPath: null,
    cliArgv: record.cliArgv,
    operationId: record.operationId,
    modelUrls: null,
    textureUrls: null,
    thumbnailUrl: null,
    stagingGlbPath: null,
    stagingThumbPath: null,
    importedAssetId: null,
    error: null,
    code: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  jobs.set(jobId, job);
  await writeJobSidecar(staging, job);

  return {
    ok: true,
    jobId,
    taskId: String(taskId),
    estimateId: record.estimateId,
    credits: record.credits,
    settings: record.settings,
    cliArgv: record.cliArgv,
    resource: 'rigging',
  };
}

/**
 * Create a live estimate for Text-to-Motion + retarget onto a rig task.
 */
export async function createMeshyTextToMotionEstimate({
  settings,
  projectRoot,
  stagingRoot = null,
} = {}) {
  void stagingRoot;
  const status = await getMeshyStatus(projectRoot);
  if (!status.cli?.ok) {
    throw new MeshyCliError(status.code || 'CLI_MISSING', status.error);
  }
  if (!status.authenticated) {
    throw new MeshyCliError(status.code || 'AUTH_FAILED', status.error || 'Meshy not authenticated');
  }

  const quote = estimateTextToMotionCredits(settings);
  if (!quote.ok) {
    throw new MeshyCliError(quote.code || 'INVALID_MODEL', quote.error || 'Invalid Text-to-Motion settings');
  }

  const operationId = `op_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const cliArgv = buildTextToMotionCreateArgv({
    settings: quote.settings,
    async: true,
    operationId,
  });

  const estimateId = `mttm_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const record = {
    estimateId,
    resource: 'text-to-motion-animate',
    createdAt: Date.now(),
    settings: quote.settings,
    credits: quote.credits,
    breakdown: quote.breakdown,
    cliArgv,
    operationId,
    spent: false,
    reserved: false,
    ambiguous: false,
    jobId: null,
  };
  estimates.set(estimateId, record);

  return {
    ok: true,
    estimateId,
    credits: quote.credits,
    breakdown: quote.breakdown,
    settings: quote.settings,
    balance: status.balance,
    cliArgv,
    resource: 'text-to-motion-animate',
  };
}

/**
 * Approve Text-to-Motion package and submit the motion task.
 * Retarget (animate) is submitted later when motion SUCCEEDED (same approved spend).
 */
export async function approveAndTextToMotionMeshy({
  estimateId,
  confirmSpend = false,
  projectRoot,
  stagingRoot = null,
  _submit = submitTextToMotionAsync,
} = {}) {
  if (confirmSpend !== true) {
    throw new MeshyCliError(
      'APPROVAL_REQUIRED',
      'Paid Meshy Text-to-Motion requires confirmSpend: true',
    );
  }
  const record = estimates.get(estimateId);
  if (!record || record.resource !== 'text-to-motion-animate') {
    throw new MeshyCliError('ESTIMATE_NOT_FOUND', 'Motion estimate not found or expired — re-estimate first');
  }
  if (record.ambiguous) {
    throw new MeshyCliError(
      'SPEND_AMBIGUOUS',
      'A previous motion submit may have charged credits — recover instead of resubmitting',
    );
  }
  if (record.spent || record.jobId) {
    throw new MeshyCliError('ALREADY_SPENT', 'This motion estimate was already used for a paid submission');
  }
  if (record.reserved) {
    throw new MeshyCliError('SPEND_RESERVED', 'A motion submission is already in progress for this estimate');
  }

  const staging = stagingRoot || defaultStagingRoot(projectRoot);
  const status = await getMeshyStatus(projectRoot);
  if (!status.cli?.ok) {
    throw new MeshyCliError(status.code || 'CLI_MISSING', status.error);
  }
  if (!status.authenticated) {
    throw new MeshyCliError(status.code || 'AUTH_FAILED', status.error);
  }

  const expectedArgv = buildTextToMotionCreateArgv({
    settings: record.settings,
    async: true,
    operationId: record.operationId,
  });
  if (JSON.stringify(expectedArgv) !== JSON.stringify(record.cliArgv)) {
    throw new MeshyCliError(
      'ESTIMATE_MISMATCH',
      'Motion settings changed since estimate — re-estimate before generating',
    );
  }

  record.reserved = true;

  let taskId = null;
  let createEnvelope = null;
  try {
    createEnvelope = await _submit({
      settings: record.settings,
      operationId: record.operationId,
    }, { executable: status.cli.executable });
    taskId = extractTaskId(createEnvelope);
    if (!taskId) {
      throw new MeshyCliError(
        'SPEND_AMBIGUOUS',
        'Text-to-Motion create returned no task id — reconcile before retrying',
        { envelope: createEnvelope },
      );
    }
  } catch (err) {
    record.reserved = false;
    if (err instanceof MeshyCliError && PREFLIGHT_FAILURE_CODES.has(err.code) && err.code !== 'SPEND_AMBIGUOUS') {
      throw err;
    }
    record.ambiguous = true;
    await writeJobSidecar(staging, {
      jobId: `ambiguous_${record.estimateId}`,
      estimateId: record.estimateId,
      resource: 'text-to-motion-animate',
      phase: 'ambiguous',
      settings: record.settings,
      credits: record.credits,
      cliArgv: record.cliArgv,
      operationId: record.operationId,
      error: err.message,
      code: err.code || 'SPEND_AMBIGUOUS',
      updatedAt: Date.now(),
    });
    throw new MeshyCliError(
      'SPEND_AMBIGUOUS',
      `Motion submit failed after reservation — do not retry: ${err.message}. `
      + 'Reconcile with meshy text-to-motion list before another paid submission.',
      { exitCode: err.exitCode, envelope: err.envelope },
    );
  }

  record.spent = true;
  record.reserved = false;
  const jobId = `mttm_${String(taskId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  record.jobId = jobId;

  const job = {
    jobId,
    taskId: String(taskId),
    motionTaskId: String(taskId),
    animateTaskId: null,
    motionSucceeded: false,
    estimateId: record.estimateId,
    resource: 'text-to-motion-animate',
    phase: 'motion_pending',
    status: 'PENDING',
    progress: 0,
    settings: record.settings,
    creditsEstimated: record.credits,
    creditsConsumed: null,
    provenance: {
      kind: 'meshy-text-to-motion-animate',
      rigTaskId: record.settings.rig_task_id,
    },
    imageStagingPath: null,
    cliArgv: record.cliArgv,
    operationId: record.operationId,
    modelUrls: null,
    textureUrls: null,
    thumbnailUrl: null,
    stagingGlbPath: null,
    stagingThumbPath: null,
    importedAssetId: null,
    error: null,
    code: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  jobs.set(jobId, job);
  await writeJobSidecar(staging, job);

  return {
    ok: true,
    jobId,
    taskId: String(taskId),
    estimateId: record.estimateId,
    credits: record.credits,
    settings: record.settings,
    cliArgv: record.cliArgv,
    resource: 'text-to-motion-animate',
  };
}

export {
  validateImageTo3dSettings,
  estimateImageTo3dCredits,
  estimateRiggingCredits,
  estimateTextToMotionCredits,
  PREFLIGHT_FAILURE_CODES,
  validateGlbBuffer,
  defaultStagingRoot,
};

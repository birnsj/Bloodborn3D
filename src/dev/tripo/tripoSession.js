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
  defaultTripoStagingRoot,
  ensureTripoStaging,
  finishTripoLogin,
  runTripo,
  runTripoMakeDryRun,
  tripoWhoami,
} from './tripoCli.js';
import { getTripoMode } from '../../providers/tripo/tripoModes.js';

const estimates = new Map();
let pendingLogin = null;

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
      const plan = await runTripoMakeDryRun({ model, prompt, form, inputPath });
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

  const estimateId = randomUUID();
  const estimate = {
    estimateId,
    mode: spec.id,
    model,
    prompt,
    form,
    inputPath: inputPath || '',
    credits,
    estimated,
    note,
    dryRun,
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

  const resolvedInput = inputPath || estimate.inputPath || '';
  const args = buildTripoArgv({
    mode: estimate.mode,
    model: estimate.model,
    prompt: estimate.prompt,
    form: estimate.form,
    inputPath: resolvedInput,
  });
  await ensureTripoStaging(stagingRoot);
  const outDir = path.join(stagingRoot, estimateId);
  await fs.mkdir(outDir, { recursive: true });
  const result = await runTripo([...args, '-o', outDir], { timeoutMs: 15 * 60 * 1000 });
  const files = await listFilesRecursive(outDir);
  const meshRel = files.find((f) => /\.glb$/i.test(f))
    || files.find((f) => /\.fbx$/i.test(f))
    || null;
  const modelRelativePath = meshRel ? `${estimateId}/${meshRel}` : null;
  const modelAbsolutePath = meshRel ? path.join(outDir, meshRel) : null;
  return {
    ok: true,
    estimate,
    argv: args,
    stagingId: estimateId,
    outDir,
    files,
    modelRelativePath,
    modelAbsolutePath,
    stdout: result.stdout.slice(0, 2000),
    parsed: result.parsed,
  };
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

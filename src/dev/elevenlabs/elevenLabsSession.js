/**
 * ElevenLabs session: estimate → explicit approve → one generate.
 * Staging under `.elevenlabs-staging/` (gitignored).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomicWriteFile } from '../fsAtomicWrite.js';
import {
  ElevenLabsCliError,
  buildAlignArgv,
  buildGenerateArgv,
  buildSttArgv,
  defaultStagingRoot,
  detectElevenLabsCli,
  estimateProxyCredits,
  estimateToolProxyCredits,
  extensionForOutputFormat,
  getElevenLabsUser,
  isFileSourceMode,
  listElevenLabsVoices,
  runElevenLabs,
  startElevenLabsLogin,
} from './elevenLabsCli.js';

/** @type {Map<string, object>} */
const estimates = new Map();
/** @type {Map<string, object>} */
const jobs = new Map();

const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac']);

export function clearElevenLabsSessionState() {
  estimates.clear();
  jobs.clear();
}

export async function getElevenLabsStatus() {
  const cli = await detectElevenLabsCli();
  if (!cli.ok) {
    return {
      ok: false,
      cli,
      account: null,
      code: cli.code || 'CLI_MISSING',
      error: cli.error,
    };
  }
  try {
    const account = await getElevenLabsUser({ executable: cli.executable });
    return { ok: true, cli, account, code: null, error: null };
  } catch (err) {
    return {
      ok: false,
      cli,
      account: null,
      code: err?.code || 'AUTH_FAILED',
      error: err?.message || 'Not signed in',
    };
  }
}

export async function beginElevenLabsLogin() {
  const cli = await detectElevenLabsCli();
  if (!cli.ok) {
    throw new ElevenLabsCliError(cli.code || 'CLI_MISSING', cli.error || 'CLI missing');
  }
  const raw = await startElevenLabsLogin({ executable: cli.executable });
  return { ok: true, message: typeof raw === 'string' ? raw : 'Login finished', cli };
}

export async function listVoicesForUi() {
  const cli = await detectElevenLabsCli();
  if (!cli.ok) {
    throw new ElevenLabsCliError(cli.code || 'CLI_MISSING', cli.error || 'CLI missing');
  }
  try {
    return { ok: true, voices: await listElevenLabsVoices({ executable: cli.executable }) };
  } catch (err) {
    // Voices may fail while still authenticated; surface empty list with warning.
    return {
      ok: false,
      voices: [],
      error: err?.message || 'Could not list voices',
      code: err?.code || 'CLI_FAILED',
    };
  }
}

function fingerprintKey(fp) {
  return JSON.stringify(fp);
}

function safeStagingRel(name) {
  const base = path.basename(String(name || ''));
  if (!base || base !== String(name || '') || base.includes('..')) {
    throw new ElevenLabsCliError('INVALID_NAME', 'Invalid staging file name');
  }
  return base;
}

function audioExtFromName(name, fallback = '.mp3') {
  const ext = path.extname(String(name || '')).toLowerCase();
  return AUDIO_EXTS.has(ext) ? ext : fallback;
}

/**
 * Save an uploaded audio buffer into staging for STS / isolation.
 */
export async function saveSourceAudioToStaging({
  buffer,
  originalName = 'source.mp3',
  stagingRoot = defaultStagingRoot(),
} = {}) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new ElevenLabsCliError('INVALID_AUDIO', 'Source upload requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) {
    throw new ElevenLabsCliError('INVALID_AUDIO', 'Empty source audio upload');
  }
  const ext = audioExtFromName(originalName);
  if (!AUDIO_EXTS.has(path.extname(String(originalName || '')).toLowerCase())) {
    throw new ElevenLabsCliError(
      'INVALID_AUDIO',
      `Unsupported audio extension (use ${[...AUDIO_EXTS].join(', ')})`,
    );
  }
  await fs.mkdir(stagingRoot, { recursive: true });
  const stagingRel = `src_${randomUUID().replace(/-/g, '').slice(0, 12)}${ext}`;
  const full = path.join(stagingRoot, stagingRel);
  await atomicWriteFile(full, bytes, null);
  return {
    ok: true,
    stagingRel,
    path: full,
    originalName: path.basename(String(originalName || stagingRel)),
    bytes: bytes.length,
  };
}

/**
 * Copy a Sounds/ registry audio asset into staging.
 */
export async function stageSourceFromAssetFile({
  assetAbsPath,
  originalName = null,
  stagingRoot = defaultStagingRoot(),
} = {}) {
  if (!assetAbsPath) {
    throw new ElevenLabsCliError('INVALID_ASSET', 'Asset path is required');
  }
  let bytes;
  try {
    bytes = await fs.readFile(assetAbsPath);
  } catch (err) {
    throw new ElevenLabsCliError(
      'INVALID_ASSET',
      err?.message || 'Could not read Sounds asset',
    );
  }
  if (!bytes.length) {
    throw new ElevenLabsCliError('INVALID_AUDIO', 'Sounds asset file is empty');
  }
  const base = path.basename(originalName || assetAbsPath);
  const ext = audioExtFromName(base);
  await fs.mkdir(stagingRoot, { recursive: true });
  const stagingRel = `src_${randomUUID().replace(/-/g, '').slice(0, 12)}${ext}`;
  const full = path.join(stagingRoot, stagingRel);
  await atomicWriteFile(full, bytes, null);
  return {
    ok: true,
    stagingRel,
    path: full,
    originalName: base,
    bytes: bytes.length,
  };
}

function resolveSourceAudioAbs(partial, stagingRoot) {
  const rel = String(partial.sourceStagingRel || '').trim();
  if (!rel) return '';
  const base = safeStagingRel(rel);
  return path.join(stagingRoot, base);
}

/**
 * Bind a cost proxy quote to exact generation args.
 */
export async function createElevenLabsEstimate(partial = {}, {
  stagingRoot = defaultStagingRoot(),
} = {}) {
  const mode = partial.mode || 'speech';
  const text = String(partial.text || '');
  const prompt = String(partial.prompt || '');
  const voiceId = String(partial.voiceId || '');
  const model = String(partial.model || '');
  const outputFormat = String(partial.outputFormat || '');
  const durationSeconds = partial.durationSeconds != null
    ? Number(partial.durationSeconds)
    : null;

  if (isFileSourceMode(mode) && !String(partial.sourceStagingRel || '').trim()) {
    throw new ElevenLabsCliError(
      'INVALID_SOURCE',
      'Source audio is required (upload a file or pick a Sounds/ asset)',
    );
  }

  await fs.mkdir(stagingRoot, { recursive: true });
  const id = `el_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const ext = extensionForOutputFormat(outputFormat);
  const outputPath = path.join(stagingRoot, `${id}${ext}`);
  const sourceAudioPath = resolveSourceAudioAbs(partial, stagingRoot);

  if (sourceAudioPath) {
    try {
      await fs.access(sourceAudioPath);
    } catch {
      throw new ElevenLabsCliError(
        'INVALID_SOURCE',
        'Staged source audio is missing — upload or pick a Sounds asset again',
      );
    }
  }

  const built = buildGenerateArgv({
    mode,
    text,
    prompt,
    voiceId,
    model,
    outputFormat,
    outputPath,
    durationSeconds,
    forceInstrumental: Boolean(partial.forceInstrumental),
    loop: Boolean(partial.loop),
    promptInfluence: partial.promptInfluence,
    seed: partial.seed,
    languageCode: String(partial.languageCode || ''),
    stability: partial.stability,
    similarityBoost: partial.similarityBoost,
    style: partial.style,
    speed: partial.speed,
    dialogueLines: partial.dialogueLines,
    sourceAudioPath,
    removeBackgroundNoise: Boolean(partial.removeBackgroundNoise),
  });
  const credits = estimateProxyCredits({
    mode: built.fingerprint.mode,
    text: built.fingerprint.text || '',
    prompt: built.fingerprint.prompt || '',
    durationSeconds: built.fingerprint.durationSeconds,
    dialogueLines: built.fingerprint.inputs || partial.dialogueLines,
  });
  const estimateId = `est_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const record = {
    estimateId,
    createdAt: Date.now(),
    spent: false,
    reserved: false,
    proxy: true,
    totalCredits: credits,
    note: 'Proxy estimate — verify against ElevenLabs billing before relying on it.',
    argv: built.argv,
    outputPath: built.outputPath,
    fingerprint: built.fingerprint,
    stagingRel: path.basename(built.outputPath),
  };
  estimates.set(estimateId, record);
  return {
    ok: true,
    estimateId,
    totalCredits: credits,
    proxy: true,
    note: record.note,
    fingerprint: built.fingerprint,
    mode: built.fingerprint.mode,
  };
}

export async function approveAndGenerateElevenLabs({
  estimateId,
  confirmSpend = false,
  stagingRoot = defaultStagingRoot(),
} = {}) {
  if (!confirmSpend) {
    throw new ElevenLabsCliError(
      'APPROVAL_REQUIRED',
      'confirmSpend:true is required before generating with ElevenLabs',
    );
  }
  const estimate = estimates.get(estimateId);
  if (!estimate) {
    throw new ElevenLabsCliError('ESTIMATE_NOT_FOUND', 'Estimate expired or unknown — request a new estimate');
  }
  if (estimate.spent) {
    throw new ElevenLabsCliError('ALREADY_SPENT', 'This estimate was already used');
  }
  if (estimate.reserved) {
    throw new ElevenLabsCliError('SPEND_RESERVED', 'A generate is already in progress for this estimate');
  }

  const cli = await detectElevenLabsCli();
  if (!cli.ok) {
    throw new ElevenLabsCliError(cli.code || 'CLI_MISSING', cli.error || 'CLI missing');
  }

  estimate.reserved = true;
  const jobId = `job_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const job = {
    jobId,
    estimateId,
    phase: 'running',
    createdAt: Date.now(),
    fingerprint: estimate.fingerprint,
    outputPath: estimate.outputPath,
    stagingRel: estimate.stagingRel,
    totalCredits: estimate.totalCredits,
    error: null,
  };
  jobs.set(jobId, job);

  try {
    await fs.mkdir(stagingRoot, { recursive: true });
    await runElevenLabs(estimate.argv, {
      executable: cli.executable,
      timeoutMs: 300_000,
      parseJson: false,
    });
    await fs.access(estimate.outputPath);
    estimate.spent = true;
    estimate.reserved = false;
    job.phase = 'completed';
    job.completedAt = Date.now();
    return {
      ok: true,
      job,
      staging: {
        rel: estimate.stagingRel,
        path: estimate.outputPath,
        url: `/api/elevenlabs?action=staging-file&name=${encodeURIComponent(estimate.stagingRel)}`,
      },
    };
  } catch (err) {
    estimate.reserved = false;
    job.phase = 'failed';
    job.error = err?.message || String(err);
    job.code = err?.code || 'CLI_FAILED';
    throw err;
  }
}

export function getElevenLabsJob(jobId) {
  return jobs.get(jobId) || null;
}

export async function readElevenLabsStagingFile(name, {
  stagingRoot = defaultStagingRoot(),
} = {}) {
  const base = safeStagingRel(name);
  const full = path.join(stagingRoot, base);
  const buf = await fs.readFile(full);
  return { name: base, buffer: buf, full };
}

/**
 * Replace staging audio with a client-trimmed WAV (or any allowed audio buffer).
 */
export async function replaceStagingAudio({
  buffer,
  originalName = 'trim.wav',
  replaceOf = null,
  stagingRoot = defaultStagingRoot(),
} = {}) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw new ElevenLabsCliError('INVALID_AUDIO', 'Replace staging requires a binary buffer');
  }
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) {
    throw new ElevenLabsCliError('INVALID_AUDIO', 'Empty replace staging upload');
  }
  const ext = audioExtFromName(originalName, '.wav');
  await fs.mkdir(stagingRoot, { recursive: true });
  const stagingRel = `el_${randomUUID().replace(/-/g, '').slice(0, 12)}${ext}`;
  const full = path.join(stagingRoot, stagingRel);
  await atomicWriteFile(full, bytes, null);
  return {
    ok: true,
    stagingRel,
    path: full,
    originalName: path.basename(String(originalName || stagingRel)),
    replaced: replaceOf ? safeStagingRel(replaceOf) : null,
    bytes: bytes.length,
    url: `/api/elevenlabs?action=staging-file&name=${encodeURIComponent(stagingRel)}`,
  };
}

/**
 * Bind a paid tool (stt / align) estimate to staging audio.
 */
export async function createElevenLabsToolEstimate(partial = {}, {
  stagingRoot = defaultStagingRoot(),
} = {}) {
  const tool = partial.tool === 'align' ? 'align' : 'stt';
  const rel = String(partial.sourceStagingRel || '').trim();
  if (!rel) {
    throw new ElevenLabsCliError('INVALID_SOURCE', 'Staged audio is required for this tool');
  }
  const sourceAudioPath = path.join(stagingRoot, safeStagingRel(rel));
  try {
    await fs.access(sourceAudioPath);
  } catch {
    throw new ElevenLabsCliError('INVALID_SOURCE', 'Staged source audio is missing');
  }

  const built = tool === 'align'
    ? buildAlignArgv({
      sourceAudioPath,
      text: partial.text || '',
    })
    : buildSttArgv({
      sourceAudioPath,
      modelId: partial.modelId,
    });
  const credits = estimateToolProxyCredits(tool);
  const estimateId = `est_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const record = {
    estimateId,
    createdAt: Date.now(),
    spent: false,
    reserved: false,
    proxy: true,
    kind: 'tool',
    tool,
    totalCredits: credits,
    note: 'Proxy estimate — verify against ElevenLabs billing before relying on it.',
    argv: built.argv,
    fingerprint: built.fingerprint,
    sourceStagingRel: path.basename(sourceAudioPath),
  };
  estimates.set(estimateId, record);
  return {
    ok: true,
    estimateId,
    tool,
    totalCredits: credits,
    proxy: true,
    note: record.note,
    fingerprint: built.fingerprint,
  };
}

export async function approveAndRunElevenLabsTool({
  estimateId,
  confirmSpend = false,
} = {}) {
  if (!confirmSpend) {
    throw new ElevenLabsCliError(
      'APPROVAL_REQUIRED',
      'confirmSpend:true is required before running this ElevenLabs tool',
    );
  }
  const estimate = estimates.get(estimateId);
  if (!estimate || estimate.kind !== 'tool') {
    throw new ElevenLabsCliError('ESTIMATE_NOT_FOUND', 'Tool estimate expired or unknown');
  }
  if (estimate.spent) {
    throw new ElevenLabsCliError('ALREADY_SPENT', 'This estimate was already used');
  }
  if (estimate.reserved) {
    throw new ElevenLabsCliError('SPEND_RESERVED', 'A tool run is already in progress for this estimate');
  }

  const cli = await detectElevenLabsCli();
  if (!cli.ok) {
    throw new ElevenLabsCliError(cli.code || 'CLI_MISSING', cli.error || 'CLI missing');
  }

  estimate.reserved = true;
  try {
    const raw = await runElevenLabs(estimate.argv, {
      executable: cli.executable,
      timeoutMs: 300_000,
      parseJson: true,
    });
    estimate.spent = true;
    estimate.reserved = false;
    return {
      ok: true,
      tool: estimate.tool,
      result: raw,
      fingerprint: estimate.fingerprint,
      totalCredits: estimate.totalCredits,
    };
  } catch (err) {
    estimate.reserved = false;
    throw err;
  }
}

export { fingerprintKey };

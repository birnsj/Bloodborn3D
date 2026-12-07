/**
 * Video edit operations on an OpenArt staging clip (dev only).
 *
 * Edits never touch the paid original: each edit writes a new `<stagingId>.e<N>.mp4` and points the
 * staging meta at it, so Import to Videos picks up the edited clip and Revert restores the original.
 * The runner and probe are injectable so tests do not need ffmpeg.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  VideoEditError,
  buildConcatArgv,
  buildExtractFrameArgv,
  buildMuteArgv,
  buildReplaceAudioArgv,
  buildSpeedArgv,
  buildTrimArgv,
  validateSpeed,
  validateTrim,
  VIDEO_EDIT_OPS,
} from '../../providers/video/ffmpegArgs.js';
import { detectFfmpeg, probeFile, runFfmpeg } from './ffmpegRunner.js';

const STAGING_ID = /^stg_[a-f0-9]{12}$/i;
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);

// One edit at a time per process: edits rewrite the staging meta, so they must not interleave.
let queue = Promise.resolve();
/** Exported so image edits on the same staging files queue behind video edits. */
export function serialized(fn) {
  const run = queue.then(fn);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

/** `force` re-runs detection (after installing ffmpeg); otherwise a found ffmpeg is cached. */
export async function getVideoToolsStatus({ detect = detectFfmpeg, force = false } = {}) {
  const tools = await detect({ force });
  return {
    ok: tools.ok,
    ffmpeg: tools.ffmpeg || null,
    version: tools.version || null,
    error: tools.ok ? null : tools.error,
    code: tools.ok ? null : (tools.code || 'FFMPEG_MISSING'),
  };
}

async function readVideoStaging(stagingId, stagingRoot) {
  if (typeof stagingId !== 'string' || !STAGING_ID.test(stagingId)) {
    throw new VideoEditError('INVALID_STAGING_ID', `Invalid stagingId: ${stagingId}`);
  }
  const root = path.resolve(stagingRoot);
  const metaPath = path.join(root, `${stagingId}.json`);
  let meta;
  try {
    meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') throw new VideoEditError('NOT_FOUND', 'Staging clip not found');
    throw err;
  }
  const fileName = path.basename(String(meta.fileName || ''));
  const ext = path.extname(fileName).toLowerCase();
  if (meta.media === 'image' || IMAGE_EXTS.has(ext)) {
    throw new VideoEditError('INVALID_VIDEO', 'Staging result is an image, not a video');
  }
  const abs = path.resolve(root, fileName);
  if (!abs.startsWith(root + path.sep)) {
    throw new VideoEditError('PATH_TRAVERSAL', 'Staging path rejected');
  }
  try {
    await fs.access(abs);
  } catch {
    throw new VideoEditError('NOT_FOUND', 'Staging clip file is missing');
  }
  return { meta, metaPath, abs, root };
}

export async function writeMeta(metaPath, meta) {
  const tmp = `${metaPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  try {
    await fs.rename(tmp, metaPath);
  } catch {
    // Windows cannot rename over an existing file.
    await fs.rm(metaPath, { force: true });
    await fs.rename(tmp, metaPath);
  }
}

function sanitizeParams(op, params) {
  const p = params || {};
  switch (op) {
    case 'trim':
      return {
        startSec: p.startSec ?? 0,
        endSec: p.endSec ?? null,
        fadeInMs: p.fadeInMs ?? 0,
        fadeOutMs: p.fadeOutMs ?? 0,
      };
    case 'speed': return { factor: p.factor };
    case 'replace-audio': return { assetId: p.assetId || null };
    case 'concat': return { assetId: p.assetId || null, position: p.position === 'before' ? 'before' : 'after' };
    default: return {};
  }
}

async function removeQuietly(file) {
  try {
    await fs.rm(file, { force: true });
  } catch {
    // best effort
  }
}

/**
 * Apply one edit to the staging clip.
 * @param {{ stagingId: string, op: string, params?: object, assetPath?: string|null,
 *   stagingRoot: string, run?: Function, probe?: Function }} opts
 *   `assetPath` is the absolute path the caller resolved for `params.assetId` (replace-audio / concat).
 */
export function applyVideoEdit({
  stagingId, op, params = {}, assetPath = null, stagingRoot, run = runFfmpeg, probe = probeFile,
}) {
  return serialized(async () => {
    if (!VIDEO_EDIT_OPS.includes(op)) {
      throw new VideoEditError('INVALID_OP', `Unknown video edit: ${op}`);
    }
    const { meta, metaPath, abs, root } = await readVideoStaging(stagingId, stagingRoot);
    const info = await probe(abs);
    const version = (Number(meta.editVersion) || 0) + 1;
    const outName = `${stagingId}.e${version}.mp4`;
    const out = path.join(root, outName);

    let argv;
    if (op === 'trim') {
      const t = validateTrim({ ...params, durationSec: info.durationSec });
      argv = buildTrimArgv({ input: abs, output: out, ...t, hasAudio: info.hasAudio });
    } else if (op === 'speed') {
      const factor = validateSpeed(params.factor);
      argv = buildSpeedArgv({
        input: abs, output: out, factor, hasAudio: info.hasAudio, fps: info.fps,
      });
    } else if (op === 'mute') {
      if (!info.hasAudio) throw new VideoEditError('NO_AUDIO', 'This clip has no audio track to remove');
      argv = buildMuteArgv({ input: abs, output: out });
    } else if (op === 'replace-audio') {
      if (!assetPath) throw new VideoEditError('INVALID_ASSET', 'Pick a Sounds/ audio asset');
      const audio = await probe(assetPath, { requireVideo: false });
      if (!audio.hasAudio) throw new VideoEditError('INVALID_ASSET', 'That asset has no audio track');
      argv = buildReplaceAudioArgv({ input: abs, audioInput: assetPath, output: out });
    } else {
      if (!assetPath) throw new VideoEditError('INVALID_ASSET', 'Pick a Videos/ clip to join');
      const other = await probe(assetPath);
      const mine = { path: abs, hasAudio: info.hasAudio };
      const theirs = { path: assetPath, hasAudio: other.hasAudio };
      const inputs = params.position === 'before' ? [theirs, mine] : [mine, theirs];
      // Match the current clip so its framing and frame rate stay put.
      argv = buildConcatArgv({
        inputs,
        output: out,
        width: info.width || other.width || 1280,
        height: info.height || other.height || 720,
        fps: info.fps || other.fps || 30,
      });
    }

    try {
      await run(argv);
    } catch (err) {
      await removeQuietly(out);
      throw err;
    }

    let after;
    try {
      after = await probe(out);
    } catch (err) {
      await removeQuietly(out);
      throw err;
    }
    const stat = await fs.stat(out);

    const original = meta.originalFileName || meta.fileName;
    const previous = path.basename(String(meta.fileName || ''));
    const next = {
      ...meta,
      originalFileName: original,
      fileName: outName,
      relativePath: outName,
      absolutePath: out,
      bytes: stat.size,
      editVersion: version,
      edits: [
        ...(Array.isArray(meta.edits) ? meta.edits : []),
        { op, params: sanitizeParams(op, params), at: Date.now() },
      ],
    };
    await writeMeta(metaPath, next);
    // Keep only the original and the current edit on disk.
    if (previous && previous !== original) await removeQuietly(path.join(root, previous));

    return { ok: true, staging: next, probe: after };
  });
}

/** Point the staging clip back at the original generation and drop edited copies. */
export function revertVideoEdits({ stagingId, stagingRoot, probe = probeFile }) {
  return serialized(async () => {
    const { meta, metaPath, root } = await readVideoStaging(stagingId, stagingRoot);
    const original = meta.originalFileName;
    if (!original || original === meta.fileName) {
      return { ok: true, staging: meta, probe: await probe(path.join(root, path.basename(meta.fileName))) };
    }
    const originalAbs = path.join(root, path.basename(original));
    try {
      await fs.access(originalAbs);
    } catch {
      throw new VideoEditError('NOT_FOUND', 'The original clip is missing, so it cannot be restored');
    }
    const stat = await fs.stat(originalAbs);
    const current = path.basename(meta.fileName);
    const next = {
      ...meta,
      fileName: path.basename(original),
      relativePath: path.basename(original),
      absolutePath: originalAbs,
      bytes: stat.size,
      editVersion: 0,
      edits: [],
    };
    delete next.originalFileName;
    await writeMeta(metaPath, next);
    await removeQuietly(path.join(root, current));
    return { ok: true, staging: next, probe: await probe(originalAbs) };
  });
}

/**
 * Save one frame as a reference image (`ref_*.png`, the same shape as a reference upload), ready
 * to use as the image2video reference.
 */
export function extractVideoFrame({
  stagingId, atSec = 0, last = false, stagingRoot, run = runFfmpeg, probe = probeFile,
}) {
  return serialized(async () => {
    const { abs, root } = await readVideoStaging(stagingId, stagingRoot);
    const info = await probe(abs);
    const at = Number(atSec);
    if (!last) {
      if (!Number.isFinite(at) || at < 0) {
        throw new VideoEditError('INVALID_PARAMS', 'Frame time must be 0 or more');
      }
      if (info.durationSec != null && at > info.durationSec) {
        throw new VideoEditError('INVALID_PARAMS', 'Frame time is past the end of the clip');
      }
    }
    const refId = `ref_${Date.now().toString(36)}`;
    const fileName = `${refId}.png`;
    const out = path.join(root, fileName);
    try {
      await run(buildExtractFrameArgv({ input: abs, output: out, atSec: at, last }));
    } catch (err) {
      await removeQuietly(out);
      throw err;
    }
    let stat;
    try {
      stat = await fs.stat(out);
    } catch {
      throw new VideoEditError('FFMPEG_FAILED', 'ffmpeg did not produce a frame');
    }
    return {
      ok: true,
      stagingId: refId,
      fileName,
      absolutePath: out,
      bytes: stat.size,
      width: info.width,
      height: info.height,
      atSec: last ? info.durationSec : at,
    };
  });
}

/**
 * Copy a project video (Videos/ asset) into a staging slot so the edit tools can work on it.
 * The asset itself is never touched: edits land on the staged copy and only become a new asset when
 * the user imports the result. `assetPath` is the absolute path the caller resolved for the asset.
 */
export async function stageVideoAsset({
  assetPath, assetId = null, assetName = null, stagingRoot,
}) {
  const ext = path.extname(String(assetPath || '')).toLowerCase();
  if (!VIDEO_EXTS.has(ext)) {
    throw new VideoEditError('INVALID_VIDEO', `Unsupported video type: ${ext || '(none)'}`);
  }
  const root = path.resolve(stagingRoot);
  await fs.mkdir(root, { recursive: true });
  const stagingId = `stg_${randomBytes(6).toString('hex')}`;
  const fileName = `${stagingId}${ext}`;
  const dest = path.join(root, fileName);
  await fs.copyFile(assetPath, dest);
  const stat = await fs.stat(dest);
  const meta = {
    stagingId,
    media: 'video',
    // Not an OpenArt generation: no job, model or prompt; the source asset is recorded instead.
    jobId: null,
    generationId: null,
    prompt: null,
    modelId: null,
    mode: null,
    sourceAssetId: assetId,
    sourceAssetName: assetName,
    fileName,
    relativePath: fileName,
    absolutePath: dest,
    bytes: stat.size,
    createdAt: Date.now(),
  };
  await writeMeta(path.join(root, `${stagingId}.json`), meta);
  return { ok: true, staging: meta };
}

/** Probe the current staging clip (duration, size, audio) for the UI. */
export async function probeStagingVideo({ stagingId, stagingRoot, probe = probeFile }) {
  const { abs, meta } = await readVideoStaging(stagingId, stagingRoot);
  return {
    ok: true,
    probe: await probe(abs),
    edited: Boolean(meta.originalFileName && meta.originalFileName !== meta.fileName),
    editCount: Array.isArray(meta.edits) ? meta.edits.length : 0,
  };
}

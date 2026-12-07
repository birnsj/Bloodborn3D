/**
 * Image edits on an OpenArt staging result (dev only).
 *
 * The same shape as the video edits (`videoEditSession.js`): the paid original is never touched.
 * Each edit writes a new `<stagingId>.e<N>.<ext>` and points the staging meta at it, so Import
 * Texture, Create Material, Save to Project Art and Send to Meshy all use the edited picture, and
 * Revert restores the original.
 *
 * Unlike video there is no ffmpeg here: the editor renders the edits on a canvas and uploads the
 * finished picture. `upscalePictureBuffer` is the one server-side job: it runs the local Real-ESRGAN
 * (`upscaleRunner.js`) on a picture the Edit Image window sends, and stores nothing.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { serialized, writeMeta } from '../video/videoEditSession.js';
import { UPSCALE_MODEL, UPSCALE_SCALES, runUpscale } from './upscaleRunner.js';

const STAGING_ID = /^stg_[a-f0-9]{12}$/i;
const IMAGE_EXTS = new Set(['.png', '.jpg', '.webp', '.gif']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
export const MAX_EDITED_IMAGE_BYTES = 25 * 1024 * 1024;

/** `dialog` is an edit made in the Edit Image window (crop box, several changes at once). */
export const IMAGE_EDIT_OPS = Object.freeze([
  'rotate-left', 'rotate-right', 'flip-horizontal', 'flip-vertical',
  'crop', 'resize', 'adjust', 'dialog',
]);

export class ImageEditError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ImageEditError';
    this.code = code;
  }
}

async function removeQuietly(file) {
  try {
    await fs.rm(file, { force: true, recursive: true });
  } catch {
    // best effort
  }
}

async function readImageStaging(stagingId, stagingRoot) {
  if (typeof stagingId !== 'string' || !STAGING_ID.test(stagingId)) {
    throw new ImageEditError('INVALID_STAGING_ID', `Invalid stagingId: ${stagingId}`);
  }
  const root = path.resolve(stagingRoot);
  const metaPath = path.join(root, `${stagingId}.json`);
  let meta;
  try {
    meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') throw new ImageEditError('NOT_FOUND', 'Staging result not found');
    throw err;
  }
  const fileName = path.basename(String(meta.fileName || ''));
  const ext = path.extname(fileName).toLowerCase();
  if (meta.media === 'video' || VIDEO_EXTS.has(ext)) {
    throw new ImageEditError('INVALID_IMAGE', 'Staging result is a video, not an image');
  }
  const abs = path.resolve(root, fileName);
  if (!abs.startsWith(root + path.sep)) {
    throw new ImageEditError('PATH_TRAVERSAL', 'Staging path rejected');
  }
  try {
    await fs.access(abs);
  } catch {
    throw new ImageEditError('NOT_FOUND', 'Staging image file is missing');
  }
  return { meta, metaPath, abs, root };
}

/** Keep only small plain values, so the meta stays readable whatever the caller sends. */
export function sanitizeEditParams(params) {
  const out = {};
  if (!params || typeof params !== 'object') return out;
  for (const [key, value] of Object.entries(params).slice(0, 12)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,23}$/.test(key)) continue;
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') out[key] = value.slice(0, 40);
  }
  return out;
}

/**
 * Make a new file the current staging image. `write(outPath)` creates it; on any failure the
 * new file is removed and the meta is left as it was.
 */
async function commitEdit({ stagingId, stagingRoot, op, params, ext, write }) {
  const { meta, metaPath, abs, root } = await readImageStaging(stagingId, stagingRoot);
  const version = (Number(meta.editVersion) || 0) + 1;
  const outName = `${stagingId}.e${version}${ext}`;
  const out = path.join(root, outName);
  let next;
  try {
    await write(out, { current: abs });
    const { size } = await fs.stat(out);
    const original = meta.originalFileName || meta.fileName;
    next = {
      ...meta,
      originalFileName: original,
      fileName: outName,
      relativePath: outName,
      absolutePath: out,
      bytes: size,
      editVersion: version,
      edits: [
        ...(Array.isArray(meta.edits) ? meta.edits : []),
        { op, params: sanitizeEditParams(params), at: Date.now() },
      ],
    };
    await writeMeta(metaPath, next);
  } catch (err) {
    await removeQuietly(out);
    throw err;
  }
  // Keep only the original and the current edit on disk.
  const previous = path.basename(String(meta.fileName || ''));
  if (previous && previous !== path.basename(next.originalFileName)) await removeQuietly(path.join(root, previous));
  return { ok: true, staging: next };
}

/**
 * Store an edited picture as the current staging image.
 * @param {{ stagingId: string, op: string, params?: object, buffer: Buffer, ext: string,
 *   stagingRoot: string }} opts  `ext` is the real format of `buffer` (the caller checked its bytes).
 */
export function applyImageEdit({
  stagingId, op, params = {}, buffer, ext, stagingRoot,
}) {
  return serialized(async () => {
    if (!IMAGE_EDIT_OPS.includes(op)) throw new ImageEditError('INVALID_OP', `Unknown image edit: ${op}`);
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ImageEditError('INVALID_IMAGE', 'Empty image');
    if (buffer.length > MAX_EDITED_IMAGE_BYTES) {
      throw new ImageEditError('BODY_TOO_LARGE', `Edited image exceeds ${MAX_EDITED_IMAGE_BYTES} bytes`);
    }
    if (!IMAGE_EXTS.has(ext)) throw new ImageEditError('INVALID_IMAGE', `Unsupported image type: ${ext}`);
    return commitEdit({
      stagingId, stagingRoot, op, params, ext, write: (out) => fs.writeFile(out, buffer),
    });
  });
}

/** Formats the local upscaler can read. */
const UPSCALE_INPUT_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

/**
 * AI-upscale the picture the Edit Image window is showing with the local Real-ESRGAN: the window
 * sends it and gets the bigger PNG back. Nothing is stored in the project or the staging folder; the
 * temporary files are removed whatever happens. `run` and `tempRoot` are injectable for tests.
 * @param {{ buffer: Buffer, ext: string, scale: number }} opts  `ext` is the real format of `buffer`.
 * @returns {Promise<{ ok: true, buffer: Buffer, scale: number, model: string }>}
 */
export function upscalePictureBuffer({
  buffer, ext, scale, run = runUpscale, tempRoot = os.tmpdir(),
}) {
  return serialized(async () => {
    const factor = Number(scale);
    if (!UPSCALE_SCALES.includes(factor)) {
      throw new ImageEditError('INVALID_PARAMS', `Upscale must be ${UPSCALE_SCALES.join('x or ')}x`);
    }
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ImageEditError('INVALID_IMAGE', 'Empty image');
    if (buffer.length > MAX_EDITED_IMAGE_BYTES) {
      throw new ImageEditError('BODY_TOO_LARGE', `Image exceeds ${MAX_EDITED_IMAGE_BYTES} bytes`);
    }
    if (!UPSCALE_INPUT_EXTS.has(ext)) {
      throw new ImageEditError('INVALID_IMAGE', 'The upscaler reads PNG, JPEG and WebP only.');
    }
    const dir = await fs.mkdtemp(path.join(tempRoot, 'bb-upscale-'));
    try {
      const input = path.join(dir, `in${ext}`);
      const output = path.join(dir, 'out.png');
      await fs.writeFile(input, buffer);
      await run({ input, output, scale: factor });
      return {
        ok: true, buffer: await fs.readFile(output), scale: factor, model: UPSCALE_MODEL,
      };
    } finally {
      await removeQuietly(dir);
    }
  });
}

/** Point the staging result back at the original generation and drop the edited copy. */
export function revertImageEdits({ stagingId, stagingRoot }) {
  return serialized(async () => {
    const { meta, metaPath, root } = await readImageStaging(stagingId, stagingRoot);
    const original = meta.originalFileName;
    if (!original || original === meta.fileName) return { ok: true, staging: meta };
    const originalAbs = path.join(root, path.basename(original));
    try {
      await fs.access(originalAbs);
    } catch {
      throw new ImageEditError('NOT_FOUND', 'The original image is missing, so it cannot be restored');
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
    return { ok: true, staging: next };
  });
}

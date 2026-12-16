/**
 * Shared filesystem helpers for local Vite middleware (assets, concept library).
 * No new dependencies — temp+rename atomicity and a simple async mutex.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

/** Default JSON body cap for editor APIs (bytes). */
export const DEFAULT_JSON_BODY_LIMIT = 2 * 1024 * 1024;
/** Default binary upload cap (textures / references). */
export const DEFAULT_UPLOAD_LIMIT = 25 * 1024 * 1024;
/** Mesh upload cap. */
export const DEFAULT_MESH_UPLOAD_LIMIT = 50 * 1024 * 1024;

/**
 * Create a FIFO async mutex for read-modify-write critical sections.
 */
export function createAsyncMutex() {
  let tail = Promise.resolve();
  return function withLock(fn) {
    const run = tail.then(() => fn());
    // Prevent a rejected critical section from permanently poisoning the queue.
    tail = run.then(() => undefined, () => undefined);
    return run;
  };
}

/**
 * Ids that become file names (`<id>.json`). Letters, digits, `_ - .` only, no
 * leading dot, no `..`, no separators. Rejects anything that could leave its folder.
 */
export function isSafeEntityId(id) {
  return typeof id === 'string'
    && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(id)
    && !id.includes('..');
}

/** Throw a 400-style error when a client-supplied id is not a safe file name. */
export function requireSafeEntityId(id) {
  if (!isSafeEntityId(id)) {
    throw Object.assign(new Error(`Invalid id: ${JSON.stringify(String(id).slice(0, 40))}`), {
      code: 'INVALID_ID',
    });
  }
  return id;
}

/**
 * Atomic text/binary write: write temp beside destination, then rename.
 * On Windows, rename cannot overwrite — move the existing file aside first.
 * Never `rm` the destination before the new file is in place (a failed second
 * rename used to leave libraries like `characters/index.json` deleted).
 */
export async function atomicWriteFile(destPath, data, encoding = undefined) {
  const dir = path.dirname(destPath);
  await fs.mkdir(dir, { recursive: true });
  const stamp = `${process.pid}.${Date.now()}`;
  const base = path.basename(destPath);
  const tmp = path.join(dir, `.${base}.${stamp}.tmp`);
  const bak = path.join(dir, `.${base}.${stamp}.bak`);
  try {
    if (encoding) await fs.writeFile(tmp, data, encoding);
    else await fs.writeFile(tmp, data);
    try {
      await fs.rename(tmp, destPath);
      return;
    } catch {
      // Windows (and some network FS): cannot rename over an existing file.
    }
    let movedAside = false;
    try {
      await fs.rename(destPath, bak);
      movedAside = true;
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
    try {
      await fs.rename(tmp, destPath);
    } catch (err) {
      if (movedAside) {
        try { await fs.rename(bak, destPath); } catch { /* best-effort restore */ }
      }
      throw err;
    }
    try { await fs.unlink(bak); } catch { /* ignore */ }
  } catch (err) {
    try { await fs.unlink(tmp); } catch { /* ignore */ }
    throw err;
  }
}

export async function atomicWriteJson(destPath, value) {
  await atomicWriteFile(destPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/**
 * Read request body with a hard size limit. Rejects when exceeded.
 */
export function readBodyBufferLimited(req, limitBytes = DEFAULT_UPLOAD_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      req.destroy?.();
      reject(err);
    };
    req.on('data', (c) => {
      total += c.length;
      if (total > limitBytes) {
        const err = new Error(`Request body exceeds ${limitBytes} bytes`);
        err.code = 'BODY_TOO_LARGE';
        fail(err);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', fail);
  });
}

export function readBodyLimited(req, limitBytes = DEFAULT_JSON_BODY_LIMIT) {
  return readBodyBufferLimited(req, limitBytes).then((buf) => buf.toString('utf8'));
}

/**
 * Detect common image formats from magic bytes (not filename).
 * @returns {'png'|'jpeg'|'webp'|'gif'|'hdr'|'exr'|null}
 */
export function detectImageMagic(buffer) {
  if (!buffer || buffer.length < 12) return null;
  const b = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif';
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46
    && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return 'webp';
  }
  // OpenEXR magic: 76 2f 31 01
  if (b[0] === 0x76 && b[1] === 0x2f && b[2] === 0x31 && b[3] === 0x01) return 'exr';
  // Radiance HDR: "#?RADIANCE" or "#?RGBE"
  const head = b.subarray(0, Math.min(16, b.length)).toString('ascii');
  if (head.startsWith('#?RADIANCE') || head.startsWith('#?RGBE')) return 'hdr';
  return null;
}

export function extensionForImageMagic(kind) {
  if (kind === 'jpeg') return '.jpg';
  if (kind === 'png' || kind === 'gif' || kind === 'webp' || kind === 'hdr' || kind === 'exr') {
    return `.${kind}`;
  }
  return null;
}

/**
 * Resolve a path under `root`, rejecting traversal.
 */
export function resolveContainedPath(root, relPath) {
  if (!relPath || typeof relPath !== 'string') throw Object.assign(new Error('Missing path'), { code: 'PATH_INVALID' });
  const cleaned = relPath.replace(/^[/\\]+/, '').replace(/\\/g, '/');
  if (cleaned.includes('..')) {
    throw Object.assign(new Error('Path traversal rejected'), { code: 'PATH_TRAVERSAL' });
  }
  const rootResolved = path.resolve(root);
  const full = path.resolve(rootResolved, cleaned);
  if (full !== rootResolved && !full.startsWith(rootResolved + path.sep)) {
    throw Object.assign(new Error('Path traversal rejected'), { code: 'PATH_TRAVERSAL' });
  }
  return full;
}

/**
 * Parse a single-range `Range: bytes=…` header against a body of `size` bytes.
 * @returns {{ start: number, end: number } | 'invalid' | null} null when there is no usable header.
 */
export function parseByteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(header || '').trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return 'invalid';
  let start;
  let end;
  if (rawStart === '') {
    // Suffix range: the last N bytes.
    const n = Number(rawEnd);
    if (n === 0) return 'invalid';
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (start >= size || start > end) return 'invalid';
  return { start, end };
}

/**
 * Send a buffer, honoring a Range request. Browsers cannot seek a <video> without byte ranges, so
 * the video preview endpoints need this for Set In / Set Out and scrubbing.
 */
export function sendBufferWithRange(req, res, buffer, contentType) {
  const size = buffer.length;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = parseByteRange(req.headers?.range, size);
  if (range === 'invalid') {
    res.statusCode = 416;
    res.setHeader('Content-Range', `bytes */${size}`);
    res.end();
    return;
  }
  if (!range) {
    res.statusCode = 200;
    res.setHeader('Content-Length', String(size));
    res.end(buffer);
    return;
  }
  res.statusCode = 206;
  res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  res.setHeader('Content-Length', String(range.end - range.start + 1));
  res.end(buffer.subarray(range.start, range.end + 1));
}

function isLoopbackHostname(hostname) {
  return hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '[::1]'
    || hostname === '::1';
}

/**
 * Host header is loopback (blocks LAN / DNS-rebinding). Does not inspect Origin or
 * Sec-Fetch-Site — use for top-level OAuth redirects that leave the IdP and land on
 * localhost (those send Sec-Fetch-Site: cross-site by design).
 */
export function isLocalDevLoopbackHost(req) {
  const host = String(req.headers?.host || '').split(',')[0].trim().toLowerCase();
  if (!host) return false;
  return isLoopbackHostname(host.replace(/:\d+$/, ''));
}

/**
 * True only for requests that come from this machine AND from our own pages.
 *
 * - Host must be loopback (blocks LAN access and DNS rebinding).
 * - Origin, when the browser sends one, must also be loopback. A page on another site can still
 *   POST to http://localhost:5173, and the Host header alone would not catch that (CSRF).
 * - Sec-Fetch-Site: cross-site is rejected for the same reason.
 * Requests with no Origin (Node scripts, curl, same-origin GETs) are allowed.
 * OAuth browser callbacks: use {@link isLocalDevLoopbackHost} instead.
 */
export function isLocalDevHost(req) {
  if (!isLocalDevLoopbackHost(req)) return false;

  const fetchSite = String(req.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') return false;

  const origin = req.headers?.origin;
  if (origin != null && origin !== '') {
    try {
      // An opaque origin ("null", e.g. sandboxed iframe) fails to parse and is rejected.
      if (!isLoopbackHostname(new URL(String(origin)).hostname)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

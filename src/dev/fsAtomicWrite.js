/**
 * Atomic text/JSON writes for Node-side sessions (Drive tokens, Tripo/Meshy
 * job sidecars). Same temp+rename pattern as vite-plugins/fsSafety.js and
 * openaiSession writeKeyJson — keeps a prior valid file intact on crash.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * @param {string} destPath
 * @param {string|Buffer|Uint8Array} data
 * @param {BufferEncoding} [encoding='utf8']
 */
export async function atomicWriteFile(destPath, data, encoding = 'utf8') {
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

/** @param {string} destPath @param {unknown} value */
export async function atomicWriteJson(destPath, value) {
  await atomicWriteFile(destPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

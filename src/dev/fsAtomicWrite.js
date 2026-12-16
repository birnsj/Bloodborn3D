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
  const tmp = path.join(
    dir,
    `.${path.basename(destPath)}.${process.pid}.${Date.now()}.tmp`,
  );
  try {
    if (encoding) await fs.writeFile(tmp, data, encoding);
    else await fs.writeFile(tmp, data);
    try {
      await fs.rename(tmp, destPath);
    } catch {
      // Windows cannot rename over an existing file — replace then rename.
      await fs.rm(destPath, { force: true });
      await fs.rename(tmp, destPath);
    }
  } catch (err) {
    try { await fs.unlink(tmp); } catch { /* ignore */ }
    throw err;
  }
}

/** @param {string} destPath @param {unknown} value */
export async function atomicWriteJson(destPath, value) {
  await atomicWriteFile(destPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

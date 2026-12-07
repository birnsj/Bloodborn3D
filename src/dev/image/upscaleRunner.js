/**
 * Locate and run a local Real-ESRGAN (realesrgan-ncnn-vulkan) for AI upscaling (dev machine only).
 * Free and local: it runs on this machine's GPU through Vulkan and sends nothing anywhere.
 * Never uses a shell: argv is an array of strings passed straight to the executable.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const WINDOWS = process.platform === 'win32';
const EXE_NAME = `realesrgan-ncnn-vulkan${WINDOWS ? '.exe' : ''}`;
const STDERR_TAIL = 1500;

/** The general-purpose (photo / texture) model shipped with the official build. */
export const UPSCALE_MODEL = 'realesrgan-x4plus';
/**
 * realesrgan-x4plus only works at its own 4x. Asking it for `-s 2` yields a 2x-sized file holding the
 * top-left corner of the 4x picture, so the runner refuses anything else; the Edit Image window gets
 * a 2x by shrinking the 4x result in the browser.
 */
export const UPSCALE_SCALES = Object.freeze([4]);

export class UpscaleError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'UpscaleError';
    this.code = code;
  }
}

/** argv for one upscale. Pure, so it can be tested without the program installed. */
export function buildUpscaleArgv({ input, output, scale, modelsDir }) {
  if (!UPSCALE_SCALES.includes(scale)) {
    throw new UpscaleError('INVALID_PARAMS', `Upscale must be ${UPSCALE_SCALES.join('x or ')}x`);
  }
  for (const [name, value] of [['input', input], ['output', output], ['modelsDir', modelsDir]]) {
    if (typeof value !== 'string' || !value) throw new UpscaleError('INVALID_ARGV', `Missing ${name}`);
  }
  return ['-i', input, '-o', output, '-n', UPSCALE_MODEL, '-s', String(scale), '-m', modelsDir, '-f', 'png'];
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function candidates() {
  const found = [];
  if (process.env.REALESRGAN_PATH) found.push(process.env.REALESRGAN_PATH);
  if (WINDOWS && process.env.LOCALAPPDATA) {
    found.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'realesrgan-ncnn-vulkan', EXE_NAME));
  }
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (dir) found.push(path.join(dir, EXE_NAME));
  }
  return found;
}

let cached = null;

/**
 * Find the program and its model files. A hit is cached; a miss is re-checked on every call, so
 * installing it while the dev server runs works after Check again.
 */
export async function detectUpscaler({ force = false } = {}) {
  if (cached && !force) return cached;
  for (const exe of candidates()) {
    if (!(await exists(exe))) continue;
    const modelsDir = path.join(path.dirname(exe), 'models');
    if (!(await exists(path.join(modelsDir, `${UPSCALE_MODEL}.param`)))) continue;
    cached = { ok: true, exe, modelsDir, model: UPSCALE_MODEL };
    return cached;
  }
  return {
    ok: false,
    exe: null,
    modelsDir: null,
    model: UPSCALE_MODEL,
    code: 'UPSCALER_MISSING',
    error: 'The local AI upscaler (Real-ESRGAN) was not found. Install realesrgan-ncnn-vulkan '
      + '(with its models folder) and set REALESRGAN_PATH, then click Check again.',
  };
}

/** Upscale `input` into `output` (a .png path). */
export async function runUpscale({ input, output, scale, timeoutMs = 10 * 60_000 }) {
  const tools = await detectUpscaler();
  if (!tools.ok) throw new UpscaleError('UPSCALER_MISSING', tools.error);
  const argv = buildUpscaleArgv({ input, output, scale, modelsDir: tools.modelsDir });
  await new Promise((resolve, reject) => {
    const child = spawn(tools.exe, argv, { shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(reject, new UpscaleError('TIMEOUT', 'The upscale took too long and was stopped'));
    }, timeoutMs);
    child.stderr.on('data', (d) => { stderr = (stderr + d.toString('utf8')).slice(-STDERR_TAIL * 2); });
    child.on('error', (err) => finish(reject, new UpscaleError(
      err.code === 'ENOENT' ? 'UPSCALER_MISSING' : 'SPAWN_FAILED',
      err.message,
    )));
    child.on('close', (code) => {
      if (code === 0) finish(resolve);
      else finish(reject, new UpscaleError('UPSCALE_FAILED', stderr.trim().slice(-STDERR_TAIL) || `Upscaler exited ${code}`));
    });
  });
  // The program can exit 0 without writing anything (for example an unreadable input).
  if (!(await exists(output))) throw new UpscaleError('UPSCALE_FAILED', 'The upscaler did not write a picture');
}

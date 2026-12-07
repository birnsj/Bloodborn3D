/**
 * Locate and run a local ffmpeg / ffprobe (dev machine only; nothing here ships in a build).
 * Never uses a shell: argv is an array of strings passed straight to the executable.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { VideoEditError, parseProbe } from '../../providers/video/ffmpegArgs.js';

const WINDOWS = process.platform === 'win32';
const EXE = WINDOWS ? '.exe' : '';
const STDERR_TAIL = 1500;

function spawnCapture(exe, args, { timeoutMs = 30_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new VideoEditError('TIMEOUT', `ffmpeg timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new VideoEditError(
        err.code === 'ENOENT' ? 'FFMPEG_MISSING' : 'SPAWN_FAILED',
        err.message,
      ));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, code: code ?? 1 });
    });
  });
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function candidateExecutables(name) {
  const found = [];
  const override = name === 'ffmpeg' ? process.env.FFMPEG_PATH : process.env.FFPROBE_PATH;
  if (override) found.push(override);
  try {
    const out = await spawnCapture(WINDOWS ? 'where' : 'which', [name], { timeoutMs: 5000 });
    for (const line of out.stdout.split(/\r?\n/)) {
      if (line.trim()) found.push(line.trim());
    }
  } catch {
    // fall through to well-known install locations
  }
  if (WINDOWS) {
    const local = process.env.LOCALAPPDATA;
    const home = process.env.USERPROFILE;
    if (local) found.push(path.join(local, 'Microsoft', 'WinGet', 'Links', `${name}${EXE}`));
    if (home) found.push(path.join(home, 'scoop', 'shims', `${name}${EXE}`));
    found.push(
      path.join('C:\\ProgramData\\chocolatey\\bin', `${name}${EXE}`),
      path.join('C:\\ffmpeg\\bin', `${name}${EXE}`),
    );
  } else {
    found.push(`/usr/local/bin/${name}`, `/usr/bin/${name}`, `/opt/homebrew/bin/${name}`);
  }
  const seen = new Set();
  const out = [];
  for (const p of found) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (await exists(p)) out.push(p);
  }
  return out;
}

let cached = null;

/**
 * Find a working ffmpeg + ffprobe. Result is cached once found; a miss is re-checked each call so
 * installing ffmpeg while the dev server runs works after a status refresh.
 * @returns {Promise<{ ok: boolean, ffmpeg: string|null, ffprobe: string|null, version: string|null, error?: string, code?: string }>}
 */
export async function detectFfmpeg({ force = false } = {}) {
  if (cached && !force) return cached;
  const ffmpegs = await candidateExecutables('ffmpeg');
  for (const exe of ffmpegs) {
    try {
      const { stdout, code } = await spawnCapture(exe, ['-version'], { timeoutMs: 8000 });
      if (code !== 0) continue;
      const siblingProbe = path.join(path.dirname(exe), `ffprobe${EXE}`);
      const probes = await candidateExecutables('ffprobe');
      const ffprobe = (await exists(siblingProbe)) ? siblingProbe : (probes[0] || null);
      if (!ffprobe) continue;
      cached = {
        ok: true,
        ffmpeg: exe,
        ffprobe,
        version: stdout.split(/\r?\n/)[0]?.trim() || null,
      };
      return cached;
    } catch {
      // try the next candidate
    }
  }
  return {
    ok: false,
    ffmpeg: ffmpegs[0] || null,
    ffprobe: null,
    version: null,
    code: 'FFMPEG_MISSING',
    error: 'ffmpeg / ffprobe not found. Install ffmpeg (for example `winget install Gyan.FFmpeg`) '
      + 'and restart the dev server, or set FFMPEG_PATH.',
  };
}

async function requireTools() {
  const tools = await detectFfmpeg();
  if (!tools.ok) throw new VideoEditError('FFMPEG_MISSING', tools.error);
  return tools;
}

/** Run ffmpeg with a validated argv. */
export async function runFfmpeg(argv, { timeoutMs = 5 * 60_000 } = {}) {
  if (!Array.isArray(argv) || argv.some((a) => typeof a !== 'string')) {
    throw new VideoEditError('INVALID_ARGV', 'ffmpeg argv must be an array of strings');
  }
  const tools = await requireTools();
  const { stderr, code } = await spawnCapture(tools.ffmpeg, argv, { timeoutMs });
  if (code !== 0) {
    const tail = stderr.trim().slice(-STDERR_TAIL);
    throw new VideoEditError('FFMPEG_FAILED', tail || `ffmpeg exited ${code}`, { exitCode: code });
  }
}

/**
 * Run a long ffmpeg job (a timeline render). The argv must include `-progress pipe:1`: stdout
 * progress lines are turned into `onProgress(seconds rendered)`. `signal` cancels the process.
 */
export async function runFfmpegWithProgress(argv, { onProgress = null, signal = null, timeoutMs = 60 * 60_000 } = {}) {
  if (!Array.isArray(argv) || argv.some((a) => typeof a !== 'string')) {
    throw new VideoEditError('INVALID_ARGV', 'ffmpeg argv must be an array of strings');
  }
  const tools = await requireTools();
  await new Promise((resolve, reject) => {
    const child = spawn(tools.ffmpeg, argv, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let pending = '';
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      fn(value);
    };
    const onAbort = () => {
      child.kill();
      finish(reject, new VideoEditError('CANCELLED', 'Render cancelled'));
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(reject, new VideoEditError('TIMEOUT', 'The render took too long and was stopped'));
    }, timeoutMs);
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', (d) => {
      pending += d.toString('utf8');
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || '';
      for (const line of lines) {
        // out_time_us is microseconds of output written so far.
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(line);
        if (m && onProgress) onProgress(Number(m[1]) / 1_000_000);
      }
    });
    child.stderr.on('data', (d) => { stderr = (stderr + d.toString('utf8')).slice(-STDERR_TAIL * 2); });
    child.on('error', (err) => finish(reject, new VideoEditError(
      err.code === 'ENOENT' ? 'FFMPEG_MISSING' : 'SPAWN_FAILED',
      err.message,
    )));
    child.on('close', (code) => {
      if (code === 0) finish(resolve);
      else finish(reject, new VideoEditError('FFMPEG_FAILED', stderr.trim().slice(-STDERR_TAIL) || `ffmpeg exited ${code}`, { exitCode: code }));
    });
  });
}

/** Probe a media file with ffprobe. `requireVideo: false` allows audio-only files. */
export async function probeFile(file, { requireVideo = true } = {}) {
  const tools = await requireTools();
  const { stdout, stderr, code } = await spawnCapture(tools.ffprobe, [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ], { timeoutMs: 20_000 });
  if (code !== 0) {
    throw new VideoEditError('INVALID_VIDEO', stderr.trim().slice(-STDERR_TAIL) || 'ffprobe failed');
  }
  let json;
  try {
    json = JSON.parse(stdout);
  } catch {
    throw new VideoEditError('INVALID_VIDEO', 'ffprobe returned unreadable output');
  }
  return parseProbe(json, { requireVideo });
}

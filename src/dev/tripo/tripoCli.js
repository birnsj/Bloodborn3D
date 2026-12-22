/**
 * Tripo CLI adapter. Argv arrays only — never a shell.
 * Credentials stay in ~/.tripo. This module does not read the key.
 *
 * Login matches Meshy: device/browser flow with --no-wait, return the code to the UI,
 * then finish with a second `tripo login --region ov --no-wait` after the user authorizes.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveCliSpawn } from '../cli/resolveSpawn.js';

export {
  buildTripoArgv,
  buildTripoFbxToGlbArgv,
  buildTripoImagePrepArgv,
  buildTripoMakeDryRunArgv,
} from './tripoArgv.js';

const WINDOWS = process.platform === 'win32';
const DEFAULT_REGION = 'ov';

export class TripoCliError extends Error {
  constructor(code, message, details = null) {
    super(message || code);
    this.name = 'TripoCliError';
    this.code = code;
    this.details = details;
  }
}

export function defaultTripoStagingRoot(
  projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'),
) {
  return path.join(projectRoot, '.tripo-staging');
}

function spawnCapture(exe, args, { timeoutMs = 20000, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { shell: false, windowsHide: true, env });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      // Keep what it printed: the task id of a paid run may only be there.
      reject(new TripoCliError('TIMEOUT', 'Tripo CLI timed out', { stdout, stderr }));
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => { stdout += chunk; });
    child.stderr?.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

function parseJsonBlob(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    /* fall through — CLI may print human lines before the JSON object */
  }
  const start = raw.lastIndexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  const arrStart = raw.lastIndexOf('[');
  const arrEnd = raw.lastIndexOf(']');
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      return JSON.parse(raw.slice(arrStart, arrEnd + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export async function detectTripoCli() {
  const which = WINDOWS ? 'where' : 'which';
  const candidates = [];
  try {
    const out = await spawnCapture(which, ['tripo'], { timeoutMs: 5000 });
    for (const line of out.stdout.split(/\r?\n/)) {
      const row = line.trim();
      if (!row) continue;
      candidates.push(row);
      // Windows `where` often returns the extensionless npm shim; prefer .cmd beside it.
      if (WINDOWS && !/\.[a-z0-9]+$/i.test(row)) {
        candidates.push(`${row}.cmd`);
      }
    }
  } catch {
    /* missing from PATH */
  }
  if (WINDOWS && process.env.APPDATA) {
    candidates.push(
      path.join(process.env.APPDATA, 'npm', 'node_modules', 'tripo-cli', 'dist', 'cli.js'),
      path.join(process.env.APPDATA, 'npm', 'tripo.cmd'),
      path.join(process.env.APPDATA, 'npm', 'tripo-cli.cmd'),
    );
  } else {
    const home = process.env.HOME || '';
    candidates.push('/usr/local/bin/tripo', path.join(home, '.local', 'bin', 'tripo'));
  }

  const uniq = [];
  const seen = new Set();
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    // Skip the extensionless npm shim on Windows — spawn ENOENTs it.
    if (WINDOWS && !/\.(?:cmd|bat|exe|c?js)$/i.test(candidate)) continue;
    try {
      await fs.access(candidate);
      uniq.push(candidate);
    } catch {
      /* try next */
    }
  }
  uniq.sort((a, b) => {
    const score = (p) => (/\.c?js$/i.test(p) ? 0 : /\.cmd$/i.test(p) ? 2 : 1);
    return score(a) - score(b);
  });
  if (!uniq.length) {
    return {
      ok: false,
      executable: null,
      code: 'CLI_MISSING',
      error: 'Tripo CLI is not installed. Run: npm install -g tripo-cli',
    };
  }
  return { ok: true, executable: uniq[0] };
}

export async function runTripo(args, {
  executable = null,
  timeoutMs = 120000,
  allowNonZero = false,
} = {}) {
  const found = executable ? { ok: true, executable } : await detectTripoCli();
  if (!found.ok) {
    throw new TripoCliError('CLI_MISSING', found.error || 'Tripo CLI is not installed. Install tripo-cli, then Log in.');
  }
  const spawnSpec = resolveCliSpawn(found.executable, args);
  const result = await spawnCapture(spawnSpec.spawnExe, spawnSpec.spawnArgs, { timeoutMs });
  if (result.code !== 0 && !allowNonZero) {
    const parsed = parseJsonBlob(result.stdout) || parseJsonBlob(result.stderr);
    throw new TripoCliError(
      'CLI_FAILED',
      parsed?.error || (result.stderr || result.stdout || `tripo exited ${result.code}`).trim().slice(0, 500),
      { exitCode: result.code, argv: args, parsed },
    );
  }
  return {
    ...result,
    parsed: parseJsonBlob(result.stdout) || parseJsonBlob(result.stderr),
    executable: found.executable,
  };
}

export async function tripoWhoami() {
  const found = await detectTripoCli();
  if (!found.ok) {
    return {
      ok: false,
      code: 'CLI_MISSING',
      executable: null,
      detail: found.error,
    };
  }
  try {
    const result = await runTripo(['whoami', '--json'], {
      executable: found.executable,
      timeoutMs: 20000,
      allowNonZero: true,
    });
    const account = result.parsed;
    const authed = Boolean(
      result.code === 0
      && account
      && (account.key || account.api_key || account.masked_key || account.profile || account.balance != null),
    );
    return {
      ok: authed,
      code: authed ? null : 'AUTH_FAILED',
      executable: found.executable,
      account,
      detail: authed
        ? null
        : ((result.stderr || result.stdout || 'Not signed in').trim().slice(0, 400)),
    };
  } catch (err) {
    return {
      ok: false,
      code: err.code || 'AUTH_FAILED',
      executable: found.executable,
      detail: err.message,
    };
  }
}

/**
 * Start device/browser login. Vite is headless, so --no-wait is required or the code is lost.
 */
export async function beginTripoLogin({ region = DEFAULT_REGION } = {}) {
  const found = await detectTripoCli();
  if (!found.ok) {
    throw new TripoCliError('CLI_MISSING', found.error || 'Tripo CLI is not installed.');
  }
  const result = await runTripo(
    ['login', '--region', region, '--no-wait', '--json', '--no-open'],
    { executable: found.executable, timeoutMs: 20000, allowNonZero: true },
  );
  const payload = result.parsed || {};
  const userCode = payload.user_code || null;
  const verificationUrl = payload.verification_url
    || (userCode ? `https://developers.tripo3d.ai/en/cli-auth?code=${encodeURIComponent(userCode)}` : null);
  if (!userCode || !verificationUrl) {
    throw new TripoCliError(
      'LOGIN_FAILED',
      'Tripo CLI did not return a login code. Try again, or run: tripo login --region ov',
      { stdout: result.stdout, stderr: result.stderr },
    );
  }

  // Finish in the background once the user authorizes (same command, no new code).
  try {
    const spawnSpec = resolveCliSpawn(
      found.executable,
      ['login', '--region', region, '--no-wait', '--json', '--no-open'],
    );
    const child = spawn(spawnSpec.spawnExe, spawnSpec.spawnArgs, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      shell: false,
      env: process.env,
    });
    child.unref();
  } catch {
    /* Refresh can finish manually */
  }

  return {
    ok: true,
    device: true,
    region,
    userCode,
    verificationUrl,
    expiresIn: payload.expires_in || 900,
    message: `Enter code ${userCode} at Tripo, then click Refresh.`,
  };
}

export async function finishTripoLogin({ region = DEFAULT_REGION } = {}) {
  const found = await detectTripoCli();
  if (!found.ok) {
    throw new TripoCliError('CLI_MISSING', found.error || 'Tripo CLI is not installed.');
  }
  const result = await runTripo(
    ['login', '--region', region, '--no-wait', '--json', '--no-open'],
    { executable: found.executable, timeoutMs: 30000, allowNonZero: true },
  );
  return {
    ok: result.code === 0,
    parsed: result.parsed,
    detail: (result.stderr || result.stdout || '').trim().slice(0, 400),
  };
}

export async function ensureTripoStaging(root) {
  await fs.mkdir(root, { recursive: true });
  return root;
}

export async function runTripoMakeDryRun(opts) {
  const args = buildTripoMakeDryRunArgv(opts);
  const result = await runTripo(args, { timeoutMs: 60000, allowNonZero: true });
  return { args, parsed: result.parsed, code: result.code, stdout: result.stdout };
}

/** Opens Tripo API billing. Studio monthly credits do not fund this pool. */
export async function beginTripoTopup() {
  const found = await detectTripoCli();
  if (!found.ok) {
    throw new TripoCliError('CLI_MISSING', found.error || 'Tripo CLI is not installed.');
  }
  const result = await runTripo(
    ['topup', '--no-watch', '--json', '--yes'],
    { executable: found.executable, timeoutMs: 20000, allowNonZero: true },
  );
  const url = result.parsed?.billing_url
    || result.parsed?.url
    || result.parsed?.verification_url
    || 'https://developers.tripo3d.ai/billing';
  return {
    ok: true,
    url,
    message: 'Opened Tripo API billing. Studio subscription credits do not apply here. Refresh after purchase.',
    parsed: result.parsed,
  };
}

/**
 * Start a locally installed Ollama server and wait until the editor can reach it.
 * The browser never supplies the executable path.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { probeProvider } from './llmProbe.js';

/**
 * @param {NodeJS.ProcessEnv} [env]
 * @param {NodeJS.Platform} [platform]
 * @returns {string[]}
 */
export function ollamaExecutableCandidates(env = process.env, platform = process.platform) {
  if (platform === 'win32') {
    const local = String(env.LOCALAPPDATA || '').trim();
    const programFiles = String(env.ProgramFiles || '').trim();
    return [
      local ? path.join(local, 'Programs', 'Ollama', 'ollama.exe') : '',
      programFiles ? path.join(programFiles, 'Ollama', 'ollama.exe') : '',
    ].filter(Boolean);
  }
  if (platform === 'darwin') {
    return [
      '/usr/local/bin/ollama',
      '/opt/homebrew/bin/ollama',
      '/Applications/Ollama.app/Contents/Resources/ollama',
    ];
  }
  return ['/usr/local/bin/ollama', '/usr/bin/ollama'];
}

/**
 * @param {{
 *   env?: NodeJS.ProcessEnv,
 *   platform?: NodeJS.Platform,
 *   exists?: (file: string) => boolean,
 * }} [opts]
 * @returns {string|null}
 */
export function findOllamaExecutable({
  env = process.env,
  platform = process.platform,
  exists = (file) => fs.existsSync(file),
} = {}) {
  return ollamaExecutableCandidates(env, platform).find((file) => exists(file)) || null;
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * @param {{
 *   baseUrl?: string,
 *   probe?: typeof probeProvider,
 *   findExecutable?: typeof findOllamaExecutable,
 *   spawnImpl?: typeof spawn,
 *   waitMs?: number,
 *   pollMs?: number,
 * }} [opts]
 */
export async function connectOllamaServer({
  baseUrl,
  probe = probeProvider,
  findExecutable = findOllamaExecutable,
  spawnImpl = spawn,
  waitMs = 15000,
  pollMs = 500,
} = {}) {
  const first = await probe({ provider: 'ollama', baseUrl, timeoutMs: 1500 });
  if (first.online) {
    return { ...first, started: false, installed: true };
  }

  const exe = findExecutable();
  if (!exe) {
    return {
      ok: true,
      provider: 'ollama',
      online: false,
      installed: false,
      started: false,
      baseUrl: first.baseUrl,
      models: [],
      message: 'Ollama is not installed. Download Ollama, then Connect.',
    };
  }

  const child = spawnImpl(exe, ['serve'], {
    cwd: path.dirname(exe),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref?.();

  const deadline = Date.now() + waitMs;
  let last = first;
  while (Date.now() < deadline) {
    await sleep(pollMs);
    last = await probe({ provider: 'ollama', baseUrl, timeoutMs: 1500 });
    if (last.online) {
      return { ...last, started: true, installed: true };
    }
  }

  return {
    ...last,
    online: false,
    started: true,
    installed: true,
    models: last.models || [],
    message: last.message || 'Ollama started, but the local server did not become ready.',
  };
}

/**
 * Shared, shell-free process resolution for the dev CLI adapters (Meshy, ElevenLabs).
 *
 * Why: on Windows a global npm CLI is a `.cmd` shim. Spawning it needs a shell, and then
 * `cmd.exe` interprets metacharacters (`&`, `|`, `>`, `%`) in user text such as prompts or speech
 * text that is passed as an argument. Instead of using a shell we read the shim, find the real
 * Node entry script it launches, and spawn `node <entry> ...args` with an argv array.
 * If no entry can be found we refuse with a clear error rather than falling back to a shell.
 */
import fs from 'node:fs';
import path from 'node:path';

export class CliShimError extends Error {
  constructor(message, details = null) {
    super(message);
    this.name = 'CliShimError';
    this.code = 'CLI_SHIM_UNSUPPORTED';
    this.details = details;
  }
}

// npm's cmd-shim writes: "%_prog%"  "%dp0%\node_modules\<pkg>\<entry>.js" %*
const SHIM_ENTRY = /"%dp0%\\([^"\r\n]+?\.(?:c|m)?js)"/i;

/**
 * Real Node entry script behind an npm `.cmd` shim, or null when it cannot be determined.
 */
export function nodeEntryFromCmdShim(cmdPath, { readFileSync = fs.readFileSync, existsSync = fs.existsSync } = {}) {
  let text;
  try {
    text = String(readFileSync(cmdPath, 'utf8'));
  } catch {
    return null;
  }
  const match = SHIM_ENTRY.exec(text);
  if (!match) return null;
  const entry = path.resolve(path.dirname(cmdPath), ...match[1].split('\\'));
  return existsSync(entry) ? entry : null;
}

/**
 * Pick the executable and argv to spawn. Always returns `shell: false`.
 * @param {string} exe path of the detected CLI (`.js`, `.exe`, `.cmd`, or extensionless)
 * @param {string[]} args argv for the CLI
 */
export function resolveCliSpawn(exe, args, { windows = process.platform === 'win32', nodePath = process.execPath, ...fsOps } = {}) {
  if (/\.(?:c|m)?js$/i.test(exe)) {
    return { spawnExe: nodePath, spawnArgs: [exe, ...args], shell: false };
  }
  if (windows && /\.(?:cmd|bat)$/i.test(exe)) {
    const entry = nodeEntryFromCmdShim(exe, fsOps);
    if (!entry) {
      throw new CliShimError(
        `Cannot run ${exe} without a shell. Reinstall the CLI so its Node entry script (bin/cli.js) is present, `
        + 'or point the dev server at that script.',
        { exe },
      );
    }
    return { spawnExe: nodePath, spawnArgs: [entry, ...args], shell: false };
  }
  return { spawnExe: exe, spawnArgs: args, shell: false };
}

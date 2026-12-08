/**
 * Shared helpers for the localhost native file / folder pickers (dev server only).
 */
import { spawn } from 'node:child_process';

/** A dialog nobody answers must not keep a process alive forever. */
export const NATIVE_DIALOG_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Windows: an invisible top-most owner so the dialog opens in front of the browser instead of
 * behind it (a dialog from a background PowerShell process gets no foreground rights).
 * Use as `$f.ShowDialog($owner)`; the line that defines `$owner` must run first.
 */
export const WINDOWS_DIALOG_OWNER_SCRIPT = "$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }";

/**
 * Run a command and collect its output. Kills it after `timeoutMs` and reports `code: 1`
 * with `timedOut: true`, which the pickers treat as a cancelled dialog.
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<{ code: number, stdout: string, stderr: string, timedOut?: boolean }>}
 */
export function runCommand(cmd, args, { timeoutMs = NATIVE_DIALOG_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish({ code: 1, stdout: '', stderr: 'timed out', timedOut: true });
    }, timeoutMs);
    child.stdout.on('data', (c) => { stdout += String(c); });
    child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', () => finish({ code: 1, stdout: '', stderr: 'spawn failed' }));
    child.on('close', (code) => finish({ code: code ?? 1, stdout, stderr }));
  });
}

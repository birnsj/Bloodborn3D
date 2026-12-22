/**
 * Shared helpers for the localhost native file / folder pickers (dev server only).
 */
import { spawn } from 'node:child_process';

/** A dialog nobody answers must not keep a process alive forever. */
export const NATIVE_DIALOG_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Windows: create, show, and activate a tiny top-most owner so Open/Save/Folder dialogs appear
 * in front of the browser. A Form that is never Shown() has no foreground rights, so
 * ShowDialog($owner) used to open behind Cursor/Chrome and look like the menu did nothing.
 * Use as `$f.ShowDialog($owner)` after this; call WINDOWS_DIALOG_OWNER_CLOSE_SCRIPT afterward.
 */
export const WINDOWS_DIALOG_OWNER_SCRIPT = [
  "$owner = New-Object System.Windows.Forms.Form",
  "$owner.TopMost = $true",
  "$owner.ShowInTaskbar = $false",
  "$owner.FormBorderStyle = 'FixedToolWindow'",
  "$owner.StartPosition = 'Manual'",
  "$owner.Location = New-Object System.Drawing.Point(-32000, -32000)",
  "$owner.Size = New-Object System.Drawing.Size(1, 1)",
  "$owner.Show()",
  "[void]$owner.Activate()",
].join('; ');

/** Dispose the owner after ShowDialog so leftover Forms do not pile up. */
export const WINDOWS_DIALOG_OWNER_CLOSE_SCRIPT = [
  "try { $owner.Close() } catch {}",
  "try { $owner.Dispose() } catch {}",
].join('; ');

/**
 * Kill orphaned PowerShell hosts still stuck in a WinForms file/folder dialog.
 * Earlier Open Level clicks can leave invisible modal shells that steal focus from the next pick.
 * @param {typeof runCommand} [run]
 */
export async function killStaleWindowsNativeDialogs(run = runCommand) {
  if (process.platform !== 'win32') return;
  const script = [
    "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" |",
    "Where-Object { $_.CommandLine -match 'OpenFileDialog|SaveFileDialog|FolderBrowserDialog|BloodBoundNativeDialog|IFileOpenDialog' } |",
    "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
  ].join(' ');
  await run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script]);
}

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

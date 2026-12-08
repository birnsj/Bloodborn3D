/**
 * Native folder picker for localhost Create Project (dev server only).
 * Returns an absolute path, or null when the user cancels.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * @param {{
 *   title?: string,
 *   initialDir?: string,
 *   platform?: NodeJS.Platform,
 *   run?: typeof runCommand,
 * }} [opts]
 * @returns {Promise<string|null>}
 */
export async function pickFolderDialog({
  title = 'Choose where to create the project',
  initialDir = '',
  platform = process.platform,
  run = runCommand,
} = {}) {
  let start = String(initialDir || '').trim();
  if (start) {
    try {
      const st = await fs.stat(start);
      if (!st.isDirectory()) start = path.dirname(start);
    } catch {
      start = '';
    }
  }

  if (platform === 'win32') {
    return pickWindows(title, start, run);
  }
  if (platform === 'darwin') {
    return pickMac(title, start, run);
  }
  return pickLinux(title, start, run);
}

async function pickWindows(title, initialDir, run) {
  const desc = escapePsSingle(title);
  const start = initialDir ? escapePsSingle(initialDir) : '';
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    '$f = New-Object System.Windows.Forms.FolderBrowserDialog',
    `$f.Description = '${desc}'`,
    '$f.ShowNewFolderButton = $true',
    start ? `$f.SelectedPath = '${start}'` : '',
    "if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($f.SelectedPath) }",
  ].filter(Boolean).join('; ');

  const { stdout, code } = await run('powershell.exe', [
    '-NoProfile',
    '-STA',
    '-ExecutionPolicy', 'Bypass',
    '-Command', script,
  ]);
  if (code !== 0) return null;
  const chosen = String(stdout || '').trim();
  return chosen || null;
}

async function pickMac(title, initialDir, run) {
  const prompt = escapeAppleScript(title);
  const start = initialDir ? ` default location (POSIX file "${escapeAppleScript(initialDir)}")` : '';
  const script = `try
set theFolder to choose folder with prompt "${prompt}"${start}
return POSIX path of theFolder
on error
return ""
end try`;
  const { stdout, code } = await run('osascript', ['-e', script]);
  if (code !== 0) return null;
  const chosen = String(stdout || '').trim().replace(/\/$/, '');
  return chosen || null;
}

async function pickLinux(title, initialDir, run) {
  const args = ['--file-selection', '--directory', `--title=${title}`];
  if (initialDir) args.push(`--filename=${initialDir}${initialDir.endsWith('/') ? '' : '/'}`);
  const zenity = await run('zenity', args);
  if (zenity.code === 0) {
    const chosen = String(zenity.stdout || '').trim();
    if (chosen) return chosen;
  }
  const kargs = ['--getexistingdirectory'];
  if (initialDir) kargs.push(initialDir);
  const kdialog = await run('kdialog', kargs);
  if (kdialog.code !== 0) return null;
  const chosen = String(kdialog.stdout || '').trim();
  return chosen || null;
}

function escapePsSingle(value) {
  return String(value).replace(/'/g, "''");
}

function escapeAppleScript(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function runCommand(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += String(c); });
    child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', () => resolve({ code: 1, stdout: '', stderr: 'spawn failed' }));
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

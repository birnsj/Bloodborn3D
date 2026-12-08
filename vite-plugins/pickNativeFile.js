/**
 * Native open/save file dialogs for localhost level load/save (dev server only).
 * Returns an absolute path, or null when the user cancels.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * @param {{
 *   title?: string,
 *   initialDir?: string,
 *   fileName?: string,
 *   filter?: string,
 *   platform?: NodeJS.Platform,
 *   run?: typeof runCommand,
 * }} [opts]
 * @returns {Promise<string|null>}
 */
export async function pickOpenFileDialog({
  title = 'Open',
  initialDir = '',
  filter = 'JSON (*.json)|*.json|All files (*.*)|*.*',
  platform = process.platform,
  run = runCommand,
} = {}) {
  const start = await resolveStartDir(initialDir);
  if (platform === 'win32') {
    return pickWindowsOpen(title, start, filter, run);
  }
  if (platform === 'darwin') {
    return pickMacOpen(title, start, run);
  }
  return pickLinuxOpen(title, start, run);
}

/**
 * @param {{
 *   title?: string,
 *   initialDir?: string,
 *   fileName?: string,
 *   filter?: string,
 *   platform?: NodeJS.Platform,
 *   run?: typeof runCommand,
 * }} [opts]
 * @returns {Promise<string|null>}
 */
export async function pickSaveFileDialog({
  title = 'Save As',
  initialDir = '',
  fileName = 'untitled.json',
  filter = 'JSON (*.json)|*.json|All files (*.*)|*.*',
  platform = process.platform,
  run = runCommand,
} = {}) {
  const start = await resolveStartDir(initialDir);
  const suggested = String(fileName || 'untitled.json').trim() || 'untitled.json';
  if (platform === 'win32') {
    return pickWindowsSave(title, start, suggested, filter, run);
  }
  if (platform === 'darwin') {
    return pickMacSave(title, start, suggested, run);
  }
  return pickLinuxSave(title, start, suggested, run);
}

async function resolveStartDir(initialDir) {
  let start = String(initialDir || '').trim();
  if (!start) return '';
  try {
    const st = await fs.stat(start);
    if (!st.isDirectory()) start = path.dirname(start);
  } catch {
    start = '';
  }
  return start;
}

async function pickWindowsOpen(title, initialDir, filter, run) {
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    '$f = New-Object System.Windows.Forms.OpenFileDialog',
    `$f.Title = '${escapePsSingle(title)}'`,
    `$f.Filter = '${escapePsSingle(filter)}'`,
    '$f.CheckFileExists = $true',
    '$f.Multiselect = $false',
    initialDir ? `$f.InitialDirectory = '${escapePsSingle(initialDir)}'` : '',
    "if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($f.FileName) }",
  ].filter(Boolean).join('; ');
  return runWindowsDialog(script, run);
}

async function pickWindowsSave(title, initialDir, fileName, filter, run) {
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    '$f = New-Object System.Windows.Forms.SaveFileDialog',
    `$f.Title = '${escapePsSingle(title)}'`,
    `$f.Filter = '${escapePsSingle(filter)}'`,
    `$f.FileName = '${escapePsSingle(fileName)}'`,
    "$f.DefaultExt = 'json'",
    '$f.AddExtension = $true',
    '$f.OverwritePrompt = $true',
    initialDir ? `$f.InitialDirectory = '${escapePsSingle(initialDir)}'` : '',
    "if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($f.FileName) }",
  ].filter(Boolean).join('; ');
  return runWindowsDialog(script, run);
}

async function runWindowsDialog(script, run) {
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

async function pickMacOpen(title, initialDir, run) {
  const prompt = escapeAppleScript(title);
  const start = initialDir ? ` default location (POSIX file "${escapeAppleScript(initialDir)}")` : '';
  const script = `try
set theFile to choose file with prompt "${prompt}" of type {"public.json", "json"}${start}
return POSIX path of theFile
on error
return ""
end try`;
  const { stdout, code } = await run('osascript', ['-e', script]);
  if (code !== 0) return null;
  return String(stdout || '').trim() || null;
}

async function pickMacSave(title, initialDir, fileName, run) {
  const prompt = escapeAppleScript(title);
  const name = escapeAppleScript(fileName);
  const start = initialDir ? ` default location (POSIX file "${escapeAppleScript(initialDir)}")` : '';
  const script = `try
set theFile to choose file name with prompt "${prompt}" default name "${name}"${start}
return POSIX path of theFile
on error
return ""
end try`;
  const { stdout, code } = await run('osascript', ['-e', script]);
  if (code !== 0) return null;
  return String(stdout || '').trim() || null;
}

async function pickLinuxOpen(title, initialDir, run) {
  const args = ['--file-selection', `--title=${title}`, '--file-filter=*.json'];
  if (initialDir) args.push(`--filename=${initialDir}${initialDir.endsWith('/') ? '' : '/'}`);
  const zenity = await run('zenity', args);
  if (zenity.code === 0) {
    const chosen = String(zenity.stdout || '').trim();
    if (chosen) return chosen;
  }
  const kargs = ['--getopenfilename'];
  if (initialDir) kargs.push(initialDir);
  kargs.push('*.json');
  const kdialog = await run('kdialog', kargs);
  if (kdialog.code !== 0) return null;
  return String(kdialog.stdout || '').trim() || null;
}

async function pickLinuxSave(title, initialDir, fileName, run) {
  const startFile = initialDir
    ? path.join(initialDir, fileName)
    : fileName;
  const args = ['--file-selection', '--save', `--title=${title}`, `--filename=${startFile}`];
  const zenity = await run('zenity', args);
  if (zenity.code === 0) {
    const chosen = String(zenity.stdout || '').trim();
    if (chosen) return chosen;
  }
  const kargs = ['--getsavefilename', startFile, '*.json'];
  const kdialog = await run('kdialog', kargs);
  if (kdialog.code !== 0) return null;
  return String(kdialog.stdout || '').trim() || null;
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

/**
 * Native folder picker for localhost Create Project (dev server only).
 * Returns an absolute path, or null when the user cancels.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  WINDOWS_DIALOG_OWNER_CLOSE_SCRIPT,
  WINDOWS_DIALOG_OWNER_SCRIPT,
  killStaleWindowsNativeDialogs,
  runCommand,
} from './nativeDialogRunner.js';
import {
  windowsExplorerFolderPickCompileScript,
  windowsExplorerFolderPickInvokeScript,
} from './windowsExplorerDialog.js';

/**
 * @param {{
 *   title?: string,
 *   initialDir?: string,
 *   platform?: NodeJS.Platform,
 *   run?: typeof runCommand,
 * }} [opts]
 * @returns {Promise<string|null>}
 */
let folderPickInFlight = null;

export async function pickFolderDialog(opts = {}) {
  if (folderPickInFlight) return folderPickInFlight;
  folderPickInFlight = runPickFolderDialog(opts).finally(() => {
    folderPickInFlight = null;
  });
  return folderPickInFlight;
}

/**
 * @param {{
 *   title?: string,
 *   initialDir?: string,
 *   platform?: NodeJS.Platform,
 *   run?: typeof runCommand,
 * }} [opts]
 * @returns {Promise<string|null>}
 */
async function runPickFolderDialog({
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
  if (start) start = path.resolve(start);

  if (platform === 'win32') {
    return pickWindows(title, start, run);
  }
  if (platform === 'darwin') {
    return pickMac(title, start, run);
  }
  return pickLinux(title, start, run);
}

async function pickWindows(title, initialDir, run) {
  await killStaleWindowsNativeDialogs();
  const script = [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    'Add-Type -AssemblyName System.Drawing | Out-Null',
    windowsExplorerFolderPickCompileScript(),
    '$bbFg = [BloodBound.WindowsExplorerDialog]::GetForegroundHwnd()',
    WINDOWS_DIALOG_OWNER_SCRIPT,
    windowsExplorerFolderPickInvokeScript({ title, initialDir }),
    WINDOWS_DIALOG_OWNER_CLOSE_SCRIPT,
  ].join('\n');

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

function escapeAppleScript(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

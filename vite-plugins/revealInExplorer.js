/**
 * Show a file or folder in the operating system's file manager (dev server only).
 * Same commands Project Art's "Open in Explorer" uses. Arguments go in an array, never through a
 * shell, so a path cannot inject anything. Callers must pass a path they already contained.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn as nodeSpawn } from 'node:child_process';

/** Command and arguments that show `absPath`; a file is selected inside its folder. */
export function fileManagerCommand(platform, absPath, isFile) {
  if (platform === 'win32') {
    return { cmd: 'explorer.exe', args: isFile ? [`/select,${absPath}`] : [absPath] };
  }
  if (platform === 'darwin') {
    return { cmd: 'open', args: isFile ? ['-R', absPath] : [absPath] };
  }
  return { cmd: 'xdg-open', args: [isFile ? path.dirname(absPath) : absPath] };
}

/**
 * Select the file in its folder. When the file itself is gone (registry entry without a file on
 * disk), open the folder that should hold it. Rejects with code NOT_FOUND when neither exists.
 * @returns {{ path: string, selected: boolean }}
 */
export async function revealInFileManager(absPath, {
  platform = process.platform,
  spawn = nodeSpawn,
} = {}) {
  let target = absPath;
  let isFile = false;
  try {
    isFile = (await fs.stat(target)).isFile();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    target = path.dirname(absPath);
    try {
      await fs.stat(target);
    } catch (dirErr) {
      if (dirErr.code === 'ENOENT') {
        throw Object.assign(new Error('Asset folder not found on disk'), { code: 'NOT_FOUND' });
      }
      throw dirErr;
    }
  }
  const { cmd, args } = fileManagerCommand(platform, target, isFile);
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
  return { path: target, selected: isFile };
}

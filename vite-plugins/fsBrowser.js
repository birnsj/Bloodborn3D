/**
 * Local disk listing for the React file / folder picker (dev server only).
 * The browser cannot read arbitrary folders; this module is the localhost source of truth.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const FS_BROWSER_ROOTS = '';

const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const WIN_ILLEGAL_NAME_CHARS = '<>:"/\\|?*';

function fail(message, code) {
  return Object.assign(new Error(message), { code });
}

function hasIllegalFolderChar(text) {
  for (const ch of text) {
    if (ch.charCodeAt(0) < 32 || WIN_ILLEGAL_NAME_CHARS.includes(ch)) return true;
  }
  return false;
}

function hasNullByte(value) {
  return String(value || '').includes('\0');
}

/**
 * @param {string} raw
 * @returns {string}
 */
export function resolveBrowserPath(raw) {
  const text = String(raw || '').trim();
  if (!text || text === FS_BROWSER_ROOTS) return FS_BROWSER_ROOTS;
  if (hasNullByte(text)) throw fail('Invalid path', 'INVALID_PATH');
  return path.resolve(text);
}

/**
 * @param {string} name
 * @returns {string}
 */
export function requireSafeFolderName(name) {
  const text = String(name || '').trim();
  if (!text || text === '.' || text === '..') {
    throw fail('Enter a folder name', 'INVALID_NAME');
  }
  if (text.length > 120 || hasIllegalFolderChar(text) || WIN_RESERVED.test(text)) {
    throw fail('That folder name is not allowed', 'INVALID_NAME');
  }
  return text;
}

async function pathKind(abs) {
  try {
    const st = await fs.stat(abs);
    if (st.isDirectory()) return 'dir';
    if (st.isFile()) return 'file';
    return 'other';
  } catch {
    return null;
  }
}

/**
 * Drive letters on Windows, or `/` elsewhere.
 * @returns {Promise<Array<{ name: string, path: string, kind: 'dir' }>>}
 */
export async function listBrowserRoots() {
  if (process.platform === 'win32') {
    const roots = [];
    for (let code = 65; code <= 90; code += 1) {
      const letter = String.fromCharCode(code);
      const drive = `${letter}:\\`;
      try {
        await fs.access(drive);
        roots.push({ name: `${letter}:`, path: drive, kind: 'dir' });
      } catch {
        /* drive not present */
      }
    }
    return roots;
  }
  return [{ name: '/', path: path.parse(process.cwd()).root || '/', kind: 'dir' }];
}

function parentOf(abs) {
  if (!abs) return FS_BROWSER_ROOTS;
  const parent = path.dirname(abs);
  if (!parent || parent === abs) return FS_BROWSER_ROOTS;
  return parent;
}

function matchesQuery(name, query) {
  if (!query) return true;
  return name.toLowerCase().includes(query);
}

/**
 * @param {{ path?: string, query?: string }} [opts]
 */
export async function listBrowserDir({ path: rawPath = '', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const resolved = resolveBrowserPath(rawPath);
  if (!resolved) {
    const entries = (await listBrowserRoots()).filter((entry) => matchesQuery(entry.name, q));
    return {
      path: FS_BROWSER_ROOTS,
      parent: null,
      name: process.platform === 'win32' ? 'This PC' : 'Computer',
      entries,
    };
  }

  let dir = resolved;
  const kind = await pathKind(dir);
  if (kind === 'file') dir = path.dirname(dir);
  else if (kind !== 'dir') throw fail('That folder was not found', 'NOT_FOUND');

  let dirents = [];
  try {
    dirents = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    throw fail(err?.code === 'EACCES' ? 'That folder cannot be opened' : 'That folder was not found', err?.code === 'EACCES' ? 'ACCESS_DENIED' : 'NOT_FOUND');
  }

  const entries = [];
  for (const dirent of dirents) {
    if (!dirent.name || dirent.name === '.' || dirent.name === '..') continue;
    if (!matchesQuery(dirent.name, q)) continue;
    const child = path.join(dir, dirent.name);
    const childKind = dirent.isDirectory() ? 'dir' : dirent.isFile() ? 'file' : null;
    if (!childKind) continue;
    entries.push({ name: dirent.name, path: child, kind: childKind });
  }
  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return {
    path: dir,
    parent: parentOf(dir),
    name: path.basename(dir) || dir,
    entries,
  };
}

/**
 * @param {{ parent?: string, name?: string }} [opts]
 */
export async function createBrowserFolder({ parent = '', name = '' } = {}) {
  const dir = resolveBrowserPath(parent);
  if (!dir) throw fail('Open a folder before creating a new one', 'INVALID_PARENT');
  if ((await pathKind(dir)) !== 'dir') throw fail('That folder was not found', 'NOT_FOUND');
  const folderName = requireSafeFolderName(name);
  const target = path.join(dir, folderName);
  try {
    await fs.mkdir(target);
  } catch (err) {
    if (err?.code === 'EEXIST') throw fail('A folder with that name already exists', 'EXISTS');
    throw fail(err?.message || 'Could not create the folder', err?.code || 'MKDIR_FAILED');
  }
  return { path: target, name: folderName, kind: 'dir' };
}

/** Home folder, used when a start path is missing. */
export function defaultBrowserHome() {
  return os.homedir() || process.cwd();
}

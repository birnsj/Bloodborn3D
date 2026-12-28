/**
 * Disk half of a Line Producer apply: preflight, no-overwrite moves, folder create,
 * and the settle step shared by failure handling and crash recovery.
 * Does not write the Content Browser folder-op journal.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { isHiddenAssetRelPath } from '../src/assets/assetDiskLayout.js';
import { isDiskProtectedContentFolder } from '../src/assets/contentFolders.js';
import { validateLineProducerFolder } from '../src/assets/lineProducerRules.js';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;

async function exists(abs) {
  try {
    await fs.access(abs);
    return true;
  } catch (err) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

function posix(value) {
  return String(value || '').replace(/\\/g, '/');
}

/** Windows paths are case-insensitive, so two spellings of one path are the same file. */
function pathKey(value) {
  return posix(value).toLowerCase();
}

function movesFile(change) {
  return Boolean(change.beforePath && change.afterPath)
    && pathKey(change.beforePath) !== pathKey(change.afterPath);
}

function collectRelativeUris(node, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectRelativeUris(item, out);
    return;
  }
  if (typeof node.uri === 'string') {
    const uri = node.uri.trim();
    if (uri && !/^data:/i.test(uri) && !/^[a-z]+:/i.test(uri)) out.push(uri);
  }
  for (const value of Object.values(node)) collectRelativeUris(value, out);
}

/**
 * The glTF JSON of a `.gltf` or `.glb` file, or null when the file is neither a GLB
 * container nor JSON text (the loader cannot resolve companion files from it).
 * A binary GLB can reference external buffers and images exactly like a `.gltf`.
 */
async function readGltfJson(abs) {
  const handle = await fs.open(abs, 'r');
  try {
    const header = Buffer.alloc(20);
    const { bytesRead } = await handle.read(header, 0, 20, 0);
    if (bytesRead >= 4 && header.readUInt32LE(0) === GLB_MAGIC) {
      if (bytesRead < 20 || header.readUInt32LE(16) !== GLB_JSON_CHUNK) throw new Error('Bad GLB');
      const length = header.readUInt32LE(12);
      const { size } = await handle.stat();
      if (length > size - 20) throw new Error('Bad GLB');
      const json = Buffer.alloc(length);
      await handle.read(json, 0, length, 20);
      return JSON.parse(json.toString('utf8'));
    }
  } finally {
    await handle.close();
  }
  const text = await fs.readFile(abs, 'utf8');
  if (/\.gltf$/i.test(abs) || text.trimStart().startsWith('{')) return JSON.parse(text);
  return null;
}

export async function inspectGltfMoveSafety(relPath, resolveSafeAssetPath) {
  if (!/\.(gltf|glb)$/i.test(relPath || '')) return { ok: true };
  try {
    const uris = [];
    collectRelativeUris(await readGltfJson(resolveSafeAssetPath(relPath)), uris);
    if (!uris.length) return { ok: true };
    return { ok: false, error: 'GLTF and GLB files with companion resources cannot be moved.' };
  } catch {
    return { ok: false, error: 'This GLTF file could not be checked for companion resources.' };
  }
}

export async function preflightLineProducerDisk(plan, {
  resolveSafeAssetPath,
  registryAssets = [],
} = {}) {
  const blocked = [];
  const registered = new Set((registryAssets || []).map((asset) => pathKey(asset.path)).filter(Boolean));

  for (const folder of plan.foldersToCreate || []) {
    const checked = validateLineProducerFolder(folder);
    if (!checked.ok) {
      blocked.push({ id: folder, reason: checked.error });
      continue;
    }
    if (isHiddenAssetRelPath(folder) || isDiskProtectedContentFolder(folder)) {
      blocked.push({ id: folder, reason: 'That destination is hidden, reserved, or protected.' });
    }
  }

  for (const change of plan.changes || []) {
    if (!change.path) {
      blocked.push({ id: change.id, reason: 'The source path is missing.' });
      continue;
    }
    const fromAbs = resolveSafeAssetPath(change.path);
    if (!(await exists(fromAbs))) {
      blocked.push({ id: change.id, reason: `Source file is missing: ${change.path}` });
      continue;
    }
    if (!change.move) continue;
    const shared = (registryAssets || []).some(
      (asset) => asset.id !== change.id && pathKey(asset.path) === pathKey(change.path),
    );
    if (shared) {
      blocked.push({ id: change.id, reason: 'Another asset uses the same file, so it cannot be moved.' });
      continue;
    }
    const safety = await inspectGltfMoveSafety(change.path, resolveSafeAssetPath);
    if (!safety.ok) {
      blocked.push({ id: change.id, reason: safety.error });
      continue;
    }
    if (pathKey(change.path) === pathKey(change.nextPath)) continue;
    if (await exists(resolveSafeAssetPath(change.nextPath))) {
      blocked.push({
        id: change.id,
        reason: registered.has(pathKey(change.nextPath))
          ? `Destination file already exists: ${change.nextPath}`
          : `An unregistered file already occupies ${change.nextPath}.`,
      });
    }
  }

  return blocked;
}

/** First reason the journaled moves cannot start, or '' when every move is clear. */
export async function blockedMoveReason(changes, resolveSafeAssetPath) {
  for (const change of changes) {
    if (!movesFile(change)) continue;
    if (!(await exists(resolveSafeAssetPath(change.beforePath)))) {
      return `Source file is missing: ${change.beforePath}`;
    }
    if (await exists(resolveSafeAssetPath(change.afterPath))) {
      return `Destination file already exists: ${change.afterPath}`;
    }
  }
  return '';
}

export function plannedFileMoves(changes) {
  return changes.filter(movesFile).map((change) => ({
    fromPath: change.beforePath,
    toPath: change.afterPath,
  }));
}

export async function foldersMissingOnDisk(folders, resolveSafeAssetPath) {
  const missing = [];
  for (const folder of folders || []) {
    if (!(await exists(resolveSafeAssetPath(folder)))) missing.push(folder);
  }
  return missing;
}

export async function createFolders(folders, resolveSafeAssetPath) {
  for (const folder of folders || []) {
    await fs.mkdir(resolveSafeAssetPath(folder), { recursive: true });
  }
}

async function renameNoOverwrite(fromAbs, toAbs) {
  if (await exists(toAbs)) throw new Error(`Destination file already exists: ${toAbs}`);
  await fs.mkdir(path.dirname(toAbs), { recursive: true });
  await fs.rename(fromAbs, toAbs);
}

export async function moveFiles(changes, resolveSafeAssetPath) {
  for (const change of changes) {
    if (!movesFile(change)) continue;
    const fromAbs = resolveSafeAssetPath(change.beforePath);
    if (!(await exists(fromAbs))) throw new Error(`Source file is missing: ${change.beforePath}`);
    await renameNoOverwrite(fromAbs, resolveSafeAssetPath(change.afterPath));
  }
}

/**
 * Make each journaled file sit where the registry says its asset is. Safe to repeat,
 * never overwrites, and throws when a file cannot be put back so the journal is kept.
 * An asset whose path is neither side of the journal was changed later and is left alone.
 */
export async function settleMovedFiles(changes, registryAssets, resolveSafeAssetPath) {
  const byId = new Map((registryAssets || []).map((asset) => [asset.id, asset]));
  const problems = [];
  for (const change of [...changes].reverse()) {
    if (!movesFile(change)) continue;
    const at = pathKey(byId.get(change.id)?.path);
    let wanted = '';
    let other = '';
    if (at === pathKey(change.beforePath)) [wanted, other] = [change.beforePath, change.afterPath];
    else if (at === pathKey(change.afterPath)) [wanted, other] = [change.afterPath, change.beforePath];
    else continue;
    const wantedAbs = resolveSafeAssetPath(wanted);
    const otherAbs = resolveSafeAssetPath(other);
    if (!(await exists(otherAbs))) continue;
    if (await exists(wantedAbs)) {
      // With the registry back on the old path, two files means something else appeared there.
      if (wanted === change.beforePath) problems.push(`both ${wanted} and ${other} exist`);
      continue;
    }
    try {
      await renameNoOverwrite(otherAbs, wantedAbs);
    } catch (err) {
      problems.push(`could not move ${other} back (${err?.code || err?.message || err})`);
    }
  }
  if (problems.length) {
    throw new Error(`Line Producer recovery could not finish: ${problems.join('; ')}.`);
  }
}

/** Remove the folders an apply created, only where they are still empty. */
export async function removeEmptyCreatedFolders(folders, resolveSafeAssetPath) {
  for (const folder of [...(folders || [])].reverse()) {
    try {
      await fs.rmdir(resolveSafeAssetPath(folder));
    } catch {
      /* still has files or already gone */
    }
  }
}

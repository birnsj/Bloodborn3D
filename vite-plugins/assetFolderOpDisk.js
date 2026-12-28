/**
 * Disk side of Content Browser folder ops: pre-validate, move without overwrite,
 * roll back on failure, and recover an interrupted op from a hidden journal.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWriteJson } from './fsSafety.js';

export const FOLDER_OP_JOURNAL = '.bb-folder-op.json';
export const FOLDER_OP_TRASH_PREFIX = '.bb-folder-op-trash-';

async function exists(abs) {
  try {
    await fs.access(abs);
    return true;
  } catch (err) {
    if (err?.code === 'ENOENT') return false;
    throw err;
  }
}

function samePath(a, b) {
  return String(a).toLowerCase() === String(b).toLowerCase();
}

function journalPath(assetsDir) {
  return path.join(assetsDir, FOLDER_OP_JOURNAL);
}

async function readJournal(assetsDir) {
  try {
    return JSON.parse(await fs.readFile(journalPath(assetsDir), 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

async function writeJournal(assetsDir, journal) {
  await atomicWriteJson(journalPath(assetsDir), journal);
}

async function clearJournal(assetsDir) {
  try {
    await fs.unlink(journalPath(assetsDir));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

async function renamePath(fromAbs, toAbs) {
  await fs.mkdir(path.dirname(toAbs), { recursive: true });
  await fs.rename(fromAbs, toAbs);
}

async function readRegistryOnDisk(assetsDir) {
  try {
    return JSON.parse(await fs.readFile(path.join(assetsDir, 'registry.json'), 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function assetAbsPath(assetsDir, relPath) {
  const parts = String(relPath || '').replace(/\\/g, '/').split('/').filter(Boolean);
  return path.resolve(assetsDir, ...parts);
}

function posixRelFromAbs(assetsDir, abs) {
  return path.relative(assetsDir, abs).split(path.sep).join('/');
}

/** Journal paths are absolute, so a copied project must not act on the original's files. */
function pointsOutside(assetsDir, journal) {
  const root = `${path.resolve(assetsDir).toLowerCase()}${path.sep}`;
  const paths = [...(journal.createdDirs || [])];
  for (const move of [...(journal.moves || []), journal.trashed]) {
    paths.push(move?.fromAbs, move?.toAbs);
  }
  return paths.some((abs) => abs && !path.resolve(abs).toLowerCase().startsWith(root));
}

function leftoverCreatedDirs(registry, assetsDir, journal) {
  const folders = new Set(
    (registry?.folders || []).map((folder) => String(folder).replace(/\\/g, '/').toLowerCase()),
  );
  return (journal.createdDirs || []).filter(
    (dir) => !folders.has(posixRelFromAbs(assetsDir, dir).toLowerCase()),
  );
}

function pathTouchesJournal(abs, journal) {
  const target = path.resolve(abs).toLowerCase();
  const touches = (root) => {
    if (!root) return false;
    const base = path.resolve(root).toLowerCase();
    return target === base || target.startsWith(`${base}${path.sep}`);
  };
  for (const move of journal.moves || []) {
    if (touches(move?.fromAbs) || touches(move?.toAbs)) return true;
  }
  if (touches(journal.trashed?.fromAbs) || touches(journal.trashed?.toAbs)) return true;
  return false;
}

async function registryMatchesJournal(registry, assetsDir, journal) {
  if (!registry) return false;
  const listed = new Set(
    (registry.folders || []).map((folder) => String(folder).replace(/\\/g, '/').toLowerCase()),
  );
  // An empty folder has no asset paths to check, so compare the folder list too.
  for (const move of journal.moves || []) {
    const from = posixRelFromAbs(assetsDir, move.fromAbs).toLowerCase();
    const to = posixRelFromAbs(assetsDir, move.toAbs).toLowerCase();
    if (from !== to && listed.has(from) && !listed.has(to)) return false;
  }
  for (const asset of registry.assets || []) {
    if (!asset?.path) continue;
    const abs = assetAbsPath(assetsDir, asset.path);
    if (!pathTouchesJournal(abs, journal)) continue;
    if (!(await exists(abs))) return false;
  }
  if (journal.trashed?.fromAbs) {
    const folderRel = posixRelFromAbs(assetsDir, journal.trashed.fromAbs).toLowerCase();
    const folders = (registry.folders || []).map((folder) => String(folder).replace(/\\/g, '/').toLowerCase());
    const assetsUnder = (registry.assets || []).some((asset) => {
      const rel = String(asset.folder || asset.path || '').replace(/\\/g, '/').toLowerCase();
      return rel === folderRel || rel.startsWith(`${folderRel}/`);
    });
    if (folders.includes(folderRel) || assetsUnder) return false;
  }
  return true;
}

async function finishCommittedJournal(assetsDir, journal) {
  if (journal.trashed?.toAbs) {
    await fs.rm(journal.trashed.toAbs, { recursive: true, force: true });
  }
  await clearJournal(assetsDir);
}

async function isEmptyDirectory(abs) {
  try {
    return (await fs.readdir(abs)).length === 0;
  } catch {
    return false;
  }
}

/**
 * Put every journaled move back. A move that cannot be undone keeps the journal,
 * so the next attempt retries instead of leaving a file the registry cannot find.
 */
async function rollbackJournalDisk(assetsDir, journal) {
  const failures = [];
  const restore = async (move) => {
    if (!move?.fromAbs || !move?.toAbs || !(await exists(move.toAbs))) return;
    if (await exists(move.fromAbs)) {
      // Both spellings of a case-only rename name the same entry on Windows.
      if (samePath(move.fromAbs, move.toAbs)) return;
      if (!(await isEmptyDirectory(move.fromAbs))) {
        failures.push(`${posixRelFromAbs(assetsDir, move.fromAbs)} is occupied`);
        return;
      }
      await fs.rmdir(move.fromAbs);
    }
    try {
      await renamePath(move.toAbs, move.fromAbs);
    } catch (err) {
      failures.push(err.message);
    }
  };
  for (const move of [...(journal.moves || [])].reverse()) await restore(move);
  await restore(journal.trashed);
  if (failures.length) {
    throw new Error(`Folder operation recovery could not finish: ${failures.join('; ')}`);
  }
  for (const dir of [...(journal.createdDirs || [])].reverse()) {
    try { await fs.rmdir(dir); } catch { /* still has files or already gone */ }
  }
  await clearJournal(assetsDir);
}

/**
 * Restore disk so it matches the persisted registry after an interrupted folder op.
 * If every registry file is already at its recorded path, the registry write won
 * and the journal is finished. Otherwise files are moved back to the pre-op paths.
 */
export async function recoverFolderOpJournal(assetsDir) {
  const journal = await readJournal(assetsDir);
  if (!journal) return false;
  if (pointsOutside(assetsDir, journal)) {
    // Set it aside untouched rather than block every later operation.
    await fs.rename(journalPath(assetsDir), journalPath(assetsDir).replace(/\.json$/, '.foreign.json'));
    console.warn('[folder-op] ignored a journal that points outside this project');
    return false;
  }
  if (journal.phase === 'committed') {
    await finishCommittedJournal(assetsDir, journal);
    return true;
  }
  const registry = await readRegistryOnDisk(assetsDir);
  if (registry && await registryMatchesJournal(registry, assetsDir, journal)) {
    const leftover = leftoverCreatedDirs(registry, assetsDir, journal);
    for (const dir of [...leftover].reverse()) {
      try { await fs.rmdir(dir); } catch { /* still has files or already gone */ }
    }
    await finishCommittedJournal(assetsDir, journal);
    return true;
  }
  await rollbackJournalDisk(assetsDir, journal);
  return true;
}

/**
 * Validate and apply the disk half of a folder op. Returns helpers to commit
 * (drop the journal) or roll back (restore files, drop the journal).
 */
export async function applyDiskFolderChanges({
  assetsDir,
  opType,
  body,
  applied,
  registry,
  nextFolders,
  nextMeta,
  nextAssets,
  beforeAssets,
  beforeFolders,
  resolveSafeAssetPath,
  alignKindRootCase,
  isContentCategory,
  FOLDER_KIND_CATEGORY,
  toPosixRel,
  isProtectedDiskContentFolder,
}) {
  await recoverFolderOpJournal(assetsDir);

  for (const asset of nextAssets) {
    const prev = beforeAssets.get(asset.id);
    if (prev?.path && asset.path && prev.path !== asset.path) {
      asset.path = alignKindRootCase(asset.path);
    }
  }

  let folderRename = null;
  if ((opType === 'rename' || opType === 'move') && body.path && applied.path) {
    const from = toPosixRel(body.path);
    const to = toPosixRel(applied.path);
    const fromIsCat = isContentCategory(from, registry.folderMeta)
      || registry.folderMeta?.[from]?.kind === FOLDER_KIND_CATEGORY;
    if (!fromIsCat && from && to && from !== to) {
      folderRename = { from, to, fromAbs: resolveSafeAssetPath(from), toAbs: resolveSafeAssetPath(to) };
    }
  }

  const planned = [];
  for (const asset of nextAssets) {
    const prev = beforeAssets.get(asset.id);
    if (!prev?.path || !asset.path || prev.path === asset.path) continue;
    planned.push({ prevPath: prev.path, nextPath: asset.path });
  }

  const folderSourceExists = folderRename ? await exists(folderRename.fromAbs) : false;
  if (folderRename && folderSourceExists && !samePath(folderRename.fromAbs, folderRename.toAbs)
    && await exists(folderRename.toAbs)) {
    throw new Error(`Destination folder already exists: ${folderRename.to}`);
  }

  for (const item of planned) {
    const fromAbs = resolveSafeAssetPath(item.prevPath);
    const toAbs = resolveSafeAssetPath(item.nextPath);
    if (!(await exists(fromAbs))) {
      throw new Error(`Source file is missing: ${item.prevPath}`);
    }
    // After a folder rename the file will already sit at nextPath; only collide
    // when the destination is a different file that the folder rename will not cover.
    if (!folderSourceExists && !samePath(fromAbs, toAbs) && await exists(toAbs)) {
      throw new Error(`Destination file already exists: ${item.nextPath}`);
    }
    if (folderSourceExists && !samePath(fromAbs, toAbs)) {
      // File travels with the directory rename; a leftover dest file is a collision
      // only when it is not the same inode/path the rename will occupy.
      const destCoveredByFolder = folderRename
        && toPosixRel(item.nextPath).toLowerCase().startsWith(`${folderRename.to.toLowerCase()}/`);
      if (!destCoveredByFolder && await exists(toAbs)) {
        throw new Error(`Destination file already exists: ${item.nextPath}`);
      }
    }
  }

  const journal = {
    schemaVersion: 1,
    phase: 'pending',
    moves: [],
    createdDirs: [],
    trashed: null,
  };

  const noteCreated = async (rel) => {
    const abs = resolveSafeAssetPath(rel);
    const already = await exists(abs);
    await fs.mkdir(abs, { recursive: true });
    if (!already) journal.createdDirs.push(abs);
  };

  const moveRecorded = async (fromAbs, toAbs) => {
    if (fromAbs === toAbs) return;
    // Journal first: a crash right after the rename must still be recoverable.
    journal.moves.push({ fromAbs, toAbs });
    await writeJournal(assetsDir, journal);
    await renamePath(fromAbs, toAbs);
  };

  const rollback = () => rollbackJournalDisk(assetsDir, journal);

  try {
    await writeJournal(assetsDir, journal);

    if (opType === 'create' && applied.path) {
      const isCat = nextMeta[applied.path]?.kind === FOLDER_KIND_CATEGORY
        || body.kind === FOLDER_KIND_CATEGORY;
      if (!isCat) await noteCreated(applied.path);
    }

    let folderRenamed = false;
    if (folderRename) {
      if (folderSourceExists) {
        await moveRecorded(folderRename.fromAbs, folderRename.toAbs);
        folderRenamed = true;
      } else {
        await noteCreated(folderRename.to);
      }
    }

    if (opType === 'delete' && body.path) {
      const del = toPosixRel(body.path);
      const delIsCat = isContentCategory(del, registry.folderMeta)
        || registry.folderMeta?.[del]?.kind === FOLDER_KIND_CATEGORY;
      if (!delIsCat && del && !isProtectedDiskContentFolder(del)) {
        const delAbs = resolveSafeAssetPath(del);
        if (await exists(delAbs)) {
          const trashAbs = path.join(assetsDir, `${FOLDER_OP_TRASH_PREFIX}${process.pid}-${Date.now()}`);
          journal.trashed = { fromAbs: delAbs, toAbs: trashAbs };
          await writeJournal(assetsDir, journal);
          await fs.rename(delAbs, trashAbs);
        }
      }
    }

    for (const item of planned) {
      const fromAbs = resolveSafeAssetPath(item.prevPath);
      const toAbs = resolveSafeAssetPath(item.nextPath);
      if (!(await exists(fromAbs)) && (await exists(toAbs)) && folderRenamed) continue;
      if (fromAbs === toAbs) continue;
      if (!(await exists(fromAbs))) {
        throw new Error(`Source file is missing: ${item.prevPath}`);
      }
      if (!samePath(fromAbs, toAbs) && await exists(toAbs)) {
        throw new Error(`Destination file already exists: ${item.nextPath}`);
      }
      await moveRecorded(fromAbs, toAbs);
    }

    for (const folder of nextFolders) {
      if (beforeFolders.has(folder)) continue;
      if (nextMeta[folder]?.kind === FOLDER_KIND_CATEGORY) continue;
      await noteCreated(folder);
    }
  } catch (err) {
    // An incomplete rollback keeps the journal; report the original failure.
    await rollback().catch((failure) => console.warn('[folder-op]', failure.message));
    throw err;
  }

  return {
    async commit() {
      journal.phase = 'committed';
      await writeJournal(assetsDir, journal);
      if (journal.trashed?.toAbs) {
        await fs.rm(journal.trashed.toAbs, { recursive: true, force: true });
      }
      await clearJournal(assetsDir);
    },
    rollback,
  };
}

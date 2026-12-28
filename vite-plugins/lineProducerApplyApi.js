/**
 * Dev-only Line Producer apply API.
 * Applies display names and Project Content / Engine Content folder moves under one journal.
 * Recovery order: Content Browser folder-op journal first, then this journal.
 * This module never writes `.bb-folder-op.json`.
 */
import fs from 'node:fs/promises';
import { applyAssetDisplayRename } from '../src/assets/renameAsset.js';
import { revalidateLineProducerApply } from '../src/assets/lineProducerApply.js';
import { isEligibleLineProducerAsset } from '../src/assets/lineProducerScan.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  atomicWriteJson,
  createAsyncMutex,
  isLocalDevHost,
  readBodyLimited,
} from './fsSafety.js';
import {
  readRegistry,
  recoverFolderOpJournalUnlocked,
  recoverPendingFolderOps,
  resolveSafeAssetPath,
  withProjectRootLock,
  withRegistryLock,
  writeRegistry,
} from './assetRegistryCore.js';
import { getActiveProject } from './projectWorkspace.js';
import {
  blockedMoveReason,
  createFolders,
  foldersMissingOnDisk,
  moveFiles,
  plannedFileMoves,
  preflightLineProducerDisk,
  removeEmptyCreatedFolders,
  settleMovedFiles,
} from './lineProducerApplyDisk.js';
import { preflightLineProducerScope } from './lineProducerScopePreflight.js';
import {
  clearLineProducerApplyJournal,
  clearLineProducerLastApply,
  readLineProducerApplyJournal,
  readLineProducerLastApply,
  setAsideLineProducerApplyJournal,
  writeLineProducerApplyJournal,
  writeLineProducerLastApply,
} from './lineProducerApplyJournal.js';

const withLineProducerLock = createAsyncMutex();
let lineProducerBusy = false;

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function httpError(message, code, status = 400) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

function requireProject(projectId) {
  const project = getActiveProject();
  if (projectId && String(projectId) !== String(project.id)) {
    throw httpError('This Line Producer operation belongs to a different project.', 'PROJECT_MISMATCH', 409);
  }
  return project;
}

function beforeOf(change) {
  return {
    name: change.beforeName,
    folder: change.beforeFolder ?? change.folder,
    path: change.beforePath ?? change.path,
  };
}

function afterOf(change) {
  return {
    name: change.afterName,
    folder: change.afterFolder ?? change.folder,
    path: change.afterPath ?? change.path,
  };
}

/** Older journals stored one `folder` and `path`; give every change both sides. */
function normalizeChanges(changes) {
  return (changes || []).map((change) => ({
    ...change,
    beforeFolder: beforeOf(change).folder,
    afterFolder: afterOf(change).folder,
    beforePath: beforeOf(change).path,
    afterPath: afterOf(change).path,
  }));
}

function snapshotChange(asset, planChange) {
  return {
    id: asset.id,
    kind: asset.kind,
    beforeName: planChange.currentName,
    afterName: planChange.proposedName,
    beforeFolder: planChange.currentFolder,
    afterFolder: planChange.proposedFolder,
    beforePath: planChange.path,
    afterPath: planChange.nextPath,
    originalName: asset.originalName || '',
    tags: Array.isArray(asset.tags) ? [...asset.tags] : [],
    meta: asset.meta && typeof asset.meta === 'object' ? { ...asset.meta } : {},
  };
}

function liveMatches(live, expected) {
  if (!live || !expected) return false;
  return String(live.name || '') === String(expected.name || '')
    && String(live.folder || '') === String(expected.folder || '')
    && String(live.path || '') === String(expected.path || '');
}

function newJournal(prefix, projectId, fields) {
  return {
    schemaVersion: 2,
    projectId,
    operationId: `${prefix}_${Date.now().toString(36)}`,
    state: 'pending',
    createdAt: Date.now(),
    undo: false,
    createdFolders: [],
    ...fields,
    fileMoves: plannedFileMoves(fields.changes),
  };
}

async function writeDefinitionName(asset, name, restores, relPath) {
  const applied = applyAssetDisplayRename(asset, name);
  if (!applied.syncDefinition || !relPath) return;
  const full = resolveSafeAssetPath(relPath);
  const raw = await fs.readFile(full, 'utf8');
  const definition = JSON.parse(raw);
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) return;
  restores.push(() => atomicWriteJson(full, JSON.parse(raw)));
  definition.name = applied.entry.name;
  if ('updatedAt' in definition) definition.updatedAt = applied.entry.updatedAt;
  await atomicWriteJson(full, definition);
}

/**
 * Bring definition files in line with the registry after a failed or interrupted apply.
 * Only rewrites a name this operation could have written, so a later edit survives.
 */
async function settleDefinitionNames(changes, registryAssets) {
  for (const change of changes) {
    if (change.beforeName === change.afterName) continue;
    const asset = registryAssets.find((item) => item.id === change.id);
    if (!asset?.path || !applyAssetDisplayRename(asset, change.afterName).syncDefinition) continue;
    let full;
    let definition;
    try {
      full = resolveSafeAssetPath(asset.path);
      definition = JSON.parse(await fs.readFile(full, 'utf8'));
    } catch {
      continue; // A missing or unreadable definition is not something this apply wrote.
    }
    const written = [change.beforeName, change.afterName];
    if (!definition || definition.name === asset.name || !written.includes(definition.name)) continue;
    definition.name = asset.name;
    await atomicWriteJson(full, definition);
  }
}

/**
 * The registry is written once and atomically. An asset still in its before state means
 * that write never happened; once it has happened, later edits must not be reversed.
 */
function registryWasWritten(journal, changes, registryAssets) {
  if (journal.state === 'committed') return true;
  return !changes.some((change) => liveMatches(
    registryAssets.find((asset) => asset.id === change.id),
    beforeOf(change),
  ));
}

/**
 * Make disk and definition files agree with the registry. Used by crash recovery and by a
 * failing apply or undo. Caller holds the registry lock. Returns whether the apply landed.
 */
async function settleJournal(journal) {
  const changes = normalizeChanges(journal.changes);
  const registry = await readRegistry();
  const written = registryWasWritten(journal, changes, registry.assets);
  if (!written) {
    let dirty = false;
    for (const change of changes) {
      const index = registry.assets.findIndex((asset) => asset.id === change.id);
      if (index < 0 || !liveMatches(registry.assets[index], afterOf(change))) continue;
      registry.assets[index] = { ...registry.assets[index], ...beforeOf(change) };
      dirty = true;
    }
    if (dirty) await writeRegistry(registry);
  }
  await settleMovedFiles(changes, registry.assets, resolveSafeAssetPath);
  await settleDefinitionNames(changes, registry.assets);
  if (!written) await removeEmptyCreatedFolders(journal.createdFolders, resolveSafeAssetPath);
  return written;
}

function lastApplyRecord(journal) {
  return {
    schemaVersion: 2,
    projectId: journal.projectId,
    operationId: journal.operationId,
    appliedAt: Date.now(),
    changes: journal.changes || [],
    createdFolders: journal.createdFolders || [],
    fileMoves: journal.fileMoves || [],
  };
}

/** Record the landed operation for undo, then drop the in-flight journal. */
async function finishJournal(journal) {
  if (journal.undo) await clearLineProducerLastApply();
  else await writeLineProducerLastApply(lastApplyRecord(journal));
  await clearLineProducerApplyJournal();
}

async function recoverUnlocked() {
  await recoverPendingFolderOps();
  const journal = await readLineProducerApplyJournal();
  if (!journal) return { recovered: false };
  if (journal.projectId && String(journal.projectId) !== String(getActiveProject().id)) {
    await setAsideLineProducerApplyJournal();
    console.warn('[line-producer] set aside a journal that belongs to another project');
    return { recovered: false, skipped: 'PROJECT_MISMATCH' };
  }
  return withRegistryLock(async () => {
    if (await settleJournal(journal)) {
      await finishJournal(journal);
      return { recovered: true, committed: true };
    }
    await clearLineProducerApplyJournal();
    return { recovered: true, rolledBack: true };
  });
}

/** Every entry point holds the project root so a project switch waits for it to finish. */
function withLineProducerRoot(fn) {
  return withProjectRootLock(() => withLineProducerLock(fn));
}

export async function recoverPendingLineProducerOps() {
  return withLineProducerRoot(() => recoverUnlocked());
}

async function withExclusiveLineProducer(fn) {
  if (lineProducerBusy) {
    throw httpError('A Line Producer operation is already running.', 'BUSY', 409);
  }
  lineProducerBusy = true;
  try {
    return await withLineProducerRoot(fn);
  } finally {
    lineProducerBusy = false;
  }
}

async function applyRegistryChanges(registry, changes) {
  for (const change of changes) {
    const index = registry.assets.findIndex((asset) => asset.id === change.id);
    if (index < 0) throw httpError(`Asset not found: ${change.id}`, 'NOT_FOUND', 404);
    const current = registry.assets[index];
    if (!isEligibleLineProducerAsset(current)) {
      throw httpError('Only Project Content and Engine Content review assets can be changed here.', 'ENGINE_CONTENT', 409);
    }
    let next = { ...current };
    if (change.afterName !== change.beforeName) {
      const applied = applyAssetDisplayRename(next, change.afterName);
      if (applied.error) throw httpError(applied.error, 'INVALID_NAME', 400);
      next = applied.entry;
    }
    next.folder = change.afterFolder;
    next.path = change.afterPath;
    next.updatedAt = Date.now();
    registry.assets[index] = next;
  }
  const folders = new Set(registry.folders || []);
  for (const change of changes) {
    if (change.afterFolder) folders.add(change.afterFolder);
  }
  registry.folders = [...folders];
}

/** Forget folders an apply created once undo has emptied them. */
async function removeUnusedFolders(registry, folders) {
  await removeEmptyCreatedFolders(folders, resolveSafeAssetPath);
  const created = new Set((folders || []).map((folder) => String(folder).toLowerCase()));
  registry.folders = (registry.folders || []).filter((folder) => {
    const key = String(folder).toLowerCase();
    if (!created.has(key)) return true;
    return (registry.assets || []).some((asset) => {
      const used = String(asset.folder || '').toLowerCase();
      return used === key || used.startsWith(`${key}/`);
    });
  });
}

/**
 * Journal, then definitions, folders, files and finally the registry. Any failure settles
 * back to the registry on disk; if that also fails the journal stays for the next attempt.
 * Caller holds the registry lock and has already checked that every move is clear.
 */
async function commitJournaled(registry, journal, { removeFolders = [] } = {}) {
  await writeLineProducerApplyJournal(journal);
  const restores = [];
  try {
    for (const change of journal.changes) {
      if (change.afterName === change.beforeName) continue;
      const current = registry.assets.find((asset) => asset.id === change.id);
      await writeDefinitionName(current, change.afterName, restores, change.beforePath);
    }
    await createFolders(journal.createdFolders, resolveSafeAssetPath);
    await moveFiles(journal.changes, resolveSafeAssetPath);
    await applyRegistryChanges(registry, journal.changes);
    if (removeFolders.length) await removeUnusedFolders(registry, removeFolders);
    await writeRegistry(registry);
  } catch (err) {
    try {
      await settleJournal(journal);
      for (const restore of restores.reverse()) await restore();
      await clearLineProducerApplyJournal();
    } catch (recoveryError) {
      console.warn('[line-producer] recovery deferred:', recoveryError?.message || recoveryError);
    }
    throw err;
  }
  await writeLineProducerApplyJournal({ ...journal, state: 'committed' });
  await finishJournal(journal);
}

function requestedFromBody(changes) {
  return (changes || []).map((item) => ({
    id: String(item.id || ''),
    expectedName: String(item.expectedName || item.currentName || ''),
    expectedFolder: item.expectedFolder ?? item.currentFolder,
    expectedPath: item.expectedPath ?? item.path,
    proposedName: String(item.proposedName || ''),
    proposedFolder: item.proposedFolder ?? item.currentFolder,
    rootUnlocked: item.rootUnlocked === true ? true : (item.rootUnlocked === false ? false : undefined),
  })).filter((item) => item.id);
}

async function checkedPlan(registry, requested) {
  const checked = revalidateLineProducerApply(registry, requested);
  if (!checked.ok) {
    throw httpError(checked.error, checked.code || 'BLOCKED', checked.code === 'STALE_PROPOSAL' ? 409 : 400);
  }
  const diskBlocked = await preflightLineProducerDisk(checked.plan, {
    resolveSafeAssetPath,
    registryAssets: registry.assets || [],
  });
  if (diskBlocked.length) {
    throw httpError(diskBlocked[0].reason, 'BLOCKED', 400);
  }
  const scopeBlocked = await preflightLineProducerScope(checked.plan, registry);
  if (scopeBlocked.length) {
    throw httpError(scopeBlocked[0].reason, 'BLOCKED', 400);
  }
  return checked.plan;
}

/** Same checks as apply, including disk preflight. Does not write. */
export async function preflightLineProducerChanges({ projectId, changes } = {}) {
  return withLineProducerRoot(async () => {
    const project = requireProject(projectId);
    await recoverUnlocked();
    return withRegistryLock(async () => {
      requireProject(project.id);
      await recoverFolderOpJournalUnlocked();
      const registry = await readRegistry();
      const checked = revalidateLineProducerApply(registry, requestedFromBody(changes));
      const diskBlocked = checked.ok
        ? await preflightLineProducerDisk(checked.plan, {
          resolveSafeAssetPath,
          registryAssets: registry.assets || [],
        })
        : [];
      const scopeBlocked = checked.ok && diskBlocked.length === 0
        ? await preflightLineProducerScope(checked.plan, registry)
        : [];
      const blocked = [...diskBlocked, ...scopeBlocked];
      return {
        ok: checked.ok && blocked.length === 0,
        error: checked.ok ? (blocked[0]?.reason || '') : checked.error,
        code: checked.ok ? (blocked.length ? 'BLOCKED' : '') : checked.code,
        plan: checked.plan,
        diskBlocked: blocked,
      };
    });
  });
}

export async function applyLineProducerChanges({ projectId, changes } = {}) {
  return withExclusiveLineProducer(async () => {
    const project = requireProject(projectId);
    await recoverUnlocked();
    const journal = await withRegistryLock(async () => {
      requireProject(project.id);
      await recoverFolderOpJournalUnlocked();
      const registry = await readRegistry();
      const plan = await checkedPlan(registry, requestedFromBody(changes));
      const next = newJournal('lp', project.id, {
        changes: plan.changes.map((change) => snapshotChange(
          registry.assets.find((asset) => asset.id === change.id),
          change,
        )),
        createdFolders: await foldersMissingOnDisk(plan.foldersToCreate, resolveSafeAssetPath),
      });
      await commitJournaled(registry, next);
      return next;
    });
    return {
      ok: true,
      projectId: project.id,
      operationId: journal.operationId,
      applied: journal.changes.map((change) => ({
        id: change.id,
        beforeName: change.beforeName,
        afterName: change.afterName,
        beforePath: change.beforePath,
        afterPath: change.afterPath,
        beforeFolder: change.beforeFolder,
        afterFolder: change.afterFolder,
      })),
      createdFolders: journal.createdFolders,
      registry: await readRegistry(),
    };
  });
}

export const applyLineProducerDisplayNames = applyLineProducerChanges;

function reversedChanges(changes) {
  return normalizeChanges(changes).map((change) => ({
    ...change,
    beforeName: change.afterName,
    afterName: change.beforeName,
    beforeFolder: change.afterFolder,
    afterFolder: change.beforeFolder,
    beforePath: change.afterPath,
    afterPath: change.beforePath,
  }));
}

export async function undoLineProducerChanges({ projectId } = {}) {
  return withExclusiveLineProducer(async () => {
    const project = requireProject(projectId);
    await recoverUnlocked();
    const last = await readLineProducerLastApply();
    if (!last?.changes?.length) {
      throw httpError('There is no Line Producer apply to undo.', 'NOTHING_TO_UNDO', 400);
    }
    if (last.projectId && String(last.projectId) !== String(project.id)) {
      throw httpError('The last Line Producer apply belongs to a different project.', 'PROJECT_MISMATCH', 409);
    }
    const reverse = reversedChanges(last.changes);
    await withRegistryLock(async () => {
      requireProject(project.id);
      await recoverFolderOpJournalUnlocked();
      const registry = await readRegistry();
      const changed = reverse.some((change) => !liveMatches(
        registry.assets.find((asset) => asset.id === change.id),
        beforeOf(change),
      ));
      if (changed) {
        throw httpError(
          'An asset changed after the last Line Producer apply. Undo was refused to keep the newer edit.',
          'UNDO_STATE_MISMATCH',
          409,
        );
      }
      const blocked = await blockedMoveReason(reverse, resolveSafeAssetPath);
      if (blocked) throw httpError(`Undo was refused. ${blocked}`, 'BLOCKED', 409);
      const journal = newJournal('lp_undo', project.id, { undo: true, changes: reverse });
      await commitJournaled(registry, journal, { removeFolders: last.createdFolders || [] });
    });
    return {
      ok: true,
      projectId: project.id,
      undone: reverse.map((change) => ({
        id: change.id,
        beforeName: change.beforeName,
        afterName: change.afterName,
        beforePath: change.beforePath,
        afterPath: change.afterPath,
      })),
      registry: await readRegistry(),
    };
  });
}

export const undoLineProducerDisplayNames = undoLineProducerChanges;

export async function readLineProducerApplyStatus({ projectId } = {}) {
  const project = requireProject(projectId);
  await recoverPendingLineProducerOps();
  const last = await readLineProducerLastApply();
  const usable = last && (!last.projectId || String(last.projectId) === String(project.id)) ? last : null;
  return {
    ok: true,
    projectId: project.id,
    lastApply: usable,
    canUndo: Boolean(usable?.changes?.length),
  };
}

export function lineProducerApplyApiPlugin() {
  return {
    name: 'bloodbound-line-producer-apply-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/line-producer-apply', async (req, res) => {
        try {
          if (!isLocalDevHost(req)) {
            sendJson(res, 403, {
              ok: false,
              error: 'Line Producer apply API is restricted to localhost during development',
              code: 'LOCALHOST_ONLY',
            });
            return;
          }
          if (req.method === 'GET') {
            sendJson(res, 200, await readLineProducerApplyStatus());
            return;
          }
          if (req.method === 'POST') {
            const body = JSON.parse(await readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT));
            if (body?.action === 'undo') {
              sendJson(res, 200, await undoLineProducerChanges(body));
              return;
            }
            if (body?.action === 'recover') {
              sendJson(res, 200, { ok: true, ...(await recoverPendingLineProducerOps()) });
              return;
            }
            if (body?.action === 'preflight') {
              sendJson(res, 200, await preflightLineProducerChanges(body));
              return;
            }
            sendJson(res, 200, await applyLineProducerChanges(body));
            return;
          }
          sendJson(res, 405, { ok: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
        } catch (err) {
          if (err?.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { ok: false, error: String(err.message || err), code: 'BODY_TOO_LARGE' });
            return;
          }
          if (err instanceof SyntaxError) {
            sendJson(res, 400, { ok: false, error: 'Invalid JSON body', code: 'INVALID_JSON' });
            return;
          }
          sendJson(res, err.status || 500, {
            ok: false,
            error: String(err?.message || err),
            code: err?.code || 'LINE_PRODUCER_APPLY_ERROR',
          });
        }
      });
    },
  };
}

/**
 * Plan Line Producer applies: display names, folder moves, and missing folders.
 * Occupancy uses the final expected state of the complete registry.
 */
import {
  assetPathInFolder,
  isContentKindFolder,
  isHiddenAssetRelPath,
} from './assetDiskLayout.js';
import { isDiskProtectedContentFolder } from './contentFolders.js';

import { normalizeAssetDisplayName } from './renameAsset.js';
import { validateLineProducerFolder } from './lineProducerRules.js';
import {
  isEligibleLineProducerAsset,
  defaultLineProducerRootLocked,
  lineProducerRootLocked,
  physicalFilename,
  sameLineProducerRoot,
} from './lineProducerScan.js';
import { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT } from './projectEngineContent.js';

function keyOf(folder, name) {
  return `${String(folder || '').toLowerCase()}::${String(name || '').toLowerCase()}`;
}

function pathKey(value) {
  return String(value || '').replace(/\\/g, '/').toLowerCase();
}

function proposalName(row, proposals) {
  const draft = proposals?.[row.id];
  return String(draft?.proposedName ?? row.name ?? '');
}

function proposalFolder(row, proposals) {
  const draft = proposals?.[row.id];
  return String(draft?.proposedFolder ?? row.folder ?? '');
}

function emptyPlan(error, code) {
  return {
    ok: false,
    error,
    code,
    selectedCount: 0,
    changes: [],
    skipped: [],
    blocked: [],
    foldersToCreate: [],
    renameCount: 0,
    moveCount: 0,
    createFolderCount: 0,
    canApply: false,
  };
}

function existingFolder(wanted, folders) {
  const key = pathKey(wanted);
  return (folders || []).find((folder) => pathKey(folder) === key) || '';
}

function folderPrefixes(folder) {
  const parts = String(folder || '').split('/').filter(Boolean);
  const prefixes = [];
  for (let i = 1; i <= parts.length; i += 1) prefixes.push(parts.slice(0, i).join('/'));
  return prefixes;
}

function missingFoldersFor(destinations, existingFolders) {
  const have = new Set((existingFolders || []).map(pathKey));
  const created = [];
  const seen = new Set();
  for (const dest of destinations) {
    for (const prefix of folderPrefixes(dest)) {
      const key = pathKey(prefix);
      if (have.has(key) || seen.has(key)) continue;
      if (prefix === PROJECT_CONTENT_ROOT || prefix === ENGINE_CONTENT_ROOT) continue;
      if (isDiskProtectedContentFolder(prefix) || isHiddenAssetRelPath(prefix)) continue;
      seen.add(key);
      created.push(prefix);
    }
  }
  return created.sort((a, b) => a.localeCompare(b) || a.length - b.length);
}

/**
 * @param {{
 *   projectId?: string,
 *   scanProjectId?: string,
 *   rows?: object[],
 *   proposals?: object,
 *   selectedIds?: Iterable<string>,
 *   registryAssets?: object[],
 *   registryFolders?: string[],
 * }} input
 */
export function planLineProducerApply(input = {}) {
  const projectId = String(input.projectId || '');
  const scanProjectId = String(input.scanProjectId || projectId);
  if (projectId && scanProjectId && projectId !== scanProjectId) {
    return emptyPlan('The Line Producer scan belongs to a different project.', 'PROJECT_MISMATCH');
  }

  const selected = new Set([...(input.selectedIds || [])].map(String).filter(Boolean));
  const rows = input.rows || [];
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const registryAssets = input.registryAssets || [];
  const registryById = new Map(registryAssets.map((asset) => [asset.id, asset]));
  const registryFolders = input.registryFolders || [];
  const changes = [];
  const skipped = [];
  const blocked = [];

  for (const id of [...selected].sort((a, b) => a.localeCompare(b))) {
    const row = rowById.get(id);
    const live = registryById.get(id);
    if (!row && !live) {
      blocked.push({
        id,
        currentName: '',
        proposedName: '',
        currentFolder: '',
        proposedFolder: '',
        reason: 'Asset is no longer in the registry.',
      });
      continue;
    }
    const current = live || row;
    const folder = String(current.folder || row?.folder || '');
    const path = String(current.path || row?.path || '');
    const currentName = String(current.name || '');
    const proposedNameRaw = proposalName(row || { id, name: currentName, folder }, input.proposals);
    const proposedFolderRaw = proposalFolder(row || { id, name: currentName, folder }, input.proposals);
    if (!isEligibleLineProducerAsset(current)) {
      blocked.push({
        id,
        currentName,
        proposedName: proposedNameRaw,
        currentFolder: folder,
        proposedFolder: proposedFolderRaw,
        reason: 'Only Project Content and Engine Content review assets can be changed here.',
      });
      continue;
    }
    if (row && String(row.name || '') !== currentName) {
      blocked.push({
        id,
        currentName,
        proposedName: proposedNameRaw,
        currentFolder: folder,
        proposedFolder: proposedFolderRaw,
        reason: 'The asset display name changed after this scan.',
      });
      continue;
    }
    if (row && String(row.folder || '') !== folder) {
      blocked.push({
        id,
        currentName,
        proposedName: proposedNameRaw,
        currentFolder: folder,
        proposedFolder: proposedFolderRaw,
        reason: 'The asset folder changed after this scan.',
      });
      continue;
    }
    if (row && String(row.path || '') !== path) {
      blocked.push({
        id,
        currentName,
        proposedName: proposedNameRaw,
        currentFolder: folder,
        proposedFolder: proposedFolderRaw,
        reason: 'The asset path changed after this scan.',
      });
      continue;
    }

    const rename = proposedNameRaw !== currentName;
    const folderChanged = pathKey(proposedFolderRaw) !== pathKey(folder);
    if (!rename && !folderChanged) {
      skipped.push({
        id,
        currentName,
        proposedName: currentName,
        currentFolder: folder,
        proposedFolder: folder,
        reason: 'Display name and folder are unchanged.',
      });
      continue;
    }

    let proposedName = currentName;
    if (rename) {
      const named = normalizeAssetDisplayName(proposedNameRaw);
      if (!named.ok) {
        blocked.push({
          id,
          currentName,
          proposedName: proposedNameRaw,
          currentFolder: folder,
          proposedFolder: proposedFolderRaw,
          reason: named.error,
        });
        continue;
      }
      proposedName = named.name;
    }

    let proposedFolder = folder;
    if (folderChanged) {
      const checked = validateLineProducerFolder(proposedFolderRaw);
      if (!checked.ok) {
        blocked.push({
          id,
          currentName,
          proposedName,
          currentFolder: folder,
          proposedFolder: proposedFolderRaw,
          reason: checked.error,
        });
        continue;
      }
      // Type folders cannot be created or removed here, but assets may move into them.
      const reserved = isDiskProtectedContentFolder(checked.folder)
        && !isContentKindFolder(checked.folder);
      if (isHiddenAssetRelPath(checked.folder) || reserved) {
        blocked.push({
          id,
          currentName,
          proposedName,
          currentFolder: folder,
          proposedFolder: checked.folder,
          reason: 'That destination is hidden, reserved, or protected.',
        });
        continue;
      }
      proposedFolder = existingFolder(checked.folder, registryFolders) || checked.folder;
      if (!sameLineProducerRoot(folder, proposedFolder) && lineProducerRootLocked(input.proposals?.[id], current)) {
        blocked.push({
          id,
          currentName,
          proposedName,
          currentFolder: folder,
          proposedFolder,
          reason: 'Unlock this asset to move it between Project Content and Engine Content.',
        });
        continue;
      }
    }

    const basename = physicalFilename(path);
    const nextPath = folderChanged ? assetPathInFolder(proposedFolder, basename) : path;
    changes.push({
      id,
      kind: current.kind,
      path,
      folder,
      currentName,
      proposedName,
      currentFolder: folder,
      proposedFolder,
      expectedName: currentName,
      expectedFolder: folder,
      expectedPath: path,
      nextPath,
      rename,
      move: folderChanged,
    });
  }

  const nextState = new Map(registryAssets.map((asset) => [asset.id, {
    folder: String(asset.folder || ''),
    name: String(asset.name || ''),
    path: String(asset.path || ''),
  }]));
  for (const change of changes) {
    nextState.set(change.id, {
      folder: change.proposedFolder,
      name: change.proposedName,
      path: change.nextPath,
    });
  }

  const nameOccupancy = new Map();
  const pathOccupancy = new Map();
  for (const [id, value] of nextState) {
    const nameKey = keyOf(value.folder, value.name);
    if (!nameOccupancy.has(nameKey)) nameOccupancy.set(nameKey, []);
    nameOccupancy.get(nameKey).push(id);
    if (value.path) {
      const fileKey = pathKey(value.path);
      if (!pathOccupancy.has(fileKey)) pathOccupancy.set(fileKey, []);
      pathOccupancy.get(fileKey).push(id);
    }
  }

  const kept = [];
  for (const change of changes) {
    const nameTwins = nameOccupancy.get(keyOf(change.proposedFolder, change.proposedName)) || [];
    if (nameTwins.length > 1) {
      blocked.push({
        id: change.id,
        currentName: change.currentName,
        proposedName: change.proposedName,
        currentFolder: change.currentFolder,
        proposedFolder: change.proposedFolder,
        reason: 'New conflict: another asset in this folder uses the same display name.',
      });
      continue;
    }
    const pathTwins = pathOccupancy.get(pathKey(change.nextPath)) || [];
    if (pathTwins.length > 1) {
      blocked.push({
        id: change.id,
        currentName: change.currentName,
        proposedName: change.proposedName,
        currentFolder: change.currentFolder,
        proposedFolder: change.proposedFolder,
        reason: 'A file with that name already exists in the destination folder.',
      });
      continue;
    }
    kept.push(change);
  }

  const foldersToCreate = missingFoldersFor(
    kept.filter((change) => change.move).map((change) => change.proposedFolder),
    registryFolders,
  );

  return {
    ok: true,
    error: '',
    code: '',
    selectedCount: selected.size,
    changes: kept,
    skipped,
    blocked,
    foldersToCreate,
    renameCount: kept.filter((change) => change.rename).length,
    moveCount: kept.filter((change) => change.move).length,
    createFolderCount: foldersToCreate.length,
    canApply: kept.length > 0 && blocked.length === 0,
  };
}

/**
 * Server-side revalidation against the live registry.
 * @param {object} registry
 * @param {{ id: string, expectedName?: string, expectedFolder?: string, expectedPath?: string, proposedName?: string, proposedFolder?: string }[]} requested
 */
export function revalidateLineProducerApply(registry, requested = []) {
  const assets = Array.isArray(registry?.assets) ? registry.assets : [];
  const rows = assets
    .filter((asset) => isEligibleLineProducerAsset(asset))
    .map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      name: asset.name,
      folder: asset.folder,
      path: asset.path,
    }));
  const proposals = {};
  const selectedIds = [];
  for (const item of requested || []) {
    const id = String(item?.id || '');
    if (!id) continue;
    selectedIds.push(id);
    const live = assets.find((asset) => asset.id === id);
    if (live && item.expectedName != null && String(live.name || '') !== String(item.expectedName || '')) {
      return {
        ok: false,
        error: 'The registry changed after this proposal was prepared.',
        code: 'STALE_PROPOSAL',
        plan: emptyPlan('The registry changed after this proposal was prepared.', 'STALE_PROPOSAL'),
      };
    }
    if (live && item.expectedFolder != null && String(live.folder || '') !== String(item.expectedFolder || '')) {
      return {
        ok: false,
        error: 'The registry changed after this proposal was prepared.',
        code: 'STALE_PROPOSAL',
        plan: emptyPlan('The registry changed after this proposal was prepared.', 'STALE_PROPOSAL'),
      };
    }
    if (live && item.expectedPath != null && String(live.path || '') !== String(item.expectedPath || '')) {
      return {
        ok: false,
        error: 'The registry changed after this proposal was prepared.',
        code: 'STALE_PROPOSAL',
        plan: emptyPlan('The registry changed after this proposal was prepared.', 'STALE_PROPOSAL'),
      };
    }
    proposals[id] = {
      proposedName: String(item.proposedName || live?.name || ''),
      proposedFolder: String(item.proposedFolder || live?.folder || ''),
      rootLocked: item.rootUnlocked === true
        ? false
        : item.rootUnlocked === false
          ? true
          : defaultLineProducerRootLocked(live),
    };
  }
  const plan = planLineProducerApply({
    rows,
    proposals,
    selectedIds,
    registryAssets: assets,
    registryFolders: registry?.folders || [],
  });
  if (!plan.canApply) {
    return {
      ok: false,
      error: plan.blocked[0]?.reason || 'No Line Producer changes can be applied.',
      code: plan.blocked.length ? 'BLOCKED' : 'NOTHING_TO_APPLY',
      plan,
    };
  }
  return { ok: true, plan };
}

/**
 * Line Producer review conflicts. Name, folder and path occupancy come from the
 * same planner Apply uses, evaluated on one selected batch and its final state.
 * Does not rewrite proposals. Disk checks stay on the server.
 */
import { assetPathInFolder } from './assetDiskLayout.js';
import { planLineProducerApply } from './lineProducerApply.js';
import { formatNumber } from './lineProducerNaming.js';
import {
  MAX_LINE_PRODUCER_FOLDER,
  MAX_LINE_PRODUCER_NAME,
  validateLineProducerFolder,
} from './lineProducerRules.js';
import { normalizeAssetDisplayName } from './renameAsset.js';
import {
  lineProducerRootLocked,
  physicalFilename,
  sameLineProducerRoot,
} from './lineProducerScan.js';

function keyOf(folder, name) {
  return `${String(folder || '').toLowerCase()}::${String(name || '').toLowerCase()}`;
}

function pathKey(value) {
  return String(value || '').replace(/\\/g, '/').toLowerCase();
}

function proposalName(row, proposals) {
  return String(proposals?.[row.id]?.proposedName ?? row.name ?? '');
}

function proposalFolder(row, proposals) {
  return String(proposals?.[row.id]?.proposedFolder ?? row.folder ?? '');
}

function classifyBlocked(reason) {
  const text = String(reason || '');
  if (/New conflict|same display name/i.test(text)) return 'introduced';
  if (/file with that name already exists/i.test(text)) return 'path';
  return 'invalid';
}

function selectedSet(rows, selectedIds) {
  if (selectedIds == null) return new Set((rows || []).map((row) => row.id));
  return new Set([...selectedIds].map(String).filter(Boolean));
}

/**
 * @param {object[]} rows
 * @param {object} proposals
 * @param {object[]} registryAssets
 * @param {Iterable<string> | null} [selectedIds] omitted means every review row
 * @param {string[]} [registryFolders]
 */
export function detectLineProducerConflicts(
  rows,
  proposals = {},
  registryAssets = [],
  selectedIds = null,
  registryFolders = [],
) {
  const list = rows || [];
  const selected = selectedSet(list, selectedIds);
  const occupants = (registryAssets && registryAssets.length) ? registryAssets : list;

  const currentByKey = new Map();
  for (const asset of occupants) {
    if (!asset?.id) continue;
    const key = keyOf(asset.folder, asset.name);
    if (!currentByKey.has(key)) currentByKey.set(key, []);
    currentByKey.get(key).push(asset.id);
  }

  // Unselected rows keep their current name, the same final state Apply plans.
  const finalByKey = new Map();
  for (const row of list) {
    const useProposal = selected.has(row.id);
    const key = keyOf(
      useProposal ? proposalFolder(row, proposals) : row.folder,
      useProposal ? proposalName(row, proposals) : row.name,
    );
    if (!finalByKey.has(key)) finalByKey.set(key, []);
    finalByKey.get(key).push(row.id);
  }
  const scanned = new Set(list.map((row) => row.id));
  for (const asset of occupants) {
    if (!asset?.id || scanned.has(asset.id)) continue;
    const key = keyOf(asset.folder, asset.name);
    if (!finalByKey.has(key)) finalByKey.set(key, []);
    finalByKey.get(key).push(asset.id);
  }

  const rankedByKey = new Map();
  const rankOf = (key, id) => {
    let ranks = rankedByKey.get(key);
    if (!ranks) {
      const ordered = [...(finalByKey.get(key) || [])].sort((a, b) => a.localeCompare(b));
      ranks = new Map(ordered.map((twin, index) => [twin, index + 1]));
      rankedByKey.set(key, ranks);
    }
    return ranks.get(id) || 1;
  };

  const plan = planLineProducerApply({
    rows: list,
    proposals,
    selectedIds: [...selected],
    registryAssets: occupants,
    registryFolders,
  });
  const blockedById = new Map((plan.blocked || []).map((item) => [item.id, item]));

  const conflicts = {};
  for (const row of list) {
    const issues = [];
    const selectedRow = selected.has(row.id);
    const name = selectedRow ? proposalName(row, proposals) : String(row.name || '');
    const folder = selectedRow ? proposalFolder(row, proposals) : String(row.folder || '');
    const currentTwins = currentByKey.get(keyOf(row.folder, row.name)) || [];
    const existing = Boolean(row.name) && currentTwins.length > 1;
    const unchanged = name === row.name && pathKey(folder) === pathKey(row.folder);
    const twinKey = keyOf(folder, name);
    const twins = finalByKey.get(twinKey) || [];
    const colliding = Boolean(name) && twins.length > 1;

    if (existing && unchanged) {
      issues.push('Existing conflict: another asset in this folder already uses this display name.');
    } else if (selectedRow && colliding) {
      issues.push('New conflict: another asset in this folder uses the same display name.');
    }

    const blocked = blockedById.get(row.id);
    if (blocked?.reason && !issues.includes(blocked.reason)) issues.push(blocked.reason);

    // A draft the user has not selected yet is still worth flagging while they edit it.
    const draftName = proposalName(row, proposals);
    const draftFolder = proposalFolder(row, proposals);
    if (!selectedRow) {
      const named = normalizeAssetDisplayName(draftName);
      if (!named.ok && !issues.includes(named.error)) issues.push(named.error);
      const checked = validateLineProducerFolder(draftFolder);
      if (!checked.ok && !issues.includes(checked.error)) issues.push(checked.error);
    }
    if (
      pathKey(draftFolder) !== pathKey(row.folder)
      && !sameLineProducerRoot(row.folder, draftFolder)
      && lineProducerRootLocked(proposals?.[row.id], row)
    ) {
      const lockReason = 'Unlock this asset to move it between Project Content and Engine Content.';
      if (!issues.includes(lockReason)) issues.push(lockReason);
    }
    if (draftName.length > MAX_LINE_PRODUCER_NAME && !issues.some((issue) => /128/.test(issue))) {
      issues.push(`Name must be ${MAX_LINE_PRODUCER_NAME} characters or fewer.`);
    }
    if (draftFolder.length > MAX_LINE_PRODUCER_FOLDER && !issues.some((issue) => /180/.test(issue))) {
      issues.push(`Folder path must be ${MAX_LINE_PRODUCER_FOLDER} characters or fewer.`);
    }

    if (!issues.length) continue;
    const blockedKind = blocked ? classifyBlocked(blocked.reason) : '';
    let kind = 'invalid';
    if (existing && unchanged && !blocked) kind = 'existing';
    else if (blockedKind === 'introduced' || (selectedRow && colliding && !(existing && unchanged))) {
      kind = 'introduced';
    } else if (blockedKind === 'path') kind = 'path';
    else if (blockedKind === 'invalid') kind = 'invalid';

    conflicts[row.id] = {
      issues,
      kind,
      existing,
      introduced: kind === 'introduced',
      suggestedName: colliding
        ? suggestNumberedName(selectedRow ? name : draftName, rankOf(twinKey, row.id))
        : '',
    };
  }
  return conflicts;
}

function suggestNumberedName(name, index) {
  const base = String(name || 'Asset').replace(/[_-]\d+$/, '');
  return `${base}_${formatNumber(index, 2)}`;
}

/** Path a selected move would occupy, for tests that compare table and planner. */
export function plannedPathFor(row, proposals) {
  const folder = proposalFolder(row, proposals);
  const file = row.filename || physicalFilename(row.path);
  return assetPathInFolder(folder, file);
}

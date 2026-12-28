/**
 * Apply and Undo as the window runs them: guard dirty editors, confirm the reviewed
 * plan still matches, call the server, then bring the open editor up to date.
 */
import { planLineProducerApply } from '../../assets/lineProducerApply.js';
import { lineProducerRootLocked } from '../../assets/lineProducerScan.js';
import { fetchAssetRegistry } from '../../io/assetFileApi.js';
import {
  applyLineProducerDisplayNames,
  fetchLineProducerApplyStatus,
  undoLineProducerDisplayNames,
} from '../../io/lineProducerApplyClient.js';
import { fetchActiveProject } from '../../io/projectsClient.js';
import {
  adoptExternalAssetRename,
  allowExternalAssetMutation,
  cancelledAssetMutationError,
} from '../assets/assetExternalMutation.js';
import { invalidateMovedAssetCaches } from '../assets/invalidateMovedAssetCaches.js';

const PLAN_FIELDS = ['id', 'currentName', 'proposedName', 'currentFolder', 'proposedFolder'];

const counted = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function samePlan(reviewed, live) {
  return live.changes.length === reviewed.changes.length
    && live.changes.every((change, index) => (
      PLAN_FIELDS.every((field) => change[field] === reviewed.changes[index][field])
    ));
}

/**
 * The files have already changed when this runs, so a failure here must not be
 * reported as a failed apply or undo. Returns warning text, or ''.
 */
async function syncEditor({
  previousAssets, registry, changes, forgetAssetDefinitions, refreshRegistry, runScan,
}) {
  try {
    for (const change of changes) forgetAssetDefinitions?.(change.id);
    await invalidateMovedAssetCaches(previousAssets, registry?.assets || []);
    if (refreshRegistry) await refreshRegistry();
    for (const change of changes) adoptExternalAssetRename(change.id, change.afterName);
    await runScan();
    return '';
  } catch (err) {
    return ` The editor could not refresh (${err?.message || 'unknown error'}). Reload the editor.`;
  }
}

/** @returns {Promise<{ summary: string }>} */
export async function applyReviewedPlan({
  plan, projectId, rows, proposals, selectedIds, forgetAssetDefinitions, refreshRegistry, runScan,
}) {
  const allowed = await allowExternalAssetMutation(plan.changes.map((change) => change.id));
  if (!allowed) throw cancelledAssetMutationError('Apply');
  const project = await fetchActiveProject();
  const liveProjectId = project?.project?.id || project?.id || '';
  if (liveProjectId && liveProjectId !== projectId) {
    throw new Error('The active project changed. Scan again before applying.');
  }
  const liveRegistry = await fetchAssetRegistry();
  const livePlan = planLineProducerApply({
    projectId: liveProjectId || projectId,
    scanProjectId: projectId,
    rows,
    proposals,
    selectedIds,
    registryAssets: liveRegistry.assets || [],
    registryFolders: liveRegistry.folders || [],
  });
  if (!livePlan.canApply || !samePlan(plan, livePlan)) {
    throw new Error('The registry changed after this proposal was prepared. Scan again before applying.');
  }
  const result = await applyLineProducerDisplayNames(projectId, livePlan.changes.map((change) => ({
    id: change.id,
    expectedName: change.expectedName,
    expectedFolder: change.expectedFolder,
    expectedPath: change.expectedPath,
    proposedName: change.proposedName,
    proposedFolder: change.proposedFolder,
    rootUnlocked: !lineProducerRootLocked(
      proposals?.[change.id],
      (liveRegistry.assets || []).find((asset) => asset.id === change.id) || change,
    ),
  })));
  const warning = await syncEditor({
    previousAssets: liveRegistry.assets || [],
    registry: result.registry,
    changes: result.applied || [],
    forgetAssetDefinitions,
    refreshRegistry,
    runScan,
  });
  return {
    summary: `Applied ${counted(livePlan.renameCount, 'display rename')}, ${counted(livePlan.moveCount, 'move')}, and created ${counted(result.createdFolders?.length || 0, 'folder')}.${warning}`,
  };
}

/** @returns {Promise<{ summary: string, removedFolders: string[] }>} */
export async function undoLastApplyAndSync({
  projectId, forgetAssetDefinitions, refreshRegistry, runScan,
}) {
  const last = await fetchLineProducerApplyStatus();
  const ids = (last.lastApply?.changes || []).map((change) => change.id);
  if (ids.length) {
    const allowed = await allowExternalAssetMutation(ids);
    if (!allowed) throw cancelledAssetMutationError('Undo');
  }
  const previousAssets = (await fetchAssetRegistry()).assets || [];
  const result = await undoLineProducerDisplayNames(projectId);
  const warning = await syncEditor({
    previousAssets,
    registry: result.registry,
    changes: result.undone || [],
    forgetAssetDefinitions,
    refreshRegistry,
    runScan,
  });
  const remaining = new Set(result.registry?.folders || []);
  return {
    summary: `Undid the last Line Producer apply (${counted(result.undone?.length || 0, 'asset')}).${warning}`,
    removedFolders: (last.lastApply?.createdFolders || []).filter((folder) => !remaining.has(folder)),
  };
}

/** The folder to show when the open one may have just been removed. */
export function survivingFolder(openFolder, removedFolders) {
  const removed = new Set(removedFolders || []);
  const parts = String(openFolder || '').split('/');
  while (parts.length > 1 && removed.has(parts.join('/'))) parts.pop();
  return parts.join('/');
}

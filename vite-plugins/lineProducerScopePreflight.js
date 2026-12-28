/**
 * After a Line Producer batch, Engine Content must not newly depend on Project Content.
 * Existing known exceptions stay; only violations introduced by the planned folders are blocked.
 */
import { createDependencyIndex } from '../src/assets/assetDependencies.js';
import { sameLineProducerRoot } from '../src/assets/lineProducerScan.js';
import { getActiveAssetsDir } from './assetRegistryCore.js';
import { scanAssetReferences } from './assetReferenceScan.js';

function violationKey(item) {
  return `${item.from}::${item.to}`;
}

function registryAfterMoves(registry, changes) {
  const byId = new Map((changes || []).map((change) => [change.id, change]));
  return {
    ...registry,
    assets: (registry?.assets || []).map((asset) => {
      const change = byId.get(asset.id);
      if (!change?.move) return asset;
      return {
        ...asset,
        folder: change.proposedFolder,
        path: change.nextPath || asset.path,
        name: change.proposedName || asset.name,
      };
    }),
  };
}

export function lineProducerRootMoves(plan) {
  return (plan?.changes || []).filter((change) => (
    change.move && !sameLineProducerRoot(change.currentFolder, change.proposedFolder)
  ));
}

export async function preflightLineProducerScope(plan, registry) {
  const moves = lineProducerRootMoves(plan);
  if (!moves.length) return [];
  const assetsDir = getActiveAssetsDir();
  const before = createDependencyIndex(await scanAssetReferences({ registry, assetsDir }));
  const after = createDependencyIndex(await scanAssetReferences({
    registry: registryAfterMoves(registry, moves),
    assetsDir,
  }));
  const known = new Set(before.scopeViolations().map(violationKey));
  const introduced = after.scopeViolations().filter((item) => !known.has(violationKey(item)));
  if (!introduced.length) return [];
  const first = introduced[0];
  return [{
    id: first.to,
    reason: `Engine Content would depend on Project Content (${first.fromName || first.from} → ${first.toName || first.to}).`,
  }];
}

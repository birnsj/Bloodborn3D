/**
 * After a folder move or rename, update the GPU caches: drop textures loaded from
 * the previous URL and re-key meshes and sky panoramas to the new one. Unrelated
 * entries stay loaded.
 */
import { invalidateTextureCacheMatching } from '../../runtime/materialFactory.js';
import { relocateMeshCache } from '../../runtime/meshLoader.js';
import { relocateEnvironmentMapCache } from '../../runtime/environmentMapCache.js';

export async function invalidateMovedAssetCaches(previousAssets, nextAssets) {
  const before = new Map((previousAssets || []).map((a) => [a.id, a]));
  const jobs = [];
  for (const asset of nextAssets || []) {
    const prev = before.get(asset.id);
    if (!prev?.path || !asset.path || prev.path === asset.path) continue;
    if (prev.kind === 'texture' || asset.kind === 'texture') {
      jobs.push(invalidateTextureCacheMatching(prev.path));
      jobs.push(relocateEnvironmentMapCache(prev.path, asset.path));
    }
    if (prev.kind === 'mesh' || asset.kind === 'mesh') {
      jobs.push(relocateMeshCache(prev.path, asset.path));
    }
  }
  await Promise.all(jobs);
}

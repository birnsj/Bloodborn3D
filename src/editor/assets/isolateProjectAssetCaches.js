/**
 * Drop the previous project's shared GPU and thumbnail caches on Create / Open Project.
 * Call only after the previous level has released its SceneView / preview borrowers.
 * Ordinary level switches keep the caches; see releaseSharedAssetCaches.
 */
import { releaseSharedAssetCaches } from '../../runtime/releaseSharedAssetCaches.js';
import { clearHdrThumbnailCache } from './hdrThumbnail.js';
import { clearFailedMeshThumbnails } from './meshThumbnailBake.js';

export async function isolateProjectAssetCaches() {
  clearFailedMeshThumbnails();
  clearHdrThumbnailCache();
  return releaseSharedAssetCaches();
}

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

/** Let React unmount asset previews after the selection is cleared. */
export function waitForAssetPreviewRelease() {
  return new Promise((resolve) => {
    const raf = globalThis.requestAnimationFrame;
    if (typeof raf !== 'function') {
      resolve();
      return;
    }
    raf(() => raf(() => resolve()));
  });
}

/**
 * Clear the asset selection and wait for preview unmount before the caller
 * replaces the level and disposes shared GPU caches.
 */
export async function releaseProjectPreviewBorrowers(clearSelection) {
  clearSelection?.();
  await waitForAssetPreviewRelease();
}

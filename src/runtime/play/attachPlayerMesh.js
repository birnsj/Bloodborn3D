import { cloneLoadedMesh } from '../meshLoader.js';
import { assetUrl } from '../materialFactory.js';
import { disposeObjectTree } from '../gpuResources.js';

/**
 * Meshy / common glTF A-pose assets face +Z. Play forward and Controllers boom
 * sit on −Z (third-person boom is +Z behind the body). Turn the mesh 180° so
 * the character faces the same way as movement / camera look.
 * @param {import('three').Object3D|null|undefined} root
 */
export function orientCharacterMeshForPlay(root) {
  if (!root) return;
  root.rotation.y = Math.PI;
}

/**
 * Load a Character's mesh asset and show it on the pawn's mesh slot (static pose, v0).
 * Fire-and-forget safe: a missing asset/URL leaves the collision wireframe as the body, and
 * `isCurrent` lets Stop / a new Play discard a load that finishes late.
 *
 * @param {import('./PlayerPawn.js').PlayerPawn} pawn
 * @param {string|null} meshAssetId
 * @param {{ getMeshUrl?: (id: string) => string|null }|null} resolver
 * @param {{ capsuleHeight?: number, isCurrent?: () => boolean }} [options]
 * @returns {Promise<boolean>} true when a mesh was attached
 */
export async function attachPlayerMesh(pawn, meshAssetId, resolver, {
  capsuleHeight = 160,
  isCurrent = () => true,
} = {}) {
  if (!pawn || !meshAssetId) return false;
  const path = resolver?.getMeshUrl?.(meshAssetId);
  if (!path) return false;
  let loaded = null;
  try {
    loaded = await cloneLoadedMesh(assetUrl(path) || path);
  } catch {
    return false;
  }
  if (!loaded?.root) return false;
  if (!isCurrent()) {
    // Instance-owned materials only; geometry is shared with the cache.
    disposeObjectTree(loaded.root);
    return false;
  }
  orientCharacterMeshForPlay(loaded.root);
  pawn.setCharacterMesh(loaded.root, capsuleHeight);
  return true;
}

/**
 * Characters may only reference skeletal (skinned / rigged) mesh assets.
 */

/**
 * @param {object|null|undefined} entry
 * @returns {boolean}
 */
export function isSkeletalMeshAsset(entry) {
  if (!entry || entry.kind !== 'mesh') return false;
  const meta = entry.meta && typeof entry.meta === 'object' ? entry.meta : {};
  if (meta.hasSkinned === true) return true;
  if (meta.meshyResource === 'rigging') return true;
  if (meta.provenance?.kind === 'meshy-rigging') return true;
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  if (tags.includes('rigged') || tags.includes('skinned')) return true;
  return false;
}

/**
 * Mesh picker options for Characters: skeletal only, plus the current
 * assignment if it is somehow non-skeletal (so the select stays valid).
 * @param {object[]} meshes
 * @param {string|null|undefined} currentMeshAssetId
 */
export function listSkeletalMeshChoices(meshes, currentMeshAssetId = null) {
  const list = Array.isArray(meshes) ? meshes : [];
  const skeletal = list.filter(isSkeletalMeshAsset);
  const currentId = currentMeshAssetId ? String(currentMeshAssetId) : null;
  if (!currentId || skeletal.some((m) => m.id === currentId)) return skeletal;
  const current = list.find((m) => m.id === currentId);
  return current ? [current, ...skeletal] : skeletal;
}

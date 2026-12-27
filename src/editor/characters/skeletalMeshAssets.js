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

/**
 * Character picker options: characters whose mesh is skeletal, plus the
 * currently selected character if it somehow points at a non-skeletal mesh.
 * @param {object[]} characters
 * @param {object[]} meshes
 * @param {string|null|undefined} currentCharacterId
 */
export function listSkeletalCharacterChoices(characters, meshes, currentCharacterId = null) {
  const list = Array.isArray(characters) ? characters : [];
  const meshList = Array.isArray(meshes) ? meshes : [];
  const byMeshId = new Map(meshList.map((m) => [m.id, m]));
  const skeletal = list.filter((c) => isSkeletalMeshAsset(byMeshId.get(c?.meshAssetId)));
  const currentId = currentCharacterId ? String(currentCharacterId) : null;
  if (!currentId || skeletal.some((c) => c.id === currentId)) return skeletal;
  const current = list.find((c) => c.id === currentId);
  return current ? [current, ...skeletal] : skeletal;
}

/**
 * Character to open for a skeletal mesh: mesh assignment first, then a name match.
 * @param {object[]} characters
 * @param {string|null|undefined} meshAssetId
 * @param {string|null|undefined} meshName
 * @returns {string|null}
 */
export function characterIdForMeshAsset(characters, meshAssetId, meshName = '') {
  const list = Array.isArray(characters) ? characters : [];
  const id = meshAssetId ? String(meshAssetId) : '';
  const matches = id ? list.filter((c) => c?.meshAssetId === id) : [];
  const name = String(meshName || '').trim().toLowerCase();
  if (matches.length) {
    const named = name
      ? matches.find((c) => String(c?.name || '').trim().toLowerCase() === name)
      : null;
    return (named || matches[0])?.id || null;
  }
  if (!name) return null;
  return list.find((c) => String(c?.name || '').trim().toLowerCase() === name)?.id || null;
}

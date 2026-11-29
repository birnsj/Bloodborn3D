/**
 * Prefab Asset Viewer preview helpers (engine-neutral — no Three.js).
 */

/**
 * First StaticMesh asset id in a prefab definition (actors list order).
 * @param {object|null} definition
 * @returns {string|null}
 */
export function firstPrefabMeshAssetId(definition) {
  const actors = Array.isArray(definition?.actors) ? definition.actors : [];
  for (const actor of actors) {
    for (const comp of actor?.components || []) {
      if (comp?.type === 'StaticMesh' && comp.assetId) return String(comp.assetId);
    }
  }
  return null;
}

/**
 * Preview path to show: own meta, else first mesh asset's thumb.
 * @param {object} entry registry prefab
 * @param {object|null} definition
 * @param {object|null} registry
 * @returns {string|null}
 */
export function resolvePrefabPreviewPath(entry, definition = null, registry = null) {
  if (entry?.meta?.previewPath) return entry.meta.previewPath;
  const meshId = firstPrefabMeshAssetId(definition);
  if (!meshId || !registry?.assets) return null;
  const mesh = registry.assets.find((a) => a.id === meshId && a.kind === 'mesh');
  return mesh?.meta?.previewPath || null;
}

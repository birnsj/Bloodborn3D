/**
 * Saved modular-piece prefabs the editor list reads on open.
 * Engine Content and Project Content both keep those prefabs in Modular Pieces.
 */

import { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT } from '../../assets/projectEngineContent.js';
import { fetchAssetRegistry, fetchPrefabDefinition } from '../../io/assetFileApi.js';

export const MODULAR_PIECE_FOLDERS = Object.freeze([
  `${ENGINE_CONTENT_ROOT}/Modular Pieces`,
  `${PROJECT_CONTENT_ROOT}/Modular Pieces`,
]);

export function isModularPieceFolder(folder) {
  return MODULAR_PIECE_FOLDERS.includes(folder);
}

export function modularPieceAssets(registry) {
  return (registry?.assets || []).filter((asset) => (
    asset?.kind === 'prefab' && isModularPieceFolder(asset.folder)
  ));
}

/** Turn one saved prefab into a list-row partial, or null when it is not a modular piece. */
export function partialFromPrefab(definition, folder) {
  if (!definition?.id || !isModularPieceFolder(folder)) return null;
  const actor = (definition.actors || []).find((item) => (
    (item?.components || []).some((component) => component?.type === 'ModularPiece')
  ));
  const component = actor?.components?.find((item) => item?.type === 'ModularPiece');
  if (!component) return null;
  return {
    id: definition.id,
    shape: component.shape,
    params: component.params,
    autoName: component.naming?.auto !== false,
    name: String(definition.name || actor.name || ''),
    color: component.color,
    grid: component.grid,
    exports: [{ prefabId: definition.id, folder }],
  };
}

export async function loadExistingModularPieces({
  fetchRegistry = fetchAssetRegistry,
  fetchPrefab = fetchPrefabDefinition,
} = {}) {
  const registry = await fetchRegistry();
  const assets = modularPieceAssets(registry);
  const loaded = await Promise.all(assets.map(async (asset) => {
    try {
      const partial = partialFromPrefab(await fetchPrefab(asset.id), asset.folder);
      return partial ? { partial } : { failed: asset.name || asset.id };
    } catch {
      return { failed: asset.name || asset.id };
    }
  }));
  return {
    partials: loaded.filter((item) => item.partial).map((item) => item.partial),
    failed: loaded.filter((item) => item.failed).map((item) => item.failed),
  };
}

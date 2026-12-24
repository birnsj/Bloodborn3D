/**
 * Reopen Generate PBR Maps from the maps already assigned on the material.
 * Rebuild from the base color only after a generator control changes.
 */

import { loadImageDataFromUrl } from './pbrGeneration.js';

/** Current PBR texture ids on a material definition. Height is the bump map. */
export function currentPbrMapIds(material) {
  return {
    normalMapId: material?.normalMapId ? String(material.normalMapId) : null,
    roughnessMapId: material?.roughnessMapId ? String(material.roughnessMapId) : null,
    heightMapId: material?.bumpMapId
      ? String(material.bumpMapId)
      : (material?.displacementMapId ? String(material.displacementMapId) : null),
    aoMapId: material?.aoMapId ? String(material.aoMapId) : null,
  };
}

/** True when the material already has the normal and roughness maps the generator writes. */
export function materialHasCurrentPbrMaps(material) {
  const ids = currentPbrMapIds(material);
  return Boolean(ids.normalMapId && ids.roughnessMapId);
}

/**
 * Load the material’s current PBR maps as a generator draft.
 * @param {object} material
 * @param {(id: string) => string|null|undefined} getTextureUrl
 * @param {(url: string) => Promise<ImageData>} [loadImage]
 */
export async function loadCurrentPbrMaps(material, getTextureUrl, loadImage = loadImageDataFromUrl) {
  if (!materialHasCurrentPbrMaps(material)) return null;
  if (typeof getTextureUrl !== 'function') {
    throw new Error('Missing texture URL resolver');
  }
  const ids = currentPbrMapIds(material);
  const loadId = async (id) => {
    if (!id) return null;
    const url = getTextureUrl(id);
    if (!url) throw new Error(`Missing texture URL for ${id}`);
    return loadImage(url);
  };
  const [normal, roughness, heightMap, ao] = await Promise.all([
    loadId(ids.normalMapId),
    loadId(ids.roughnessMapId),
    loadId(ids.heightMapId),
    loadId(ids.aoMapId),
  ]);
  return {
    normal,
    roughness,
    heightMap,
    ao,
    width: normal.width,
    height: normal.height,
    ms: 0,
    fromSaved: true,
  };
}

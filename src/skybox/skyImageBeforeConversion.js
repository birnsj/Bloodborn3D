/**
 * Finds the PNG/JPG a sky image was made from, so Sky Works can show the picture
 * before Crop to 2:1 or Convert to HDR. Walks `meta.derivedFrom`. An HDR with no
 * linked LDR source has nothing to show.
 */

import { isLdrSkyImagePath } from './skyImage.js';

function textureById(assets, id) {
  if (!id) return null;
  return (assets || []).find((asset) => asset?.id === id && asset.kind === 'texture') || null;
}

function isLdrTexture(asset) {
  return Boolean(asset && isLdrSkyImagePath(asset.path || asset.originalName || asset.name || ''));
}

/**
 * @param {object[]|null|undefined} assets registry assets
 * @param {string|null|undefined} imageAssetId current sky image id
 * @returns {object|null} the earliest linked LDR texture, or the current image when it is already LDR
 */
export function skyImageBeforeConversion(assets, imageAssetId) {
  const current = textureById(assets, imageAssetId);
  if (!current) return null;

  let node = current;
  let ldr = isLdrTexture(current) ? current : null;
  const seen = new Set();

  while (node?.meta?.derivedFrom && !seen.has(node.id)) {
    seen.add(node.id);
    const parent = textureById(assets, node.meta.derivedFrom);
    if (!parent) break;
    node = parent;
    if (isLdrTexture(parent)) ldr = parent;
  }

  return ldr;
}

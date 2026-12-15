import { openCanvas } from './canvasFiles.js';

export function canOpenInCanvas(asset) {
  const kind = asset?.kind || asset?.type;
  return kind === 'canvas' && Boolean(asset?.id);
}

/**
 * Open a saved canvas asset in the Canvas dock panel (Level dock).
 * `openCanvasWindow` should open/focus the panel (useOpenCanvas).
 */
export async function openAssetInCanvas(asset, { openCanvasWindow } = {}) {
  if (!canOpenInCanvas(asset)) return false;
  if (typeof openCanvasWindow === 'function') {
    await openCanvasWindow(asset.id);
    return true;
  }
  return openCanvas(asset.id);
}

/**
 * Send images to the Canvas whiteboard from Project Art, Content Browser, or OpenArt.
 */
import { ensureDefaultCanvas } from './canvasFiles.js';
import {
  addArtImageCard,
  addTextureImageCard,
  addUrlImageCard,
  viewCenterWorld,
} from './canvasActions.js';
import { getCanvasEditorState } from './canvasStore.js';
import { isEditableImageName } from '../imageEdit/imageEditRecipe.js';
import { SEND_TO_WHITEBOARD_LABEL } from './canvasMenuLabels.js';

export { SEND_TO_WHITEBOARD_LABEL };

async function ensureBoardOpen({ registry, refreshRegistry, setWorkspace }) {
  if (!getCanvasEditorState().ui.canvasAssetId) {
    await ensureDefaultCanvas({ registry, refreshRegistry });
  }
  if (typeof setWorkspace === 'function') {
    await setWorkspace('canvas');
  }
}

/**
 * Drop Project Art items onto the open (or Default) whiteboard.
 * @returns {{ ok: boolean, count: number, message?: string }}
 */
export async function sendArtItemsToWhiteboard(items = [], {
  registry,
  refreshRegistry,
  setWorkspace,
} = {}) {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  if (!list.length) return { ok: false, count: 0, message: 'No images to send.' };
  await ensureBoardOpen({ registry, refreshRegistry, setWorkspace });
  const origin = viewCenterWorld();
  let count = 0;
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    await addArtImageCard({
      artItemId: item.id,
      artPath: item.relativePath || '',
      title: item.title || '',
      worldX: origin.x + i * 28,
      worldY: origin.y + i * 28,
    });
    count += 1;
  }
  return {
    ok: count > 0,
    count,
    message: count === 1 ? 'Sent to Whiteboard' : `Sent ${count} images to Whiteboard`,
  };
}

/** Drop a Content Browser texture onto the whiteboard. */
export async function sendTextureToWhiteboard(asset, {
  registry,
  refreshRegistry,
  setWorkspace,
} = {}) {
  if (!asset || (asset.kind || asset.type) !== 'texture') {
    return { ok: false, count: 0, message: 'That is not a texture.' };
  }
  const fileName = String(asset.path || asset.originalName || asset.name || '');
  if (!isEditableImageName(fileName)) {
    return { ok: false, count: 0, message: 'That texture cannot be shown on the whiteboard.' };
  }
  await ensureBoardOpen({ registry, refreshRegistry, setWorkspace });
  const origin = viewCenterWorld();
  await addTextureImageCard({
    textureAssetId: asset.id,
    title: asset.name || '',
    worldX: origin.x,
    worldY: origin.y,
    registry,
  });
  return { ok: true, count: 1, message: 'Sent to Whiteboard' };
}

/** Drop an OpenArt (or other) preview URL onto the whiteboard. */
export async function sendUrlImageToWhiteboard({
  sourceUrl,
  title = 'OpenArt result',
  registry,
  refreshRegistry,
  setWorkspace,
} = {}) {
  if (!sourceUrl) return { ok: false, count: 0, message: 'No image to send.' };
  await ensureBoardOpen({ registry, refreshRegistry, setWorkspace });
  const origin = viewCenterWorld();
  await addUrlImageCard({
    sourceUrl,
    title,
    worldX: origin.x,
    worldY: origin.y,
  });
  return { ok: true, count: 1, message: 'Sent to Whiteboard' };
}

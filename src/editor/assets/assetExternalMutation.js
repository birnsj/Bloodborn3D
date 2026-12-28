/**
 * Keep unsaved asset-editor drafts from being overwritten by a Content Browser
 * rename or move. Clean editors pick up the new display name; unrelated editors
 * are left alone.
 */
import { allowAssetChanges } from '../persistence/assetCloseGuard.js';
import { getMaterialEditorAssetId } from '../materials/materialEditorSession.js';
import { getTextureEditorAssetId } from './textureEditorSession.js';
import { getPrefabEditorAssetId } from '../prefabs/prefabEditorSession.js';
import { getParticleEditorAssetId } from '../particles/particleEditorSession.js';
import { getSkyboxEditorAssetId } from '../skybox/skyboxEditorSession.js';
import { getLensflareEditorAssetId } from '../lensflare/lensflareEditorSession.js';
import { getImageEditState } from '../imageEdit/imageEditStore.js';
import { canvasDoc, getCanvasEditorState } from '../canvas/canvasStore.js';
import { getVideoEditorState, sequenceDoc } from '../videoEditor/videoEditorStore.js';
import { setCanvasName } from '../../core/canvasDoc.js';
import { setSequenceProps } from '../../core/videoSequenceEdit.js';
import { isDescendantFolderPath } from '../../assets/contentFolders.js';

const EDITORS = [
  { guardId: 'materialEditor', getAssetId: getMaterialEditorAssetId },
  { guardId: 'textureEditor', getAssetId: getTextureEditorAssetId },
  { guardId: 'prefabEditor', getAssetId: getPrefabEditorAssetId },
  { guardId: 'particleEditor', getAssetId: getParticleEditorAssetId },
  { guardId: 'skyboxEditor', getAssetId: getSkyboxEditorAssetId },
  { guardId: 'lensflareEditor', getAssetId: getLensflareEditorAssetId },
  { guardId: 'imageEditor', getAssetId: () => getImageEditState()?.source?.assetId || null },
  { guardId: 'canvas', getAssetId: () => getCanvasEditorState()?.ui?.canvasAssetId || null },
  { guardId: 'videoEditor', getAssetId: () => getVideoEditorState()?.ui?.timelineAssetId || null },
];

const renameListeners = new Set();

export function subscribeExternalAssetRename(fn) {
  renameListeners.add(fn);
  return () => renameListeners.delete(fn);
}

export function openEditorsForAssets(assetIds) {
  const wanted = new Set((assetIds || []).filter(Boolean));
  if (!wanted.size) return [];
  return EDITORS.filter((editor) => wanted.has(editor.getAssetId()));
}

/**
 * Ask dirty editors that currently show one of these assets. Clean matching
 * editors continue; editors showing other assets are not prompted.
 * @returns {Promise<boolean>}
 */
export async function allowExternalAssetMutation(assetIds) {
  return allowAssetChanges(openEditorsForAssets(assetIds).map((editor) => editor.guardId));
}

export function assetIdsAffectedByFolderOp(registry, op) {
  if (!op?.type) return [];
  if (op.type === 'move-asset') return op.assetId ? [String(op.assetId)] : [];
  if (op.type !== 'rename' && op.type !== 'move' && op.type !== 'delete') return [];
  const folder = String(op.path || '');
  if (!folder) return [];
  return (registry?.assets || [])
    .filter((asset) => {
      const f = String(asset.folder || '');
      return f === folder || isDescendantFolderPath(f, folder);
    })
    .map((asset) => asset.id);
}

function adoptCanvasName(assetId, name) {
  const { ui, dirty } = getCanvasEditorState();
  if (ui.canvasAssetId !== assetId || dirty) return;
  const next = setCanvasName(canvasDoc.canvas, name);
  canvasDoc.replaceWithoutHistory(next, { dirty: false });
  canvasDoc.savedCanvas = canvasDoc.canvas;
}

function adoptTimelineName(assetId, name) {
  const { ui, dirty } = getVideoEditorState();
  if (ui.timelineAssetId !== assetId || dirty) return;
  const next = setSequenceProps(sequenceDoc.sequence, { name });
  sequenceDoc.sequence = next;
  sequenceDoc.savedSequence = next;
  sequenceDoc.touch(false);
}

/** After a successful display rename, clean open editors adopt the new name. */
export function adoptExternalAssetRename(assetId, name) {
  if (!assetId || !name) return;
  adoptCanvasName(assetId, name);
  adoptTimelineName(assetId, name);
  for (const fn of renameListeners) {
    try { fn(assetId, name); } catch { /* ignore */ }
  }
}

export function cancelledAssetMutationError(action = 'Change') {
  const err = new Error(`${action} cancelled to keep unsaved editor changes`);
  err.code = 'CANCELLED';
  return err;
}

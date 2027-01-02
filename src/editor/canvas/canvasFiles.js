import { listByKind } from '../../assets/AssetRegistry.js';
import { normalizeSettings, normalizeView, setCanvasName } from '../../core/canvasDoc.js';
import {
  deleteCanvasAsset,
  loadCanvasAsset,
  saveCanvasToProject,
} from '../../io/canvasClient.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import {
  canvasDoc,
  getCanvasEditorState,
  resetCanvasEditorUi,
  setCanvasEditorUi,
  setCanvasMessage,
} from './canvasStore.js';

export const DEFAULT_CANVAS_NAME = 'Default';

const stateNow = () => getCanvasEditorState();

let ensurePromise = null;

function canvasForSave() {
  const { canvas, ui } = stateNow();
  return {
    ...canvas,
    view: normalizeView(ui.view),
    settings: normalizeSettings({ ...(canvas.settings || {}), tool: ui.tool }),
  };
}

/** Unsaved changes would be lost by New/Load: ask first. */
export function confirmDiscard() {
  if (!stateNow().dirty) return true;
  return window.confirm('This canvas has unsaved changes. Discard them?');
}

function resetUiForNewCanvas(patch = {}) {
  resetCanvasEditorUi(patch);
}

export function newCanvas() {
  if (!confirmDiscard()) return false;
  canvasDoc.reset();
  resetUiForNewCanvas({
    view: normalizeView(canvasDoc.canvas.view),
    tool: normalizeSettings(canvasDoc.canvas.settings).tool,
  });
  return true;
}

/**
 * On first visit: open an existing Default canvas, else the first saved canvas,
 * else create and save a new Default board.
 */
export async function ensureDefaultCanvas({ registry, refreshRegistry } = {}) {
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    const { ui } = stateNow();
    if (ui.canvasAssetId) return ui.canvasAssetId;
    const canvases = listByKind(registry, 'canvas');
    const preferred = canvases.find((c) => String(c.name).trim().toLowerCase() === 'default')
      || canvases[0]
      || null;
    if (preferred) {
      const ok = await openCanvas(preferred.id, { force: true });
      return ok ? preferred.id : null;
    }
    canvasDoc.reset({ name: DEFAULT_CANVAS_NAME });
    resetUiForNewCanvas({
      view: normalizeView(canvasDoc.canvas.view),
      tool: normalizeSettings(canvasDoc.canvas.settings).tool,
    });
    const asset = await saveCanvas({ refreshRegistry });
    return asset?.id || null;
  })().finally(() => {
    ensurePromise = null;
  });
  return ensurePromise;
}

/** Save to the project: updates the open canvas asset, or creates a new one. */
export async function saveCanvas({ refreshRegistry } = {}) {
  const { ui } = stateNow();
  try {
    const result = await saveCanvasToProject({ assetId: ui.canvasAssetId, canvas: canvasForSave() });
    canvasDoc.markSaved();
    setCanvasEditorUi({ canvasAssetId: result.asset.id, message: null });
    await refreshRegistry?.();
    return result.asset;
  } catch (err) {
    setCanvasMessage(`Could not save the canvas: ${err.message}`);
    return null;
  }
}

registerSaveAllModule({
  id: 'canvas',
  label: 'Canvas',
  isDirty: () => canvasDoc.dirty,
  save: async () => {
    if (!(await saveCanvas())) throw new Error('not saved');
  },
});

/** Save As: always create a new asset (optionally rename first). */
export async function saveCanvasAs({ name, refreshRegistry } = {}) {
  const nextName = typeof name === 'string' && name.trim() ? name.trim() : null;
  if (nextName) {
    canvasDoc.apply('Rename', (doc) => setCanvasName(doc, nextName));
  }
  try {
    const result = await saveCanvasToProject({ assetId: null, canvas: canvasForSave() });
    canvasDoc.markSaved();
    setCanvasEditorUi({ canvasAssetId: result.asset.id, message: null });
    await refreshRegistry?.();
    return result.asset;
  } catch (err) {
    setCanvasMessage(`Could not save the canvas: ${err.message}`);
    return null;
  }
}

/** Load a saved canvas asset by id. */
export async function openCanvas(assetId, { force = false } = {}) {
  if (!force && !confirmDiscard()) return false;
  try {
    const result = await loadCanvasAsset(assetId);
    canvasDoc.load(result.canvas);
    resetUiForNewCanvas({
      canvasAssetId: result.asset.id,
      view: normalizeView(result.canvas.view),
      tool: normalizeSettings(result.canvas.settings).tool,
    });
    return true;
  } catch (err) {
    setCanvasMessage(`Could not load the canvas: ${err.message}`);
    return false;
  }
}

export async function removeCanvasAsset(assetId, { refreshRegistry } = {}) {
  const { ui } = stateNow();
  try {
    await deleteCanvasAsset(assetId);
    if (ui.canvasAssetId === assetId) {
      canvasDoc.reset();
      resetUiForNewCanvas();
    }
    await refreshRegistry?.();
    return true;
  } catch (err) {
    setCanvasMessage(`Could not delete the canvas: ${err.message}`);
    return false;
  }
}

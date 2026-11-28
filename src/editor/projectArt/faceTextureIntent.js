/**
 * Session-only intent: Generate Texture for a specific brush face.
 * Survives workspace switches; cleared on Play, apply, or cancel.
 */
import { requestEditorWorkspace } from '../layout/editorWorkspaceBridge.js';
import {
  getProjectArtFloatState,
  setProjectArtFloatOpenedHandler,
} from './projectArtFloatStore.js';
import { sendRegionToGeneration } from './generationHandoff.js';
import { getPromptTemplate } from './promptTemplates.js';
import { getAiAssetsUiState } from '../aiAssets/aiAssetsUiStore.js';

const LISTENERS = new Set();

/** @type {{ actorId: string, surfaceId: string } | null} */
let intent = null;

/** @type {((materialId: string, target: { actorId: string, surfaceId: string }) => boolean) | null} */
let assignHandler = null;

function emit() {
  for (const listener of LISTENERS) {
    try { listener(intent); } catch { /* ignore */ }
  }
}

export function getFaceTextureIntent() {
  return intent;
}

export function subscribeFaceTextureIntent(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function setFaceTextureIntent(next) {
  const actorId = String(next?.actorId || '').trim();
  const surfaceId = String(next?.surfaceId || '').trim();
  if (!actorId || !surfaceId) {
    intent = null;
    emit();
    return intent;
  }
  intent = { actorId, surfaceId };
  emit();
  return intent;
}

export function clearFaceTextureIntent() {
  if (!intent) return null;
  intent = null;
  emit();
  return null;
}

/**
 * Register from EditorContext so OpenArt Accept can assign without importing React.
 * Handler should return true when assignment succeeded.
 */
export function setFaceTextureAssignHandler(fn) {
  assignHandler = typeof fn === 'function' ? fn : null;
}

/**
 * Create-material Accept path: assign imported material to the pending face.
 * Clears intent on success.
 */
export function applyFaceTextureMaterial(materialId) {
  const target = intent;
  const id = String(materialId || '').trim();
  if (!target || !id || !assignHandler) {
    return { ok: false, reason: !target ? 'no-intent' : (!id ? 'no-material' : 'no-handler') };
  }
  let ok = false;
  try {
    ok = Boolean(assignHandler(id, target));
  } catch {
    return { ok: false, reason: 'assign-failed', intent: target };
  }
  if (!ok) return { ok: false, reason: 'assign-failed', intent: target };
  clearFaceTextureIntent();
  return { ok: true, intent: target, materialId: id };
}

/**
 * Face RMB → Generate Texture…. Stores intent, then Level (float ready) or Project Art (pick art).
 */
export function beginFaceGenerateTexture({ actorId, surfaceId } = {}) {
  const next = setFaceTextureIntent({ actorId, surfaceId });
  if (!next) return { ok: false, needsArtPick: false, reason: 'no-face' };

  const float = getProjectArtFloatState();
  if (float.visible && float.item) {
    requestEditorWorkspace('level');
    return { ok: true, needsArtPick: false };
  }
  requestEditorWorkspace('projectArt');
  return { ok: true, needsArtPick: true };
}

/**
 * After a Project Art float opens with an image while face intent is armed → Level.
 */
export function maybeReturnToLevelForFaceTexture() {
  if (!intent) return false;
  const float = getProjectArtFloatState();
  if (!float.visible || !float.item) return false;
  requestEditorWorkspace('level');
  return true;
}

/**
 * Float Generate Texture: crop region → Wall Texture handoff → open AI Assets (OpenArt).
 * Face intent stays armed until Accept to Face / cancel / Play.
 */
export async function generateFaceTextureFromRegion({
  item,
  region,
  templateId = null,
  folderPath = '',
} = {}) {
  if (!intent) {
    const err = new Error('No face texture intent — right-click a face → Generate Texture… first');
    err.code = 'NO_FACE_INTENT';
    throw err;
  }
  if (!item || !region) {
    const err = new Error('Select a region on the preview before generating');
    err.code = 'NO_REGION';
    throw err;
  }

  const selectedTemplateId = getAiAssetsUiState().selectedPromptTemplateId;
  const tid = [templateId, selectedTemplateId, 'wall_texture']
    .find((id) => id && getPromptTemplate(id));

  const res = await sendRegionToGeneration({
    item,
    region,
    templateId: tid,
    folderPath: folderPath || '',
  });

  // sendRegionToGeneration already switches to AI Assets; ensure OpenArt is front.
  requestEditorWorkspace('ai');

  return {
    ...res,
    faceIntent: { ...intent },
    message: res?.message
      ? `${res.message} — Estimate for face ${intent.surfaceId}`
      : `Region staged for face ${intent.surfaceId} — Estimate in OpenArt`,
  };
}

export function __testResetFaceTextureIntent() {
  intent = null;
  assignHandler = null;
  for (const listener of LISTENERS) {
    try { listener(intent); } catch { /* ignore */ }
  }
}

// When Project Art float opens with an image while face intent is armed → Level.
setProjectArtFloatOpenedHandler(() => {
  maybeReturnToLevelForFaceTexture();
});

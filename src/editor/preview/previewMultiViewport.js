/**
 * Thin multi-pane glue for Characters / Animation / Skybox previews.
 * Reuses Level viewportPrefs + viewportCameras + paneScissor — not SceneView.
 */

import {
  applyPanePose,
  createPaneCamera,
  readPanePose,
  resetPaneCameraView,
  updateOrthoFrustum,
  updatePerspectiveAspect,
} from '../viewport/viewportCameras.js';
import { paneScissorFromDomRect } from '../viewport/paneScissor.js';
import {
  clampViewportPrefs,
  computePaneRects,
  loadViewportPrefs,
  normalizeCameraMode,
  paneCountForLayout,
  saveViewportPrefs,
} from '../viewport/viewportPrefs.js';

export const PREVIEW_VIEWPORT_STORAGE = Object.freeze({
  characters: 'bloodbound.editor.previewViewport.characters.v1',
  animation: 'bloodbound.editor.previewViewport.animation.v1',
  skybox: 'bloodbound.editor.previewViewport.skybox.v1',
});

export function loadPreviewViewportPrefs(storageKey) {
  return clampViewportPrefs(loadViewportPrefs(storageKey));
}

export function savePreviewViewportPrefs(prefs, storageKey) {
  const next = clampViewportPrefs(prefs);
  saveViewportPrefs(next, storageKey);
  return next;
}

/**
 * Ensure a THREE camera exists per pane id; recreate when cameraMode kind changes
 * (perspective ↔ ortho). Applies stored pose and projection for the rect.
 * @returns {Map<string, import('three').Camera>}
 */
export function syncPreviewPaneCameras(cameraMap, prefs, width, height) {
  const map = cameraMap || new Map();
  const count = paneCountForLayout(prefs?.layoutMode);
  const panes = (prefs?.panes || []).slice(0, count);
  const rects = computePaneRects(prefs, width || 1, height || 1);
  const rectById = new Map(rects.map((r) => [r.paneId, r]));
  const keep = new Set(panes.map((p) => p.id));

  for (const id of [...map.keys()]) {
    if (!keep.has(id)) map.delete(id);
  }

  for (const pane of panes) {
    const mode = normalizeCameraMode(pane.cameraMode);
    const wantOrtho = mode !== 'perspective';
    let cam = map.get(pane.id);
    const wrongKind = cam && (
      (wantOrtho && !cam.isOrthographicCamera)
      || (!wantOrtho && !cam.isPerspectiveCamera)
    );
    if (!cam || wrongKind) {
      cam = createPaneCamera(mode, 1);
      map.set(pane.id, cam);
      applyPanePose(cam, pane);
    } else {
      applyPanePose(cam, pane);
    }
    const rect = rectById.get(pane.id);
    const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1;
    if (cam.isPerspectiveCamera) updatePerspectiveAspect(cam, aspect);
    else updateOrthoFrustum(cam, pane.frustumSize || cam.userData.frustumSize || 12, aspect);
  }
  return map;
}

/** Active pane camera, or first pane, or null. */
export function getPreviewActiveCamera(cameraMap, prefs) {
  if (!cameraMap?.size) return null;
  const id = prefs?.activePaneId;
  if (id && cameraMap.has(id)) return cameraMap.get(id);
  const first = prefs?.panes?.[0]?.id;
  return (first && cameraMap.get(first)) || cameraMap.values().next().value || null;
}

/**
 * Write OrbitControls / live camera pose back into prefs for the active pane.
 */
export function captureActivePreviewPanePose(prefs, camera, orbitTarget = null) {
  if (!prefs || !camera) return prefs;
  const id = prefs.activePaneId;
  const panes = (prefs.panes || []).map((p) => {
    if (p.id !== id) return p;
    const next = { ...p };
    readPanePose(camera, next, orbitTarget);
    return next;
  });
  return { ...prefs, panes };
}

export function resetPreviewPaneCamera(prefs, paneId) {
  const panes = (prefs.panes || []).map((p) => (
    p.id === paneId ? resetPaneCameraView(p) : p
  ));
  return clampViewportPrefs({ ...prefs, panes, activePaneId: paneId || prefs.activePaneId });
}

/**
 * Scissor multi-pass render (Level-style, no fog/PP/display modes).
 * @param {import('three').WebGLRenderer} renderer
 * @param {import('three').Scene} scene
 * @param {object} prefs
 * @param {Map<string, import('three').Camera>} cameraMap
 * @param {number} width css px
 * @param {number} height css px
 */
export function renderPreviewMultiViewport(renderer, scene, prefs, cameraMap, width, height) {
  if (!renderer || !scene || !cameraMap?.size) return;
  const w = Math.max(1, Math.round(width || 1));
  const h = Math.max(1, Math.round(height || 1));
  const rects = computePaneRects(prefs, w, h);
  const count = paneCountForLayout(prefs?.layoutMode);
  const prevScissor = renderer.getScissorTest();
  const prevAutoClear = renderer.autoClear;

  renderer.setScissorTest(true);
  renderer.autoClear = true;

  try {
    for (const rect of rects) {
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      const paneIndex = (prefs.panes || []).findIndex((p) => p.id === rect.paneId);
      if (paneIndex < 0 || paneIndex >= count) continue;
      const cam = cameraMap.get(rect.paneId);
      if (!cam) continue;
      const aspect = rect.width / Math.max(1, rect.height);
      if (cam.isPerspectiveCamera) updatePerspectiveAspect(cam, aspect);
      else {
        const pane = prefs.panes[paneIndex];
        updateOrthoFrustum(cam, pane?.frustumSize || cam.userData.frustumSize || 12, aspect);
      }
      const scissor = paneScissorFromDomRect(rect, h);
      renderer.setViewport(scissor.x, scissor.y, scissor.width, scissor.height);
      renderer.setScissor(scissor.x, scissor.y, scissor.width, scissor.height);
      renderer.render(scene, cam);
    }
  } finally {
    renderer.setScissorTest(prevScissor);
    renderer.autoClear = prevAutoClear;
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
  }
}

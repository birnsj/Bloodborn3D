/**
 * Thin multi-pane glue for Characters / Animation / Skybox previews.
 * Reuses Level viewportPrefs + viewportCameras + paneScissor — not SceneView.
 */

import {
  applyPanePose,
  createPaneCamera,
  gridPlaneForCameraMode,
  readPanePose,
  updateOrthoFrustum,
  updatePerspectiveAspect,
} from '../viewport/viewportCameras.js';
import { paneScissorFromDomRect } from '../viewport/paneScissor.js';
import * as THREE from 'three';
import {
  clampViewportPrefs,
  computePaneRects,
  isOrthographicMode,
  loadViewportPrefs,
  normalizeCameraMode,
  paneCountForLayout,
  resolvePaneShowGrid,
  saveViewportPrefs,
} from '../viewport/viewportPrefs.js';
import { applyDisplayMode, restoreDisplayMode } from '../../runtime/viewport/viewportDisplay.js';
import { applyGridPlane } from '../../runtime/previewGrid.js';

/** Solid backdrop for ortho panes — matches Characters / Animation / Meshy (HDRI is black in ortho). */
export const PREVIEW_ORTHO_BACKDROP = 0x141820;
const orthoBackdropColor = new THREE.Color(PREVIEW_ORTHO_BACKDROP);

export const PREVIEW_VIEWPORT_STORAGE = Object.freeze({
  characters: 'bloodbound.editor.previewViewport.characters.v1',
  animation: 'bloodbound.editor.previewViewport.animation.v1',
  skybox: 'bloodbound.editor.previewViewport.skybox.v1',
  /** Edit sky scene Preview — meter SceneView; not shared with Skybox look Preview. */
  skyScene: 'bloodbound.editor.previewViewport.skyScene.v2',
  /** Prefab Editor owned map — same meter SceneView as the sky scene. */
  prefab: 'bloodbound.editor.previewViewport.prefab.v1',
  meshy: 'bloodbound.editor.previewViewport.meshy.v1',
  tripo: 'bloodbound.editor.previewViewport.tripo.v1',
  tripoStudio: 'bloodbound.editor.previewViewport.tripoStudio.v1',
  particles: 'bloodbound.editor.previewViewport.particles.v1',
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
 * Stored pane rects per prefs object (prefs are replaced, never mutated, so identity is a
 * safe key). Camera movement produces a new prefs object; an idle camera reuses the rects.
 */
const rectCache = new WeakMap();

function cachedPaneRects(prefs, width, height) {
  const hit = rectCache.get(prefs);
  if (hit && hit.width === width && hit.height === height) return hit.rects;
  const rects = computePaneRects(prefs, width, height);
  rectCache.set(prefs, { width, height, rects });
  return rects;
}

const POSE_STAMP = 'previewPaneStamp';

const sameVec = (a, b) => Array.isArray(a) && Array.isArray(b)
  && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** True when `pane` still holds the pose this camera was last given or last reported. */
function paneMatchesStamp(cam, pane) {
  const s = cam.userData[POSE_STAMP];
  return Boolean(s)
    && s.mode === normalizeCameraMode(pane.cameraMode)
    && s.frustumSize === (pane.frustumSize || 0)
    && sameVec(s.position, pane.position)
    && sameVec(s.target, pane.target);
}

function stampPane(cam, pane) {
  cam.userData[POSE_STAMP] = {
    mode: normalizeCameraMode(pane.cameraMode),
    frustumSize: pane.frustumSize || 0,
    position: pane.position,
    target: pane.target,
  };
}

/**
 * Projection only (aspect). Ortho uses the camera's own base frustum, like the Level view:
 * `pane.frustumSize` is the zoom-adjusted size and must not be re-applied while OrbitControls
 * owns `camera.zoom`.
 */
function updatePaneProjection(cam, aspect) {
  if (cam.isPerspectiveCamera) updatePerspectiveAspect(cam, aspect);
  else updateOrthoFrustum(cam, cam.userData.frustumSize || 12, aspect);
}

/**
 * Ensure a THREE camera exists per pane id; recreate when cameraMode kind changes
 * (perspective ↔ ortho).
 *
 * A stored pose is applied to a camera only when it is created or when the stored pose
 * differs from what the camera last reported (Reset, camera-mode dropdown, prefs reload).
 * It is NOT re-applied every frame: pointer handlers (Ctrl-orbit, LMB+RMB elevate) move the
 * live camera between frames and the stored pose lags by one frame, so re-applying it would
 * silently undo those moves. This mirrors `SceneView.ensurePaneCamera`.
 *
 * @param {(paneId: string, pane: object, camera: import('three').Camera) => void} [onPoseApplied]
 * @returns {Map<string, import('three').Camera>}
 */
export function syncPreviewPaneCameras(cameraMap, prefs, width, height, onPoseApplied = null) {
  const map = cameraMap || new Map();
  const count = paneCountForLayout(prefs?.layoutMode);
  const panes = (prefs?.panes || []).slice(0, count);
  const rects = cachedPaneRects(prefs, width || 1, height || 1);

  for (const id of [...map.keys()]) {
    if (!panes.some((p) => p.id === id)) map.delete(id);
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
    }
    if (!paneMatchesStamp(cam, pane)) {
      applyPanePose(cam, pane);
      stampPane(cam, pane);
      onPoseApplied?.(pane.id, pane, cam);
    }
    const rect = rects.find((r) => r.paneId === pane.id);
    updatePaneProjection(cam, rect && rect.height > 0 ? rect.width / rect.height : 1);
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
 * WebGL bottom-left scissor for the active pane (CSS px). Used to park the
 * ViewHelper in that pane's corner instead of the whole canvas.
 * @returns {{ x: number, y: number, width: number, height: number }|null}
 */
export function getPreviewActivePaneScissor(prefs, width, height) {
  if (!prefs) return null;
  const w = Math.max(1, Math.round(width || 1));
  const h = Math.max(1, Math.round(height || 1));
  const rects = cachedPaneRects(prefs, w, h);
  const id = prefs.activePaneId;
  const rect = (id && rects.find((r) => r.paneId === id)) || rects[0];
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return paneScissorFromDomRect(rect, h);
}

/**
 * Write OrbitControls / live camera pose back into prefs for the active pane.
 */
export function captureActivePreviewPanePose(prefs, camera, orbitTarget = null) {
  if (!prefs || !camera) return prefs;
  const id = prefs.activePaneId;
  const index = (prefs.panes || []).findIndex((p) => p.id === id);
  if (index < 0) return prefs;
  const next = readPanePose(camera, { ...prefs.panes[index] }, orbitTarget);
  // Stamp the camera with what it just reported so the next sync sees no external change.
  stampPane(camera, next);
  const prev = prefs.panes[index];
  if (sameVec(prev.position, next.position) && sameVec(prev.target, next.target)
    && (prev.frustumSize || 0) === (next.frustumSize || 0)) {
    return prefs; // idle camera: keep identity (no garbage, rect cache stays warm)
  }
  const panes = prefs.panes.slice();
  panes[index] = next;
  return { ...prefs, panes };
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
  const rects = cachedPaneRects(prefs, w, h);
  const count = paneCountForLayout(prefs?.layoutMode);
  const prevScissor = renderer.getScissorTest();
  const prevAutoClear = renderer.autoClear;
  // Same Lit / Unlit / Wireframe pass as Level (all cams default to Lit/mesh).
  const lights = [];
  let previewGrid = null;
  if (typeof scene.traverse === 'function') {
    scene.traverse((obj) => {
      if (obj.isLight) lights.push(obj);
      if (obj.userData?.bbPreviewGrid) previewGrid = obj;
    });
  }
  const gridWasVisible = previewGrid ? previewGrid.visible : null;
  const authoredBackground = scene.background;
  const authoredBgIntensity = scene.backgroundIntensity;
  const authoredBgBlurriness = scene.backgroundBlurriness;
  renderer.setScissorTest(true);
  renderer.autoClear = true;

  try {
    for (const rect of rects) {
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      const paneIndex = (prefs.panes || []).findIndex((p) => p.id === rect.paneId);
      if (paneIndex < 0 || paneIndex >= count) continue;
      const pane = prefs.panes[paneIndex];
      const cam = cameraMap.get(rect.paneId);
      if (!cam) continue;
      updatePaneProjection(cam, rect.width / Math.max(1, rect.height));
      const scissor = paneScissorFromDomRect(rect, h);
      renderer.setViewport(scissor.x, scissor.y, scissor.width, scissor.height);
      renderer.setScissor(scissor.x, scissor.y, scissor.width, scissor.height);
      // Match Level: construction grid follows the ortho plane for this pane.
      if (previewGrid) {
        const wantGrid = resolvePaneShowGrid(pane) && gridWasVisible !== false;
        previewGrid.visible = wantGrid;
        if (wantGrid) applyGridPlane(previewGrid, gridPlaneForCameraMode(pane.cameraMode));
      }
      // Equirect / HDRI backgrounds draw black under OrthographicCamera — use the same
      // solid preview backdrop as Characters / Animation / Meshy for ortho panes.
      const ortho = isOrthographicMode(pane?.cameraMode) || Boolean(cam?.isOrthographicCamera);
      if (ortho) {
        scene.background = orthoBackdropColor;
        scene.backgroundIntensity = 1;
        scene.backgroundBlurriness = 0;
      } else {
        scene.background = authoredBackground;
        scene.backgroundIntensity = authoredBgIntensity;
        scene.backgroundBlurriness = authoredBgBlurriness;
      }
      const displayState = typeof scene.traverse === 'function'
        ? applyDisplayMode(scene, lights, pane?.displayMode || 'lit')
        : null;
      const hiddenClouds = [];
      if (ortho && typeof scene.traverse === 'function') {
        scene.traverse((obj) => {
          if (obj.userData?.skyClouds && obj.visible) {
            obj.visible = false;
            hiddenClouds.push(obj);
          }
        });
      }
      try {
        renderer.render(scene, cam);
      } finally {
        restoreDisplayMode(displayState);
        for (const obj of hiddenClouds) obj.visible = true;
      }
    }
  } finally {
    scene.background = authoredBackground;
    scene.backgroundIntensity = authoredBgIntensity;
    scene.backgroundBlurriness = authoredBgBlurriness;
    if (previewGrid && gridWasVisible != null) previewGrid.visible = gridWasVisible;
    renderer.setScissorTest(prevScissor);
    renderer.autoClear = prevAutoClear;
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
  }
}

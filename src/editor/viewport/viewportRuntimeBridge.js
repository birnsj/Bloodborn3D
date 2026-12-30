import {
  clampViewportPrefs,
  computePaneRects,
  isOrthographicMode,
  normalizeCameraMode,
  orthoPlaneAxes,
  paneIdAtPoint,
  pointerToPaneNdc,
} from './viewportPrefs.js';
import {
  focusCameraOnBox,
  ISOMETRIC_POLAR_ANGLE,
  readPanePose,
  snapOffsetToIsometric,
} from './viewportCameras.js';
import {
  applyOrbitDampingFromFloatiness,
  liveCameraOrbitFloatiness,
  viewportColorsFromSettings,
} from '../editorSettingsPrefs.js';
import * as THREE from 'three';

/** Push editor color + subtract-fill opacity + light-icon size into the live runtime. */
export function applyEditorViewportLook(runtime, settings) {
  if (!runtime) return;
  runtime.setViewportColors?.(viewportColorsFromSettings(settings));
  // Helper / volume / bounds visibility is per pane (Show menu). Keep size and opacity global.
  runtime.setSubtractDisplay?.({
    opacity: settings?.subtractVolumeOpacity ?? 0.14,
  });
  runtime.setLightIconSize?.(settings?.lightIconSize);
  // Construction grid visibility is per viewport pane (Show → Grid), not a global setting.
  runtime.setGridVisible?.(true);
  runtime.setGridExtent?.(settings?.gridExtentEditorUnits);
  runtime.setSelectionHighlightOpacity?.(settings?.selectionOpacity ?? 0.5);
  runtime.setGameViewHide?.(settings?.gameViewHide);
}

/**
 * Bind OrbitControls to the active pane camera.
 * Camera Damping comes from the shared editor setting (0 stops with the mouse).
 * Do not touch controls.state / internal deltas here — this runs on pane/settings
 * sync and must not abort an in-progress drag.
 *
 * @param {{ snapIsometric?: boolean }} [opts] When false, skip isometric elevation
 *   snap (used when preserving a live orbit after Game View / Grid toggles).
 */
export function configureOrbitForPane(controls, pane, settings = null, opts = {}) {
  if (!controls || !pane) return;
  const mode = normalizeCameraMode(pane.cameraMode);

  // Ortho / isometric: pan + zoom only (no free rotate — keeps Top/Front/Right locked).
  // Perspective: RMB is freelook (Viewport); Ctrl+move orbits without a mouse button.
  // Middle-mouse measures (Viewport); Shift+MMB pans; wheel zooms.
  const perspective = mode === 'perspective';
  controls.enableRotate = perspective;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.screenSpacePanning = true;
  applyOrbitDampingFromFloatiness(
    controls,
    settings?.cameraOrbitFloatiness ?? liveCameraOrbitFloatiness(),
  );
  controls.mouseButtons = {
    LEFT: -1,
    MIDDLE: -1,
    // Ortho: RMB pans. Perspective: freelook owns RMB (−1).
    RIGHT: perspective ? -1 : THREE.MOUSE.PAN,
  };

  if (mode === 'isometric') {
    // Keep true-isometric elevation if the camera was nudged; rotate stays disabled.
    controls.minPolarAngle = ISOMETRIC_POLAR_ANGLE;
    controls.maxPolarAngle = ISOMETRIC_POLAR_ANGLE;
    if (opts.snapIsometric !== false) {
      const cam = controls.object;
      if (cam?.isOrthographicCamera) {
        cam.up.set(0, 1, 0);
        const offset = snapOffsetToIsometric(cam.position.clone().sub(controls.target));
        cam.position.copy(controls.target).add(offset);
        cam.lookAt(controls.target);
        cam.updateMatrixWorld(true);
      }
    }
  } else {
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
  }

  if (settings) {
    if (settings.cameraOrbitSpeed != null) controls.rotateSpeed = settings.cameraOrbitSpeed;
    if (settings.cameraOrbitZoomSpeed != null) controls.zoomSpeed = settings.cameraOrbitZoomSpeed;
    if (settings.cameraOrbitPanSpeed != null) controls.panSpeed = settings.cameraOrbitPanSpeed;
  }
}

/**
 * Build GameRuntime viewport pane descriptors from prefs + shell size.
 */
export function buildViewportPanes(prefs, width, height, sceneView) {
  const p = clampViewportPrefs(prefs);
  const rects = computePaneRects(p, width, height);
  const byId = new Map(p.panes.map((pane) => [pane.id, pane]));
  return rects.map((rect) => {
    const pane = byId.get(rect.paneId);
    return {
      paneId: rect.paneId,
      rect,
      cameraMode: pane?.cameraMode || 'perspective',
      displayMode: pane?.displayMode || 'lit',
      showFog: pane?.showFog,
      showMist: pane?.showMist,
      showPostProcessing: pane?.showPostProcessing,
      showLensflare: pane?.showLensflare,
      showGrid: pane?.showGrid,
      gameView: pane?.gameView,
      showLights: pane?.showLights,
      showPlayerStart: pane?.showPlayerStart,
      showCharacters: pane?.showCharacters,
      showParticles: pane?.showParticles,
      showEnvironmentHandles: pane?.showEnvironmentHandles,
      showFolders: pane?.showFolders,
      showSubtractFill: pane?.showSubtractFill,
      showSubtractEdges: pane?.showSubtractEdges,
      showCollision: pane?.showCollision,
      showSelectionBounds: pane?.showSelectionBounds,
      paneState: pane || null,
    };
  }).map((desc) => {
    if (sceneView) {
      sceneView.ensurePaneCamera(desc.paneId, desc.cameraMode, desc.paneState);
      sceneView.updatePaneCameraProjection(
        sceneView.getPaneCamera(desc.paneId),
        desc.rect,
      );
    }
    return desc;
  });
}

export function resolvePointerInPanes(prefs, width, height, clientX, clientY, shellRect) {
  // shellRect is post-CSS-transform (visual px). Pane layout uses layout CSS px
  // (clientWidth/Height). Map visual → layout when UI scale ≠ 100%.
  const visualW = Math.max(1, shellRect?.width || width);
  const visualH = Math.max(1, shellRect?.height || height);
  const localX = ((clientX - (shellRect?.left || 0)) * width) / visualW;
  const localY = ((clientY - (shellRect?.top || 0)) * height) / visualH;
  const paneId = paneIdAtPoint(prefs, width, height, localX, localY);
  const rects = computePaneRects(prefs, width, height);
  const rect = rects.find((r) => r.paneId === paneId) || rects[0];
  const ndc = pointerToPaneNdc(rect, localX, localY);
  return {
    paneId,
    rect,
    localX,
    localY,
    nx: ndc?.x ?? 0,
    ny: ndc?.y ?? 0,
  };
}

/**
 * Bind the active pane camera to OrbitControls.
 * By default, keep the live orbit look-at when the camera object is unchanged
 * (Game View / Grid / Fog toggles must not snap from a stale pane.target).
 * Pass `applyPose: true` after bookmarks, view reset, or intentional pose loads.
 */
export function syncActivePaneCamera(sceneView, prefs, orbitControls = null, options = {}) {
  const p = clampViewportPrefs(prefs);
  const pane = p.panes.find((x) => x.id === p.activePaneId) || p.panes[0];
  if (!pane || !sceneView) return null;
  const prevObject = orbitControls?.object || null;
  const cam = sceneView.setActivePaneCamera(pane.id, pane.cameraMode, pane);
  if (orbitControls) {
    const cameraChanged = prevObject !== cam;
    orbitControls.object = cam;
    // While free-flying, leave live target/mouse bindings alone — orbit update
    // would snap the camera around a stale pivot and fight freelook.
    if (options.flying) {
      return cam;
    }
    const applyPose = options.applyPose === true || cameraChanged;
    if (applyPose) {
      if (pane.target) {
        orbitControls.target.set(pane.target[0], pane.target[1], pane.target[2]);
      } else if (Array.isArray(pane.position) && cam) {
        // Fall back: keep looking along the camera's current forward.
        const dir = new THREE.Vector3();
        cam.getWorldDirection(dir);
        const dist = cam.isOrthographicCamera
          ? (cam.userData.frustumSize || 12)
          : Math.max(1, cam.position.length() * 0.35);
        orbitControls.target.copy(cam.position).addScaledVector(dir, dist);
      }
    }
    configureOrbitForPane(orbitControls, pane, options.settings || null, {
      snapIsometric: applyPose,
    });
    if (applyPose) {
      orbitControls.update();
    }
  }
  return cam;
}

/** Persist live camera poses from SceneView cameras back into prefs panes. */
export function capturePanePoses(prefs, sceneView, orbitTarget = null) {
  const p = clampViewportPrefs(prefs);
  const panes = p.panes.map((pane) => {
    const cam = sceneView?.getPaneCamera?.(pane.id);
    if (!cam) return pane;
    const next = { ...pane };
    const target = pane.id === p.activePaneId && orbitTarget
      ? orbitTarget
      : null;
    readPanePose(cam, next, target);
    return next;
  });
  return { ...p, panes };
}

export function focusPaneOnSelection(sceneView, prefs, paneId, selectedActorIds, orbitControls) {
  const p = clampViewportPrefs(prefs);
  const pane = p.panes.find((x) => x.id === paneId) || p.panes[0];
  if (!pane || !sceneView) return p;
  const cam = sceneView.ensurePaneCamera(pane.id, pane.cameraMode, pane);
  const box = new THREE.Box3();
  let has = false;
  for (const id of selectedActorIds || []) {
    const entry = sceneView._actorMeshes?.get(id);
    if (!entry?.group) continue;
    box.expandByObject(entry.group);
    has = true;
  }
  if (!has || box.isEmpty()) return p;
  const framed = focusCameraOnBox(cam, box);
  const nextPane = { ...pane };
  nextPane.position = [cam.position.x, cam.position.y, cam.position.z];
  nextPane.target = [framed.target.x, framed.target.y, framed.target.z];
  if (framed.frustumSize != null) nextPane.frustumSize = framed.frustumSize;
  if (orbitControls && p.activePaneId === pane.id) {
    orbitControls.object = cam;
    orbitControls.target.copy(framed.target);
    orbitControls.update();
  }
  return {
    ...p,
    panes: p.panes.map((x) => (x.id === pane.id ? nextPane : x)),
  };
}

/**
 * Reject Move gizmo axes that leave the orthographic view plane.
 * Do not use for Scale / face-resize / Rotate — those keep full 3-axis handles in ortho.
 */
export function filterGizmoAxisForOrtho(cameraMode, axis) {
  if (!isOrthographicMode(cameraMode)) return axis;
  if (axis === 'normal' || axis === 'xyz') return axis;
  const allowed = orthoPlaneAxes(cameraMode);
  return allowed.includes(axis) ? axis : null;
}

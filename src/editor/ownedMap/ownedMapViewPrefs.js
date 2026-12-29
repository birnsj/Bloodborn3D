/**
 * Camera framing and open layout for an owned-map viewport (SceneView meters).
 * It opens as one perspective pane; the layout chips still switch to the other viewports.
 */
import { normalizeCameraMode } from '../../runtime/viewport/viewportPrefs.js';
import { orientPaneToCameraMode } from '../viewport/viewportCameras.js';

/** Inflated leftover from the mistaken editor-unit framing (camera ~km away). */
const INFLATED_CAMERA_DIST_M = 200;
const INFLATED_FRUSTUM = 100;

/**
 * Level-scale home pose (meters) for an owned-map viewport.
 */
export function ownedMapHomePose(cameraMode) {
  const mode = normalizeCameraMode(cameraMode);
  const frustumSize = 12;
  const targetY = 1.5;
  if (mode === 'perspective') {
    return {
      position: [6, 5, 8],
      target: [0, targetY, 0],
      frustumSize,
    };
  }
  const dirs = {
    isometric: [1, 1, 1],
    top: [0, 1, 0],
    bottom: [0, -1, 0],
    front: [0, 0, 1],
    back: [0, 0, -1],
    left: [-1, 0, 0],
    right: [1, 0, 0],
  };
  const dir = dirs[mode] || dirs.isometric;
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const target = (mode === 'isometric' || mode === 'top' || mode === 'bottom')
    ? [0, 0, 0]
    : [0, targetY, 0];
  const dist = 20;
  return {
    position: [
      target[0] + (dir[0] / len) * dist,
      target[1] + (dir[1] / len) * dist,
      target[2] + (dir[2] / len) * dist,
    ],
    target,
    frustumSize,
  };
}

/**
 * True when a stored pane is still on the ×100 editor-unit framing
 * (camera thousands of units away). Level-meter homes must stay put.
 */
export function isInflatedOwnedMapPane(pane) {
  if (!pane) return true;
  const frustum = Number(pane.frustumSize) || 0;
  if (frustum >= INFLATED_FRUSTUM) return true;
  const p = pane.position;
  if (!Array.isArray(p) || p.length < 3) return true;
  const dist = Math.hypot(p[0], p[1], p[2]);
  return dist >= INFLATED_CAMERA_DIST_M;
}

/**
 * Re-home inflated editor-unit framing to meter scale
 * (idempotent when already framed).
 * @returns {object} prefs (same reference when unchanged)
 */
export function ensureOwnedMapFraming(prefs) {
  if (!prefs?.panes?.length) return prefs;
  if (!prefs.panes.some((pane) => isInflatedOwnedMapPane(pane))) return prefs;
  return {
    ...prefs,
    panes: prefs.panes.map((pane) => {
      if (!isInflatedOwnedMapPane(pane)) return pane;
      const home = ownedMapHomePose(pane.cameraMode);
      return {
        ...pane,
        position: [...home.position],
        target: [...home.target],
        frustumSize: home.frustumSize,
      };
    }),
  };
}

/**
 * @param {object|null|undefined} prefs
 * @param {{ meterFraming?: boolean }} [options]
 * @returns {object|null|undefined} prefs (same reference when already open)
 */
export function ownedMapOpenPrefs(prefs, { meterFraming = true } = {}) {
  if (!prefs?.panes?.length) return prefs;
  const first = prefs.panes[0];
  const needsPerspective = first.cameraMode !== 'perspective';
  const needsSingle = prefs.layoutMode !== 'single'
    || Boolean(prefs.maximizedPaneId)
    || Boolean(prefs.activePaneId && prefs.activePaneId !== first.id);
  if (!needsPerspective && !needsSingle) return prefs;

  let pane0 = first;
  if (needsPerspective) {
    pane0 = orientPaneToCameraMode(first, 'perspective');
    if (meterFraming) {
      const home = ownedMapHomePose('perspective');
      pane0 = {
        ...pane0,
        position: [...home.position],
        target: [...home.target],
        frustumSize: home.frustumSize,
      };
    }
  }

  return {
    ...prefs,
    layoutMode: 'single',
    maximizedPaneId: null,
    maximizeRestore: null,
    activePaneId: pane0.id,
    panes: prefs.panes.map((pane, index) => (index === 0 ? pane0 : pane)),
  };
}

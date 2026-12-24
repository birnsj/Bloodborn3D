/**
 * Visual FX preview cameras sit close to the effect. The shared Level home
 * ([6, 5, 8] looking at y = 1.5, ortho frustum 12) leaves a particle as a speck.
 * Layout, selection, and Maximize still use the shared pane prefs.
 */
import {
  homePoseForCameraMode,
  isFactoryPerspectiveHomePose,
  normalizeCameraMode,
} from '../../runtime/viewport/viewportPrefs.js';

const PARTICLE_TARGET = Object.freeze([0, 0.45, 0]);
const PARTICLE_PERSPECTIVE = Object.freeze([1.8, 1.2, 2.6]);
const PARTICLE_FRUSTUM = 3.2;
const PARTICLE_ORTHO_DISTANCE = 4;

const ORTHO_DIR = Object.freeze({
  isometric: [1, 1, 1],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
});

function sameVec(a, b) {
  return Array.isArray(a) && Array.isArray(b)
    && a.length >= 3 && b.length >= 3
    && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

/** Close home pose for one Visual FX pane camera mode. */
export function particlePreviewHomePose(cameraMode) {
  const mode = normalizeCameraMode(cameraMode);
  if (mode === 'perspective') {
    return {
      position: [...PARTICLE_PERSPECTIVE],
      target: [...PARTICLE_TARGET],
      frustumSize: PARTICLE_FRUSTUM,
    };
  }
  const dir = ORTHO_DIR[mode] || ORTHO_DIR.isometric;
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  return {
    position: [
      PARTICLE_TARGET[0] + (dir[0] / len) * PARTICLE_ORTHO_DISTANCE,
      PARTICLE_TARGET[1] + (dir[1] / len) * PARTICLE_ORTHO_DISTANCE,
      PARTICLE_TARGET[2] + (dir[2] / len) * PARTICLE_ORTHO_DISTANCE,
    ],
    target: [...PARTICLE_TARGET],
    frustumSize: PARTICLE_FRUSTUM,
  };
}

/** True when this pane still has the shared Level / Characters home. */
export function paneUsesLevelPreviewHome(pane) {
  if (!pane) return false;
  if (isFactoryPerspectiveHomePose(pane)) return true;
  const mode = normalizeCameraMode(pane.cameraMode);
  if (mode === 'perspective') return false;
  const home = homePoseForCameraMode(mode);
  return sameVec(pane.position, home.position)
    && sameVec(pane.target, home.target)
    && (pane.frustumSize || 0) === home.frustumSize;
}

/** Reset one Visual FX pane to the close particle home for its camera mode. */
export function resetParticlePreviewPane(pane) {
  if (!pane) return pane;
  const home = particlePreviewHomePose(pane.cameraMode);
  return {
    ...pane,
    cameraMode: normalizeCameraMode(pane.cameraMode),
    position: [...home.position],
    target: [...home.target],
    frustumSize: home.frustumSize,
  };
}

/**
 * Replace untouched Level homes with the particle preview homes.
 * A pane the user already moved stays put.
 */
export function withParticlePreviewHomes(prefs) {
  if (!prefs?.panes?.length) return prefs;
  let changed = false;
  const panes = prefs.panes.map((pane) => {
    if (!paneUsesLevelPreviewHome(pane)) return pane;
    changed = true;
    return resetParticlePreviewPane(pane);
  });
  return changed ? { ...prefs, panes } : prefs;
}

/**
 * Editor-only look helpers for the live sky-scene Preview:
 * mirror + matte spheres (same role as SkyboxPreviewCanvas) and a wireframe
 * sky dome so the authored sky stays visible as a placement reference.
 *
 * SceneView / Three.js run in meters (authored JSON is editor units;
 * actors convert with `toMeters`). Helper sizes are meters — do not
 * multiply by 100 or the sky pops when the first mesh syncs.
 */
import * as THREE from 'three';
import { normalizeCameraMode } from '../../runtime/viewport/viewportPrefs.js';

/** Meters — matches Skybox look Preview sphere size / spacing. */
export const SKY_SCENE_LOOK_SPHERE_RADIUS_M = 0.7;
export const SKY_SCENE_LOOK_SPHERE_GAP_M = 0.85;

/** Meters — sky volume reference; must stay inside the preview camera far plane. */
export const SKY_SCENE_WIRE_DOME_RADIUS_M = 80;

/** Meters — perspective / ortho clip far for sky-scene Preview cameras. */
export const SKY_SCENE_PREVIEW_CAMERA_FAR_M = 250;
/**
 * Sky-scene Preview camera far is 250 m, and the cloud sphere is 800 m.
 * Scale it so the clouds sit outside the 80 m wire dome and inside the far plane.
 */
export const SKY_SCENE_PREVIEW_CLOUD_SCALE = 0.2;

/** Inflated leftover from the mistaken editor-unit framing (camera ~km away). */
const INFLATED_CAMERA_DIST_M = 200;
const INFLATED_FRUSTUM = 100;

/**
 * Level-scale home pose (meters) so the wire dome reads as sky before any mesh.
 */
export function skyScenePreviewHomePose(cameraMode) {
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
export function isInflatedSkyScenePane(pane) {
  if (!pane) return true;
  const frustum = Number(pane.frustumSize) || 0;
  if (frustum >= INFLATED_FRUSTUM) return true;
  const p = pane.position;
  if (!Array.isArray(p) || p.length < 3) return true;
  const dist = Math.hypot(p[0], p[1], p[2]);
  return dist >= INFLATED_CAMERA_DIST_M;
}

/**
 * Re-home inflated editor-unit framing to meter sky-scene scale
 * (idempotent when already framed).
 * @returns {object} prefs (same reference when unchanged)
 */
export function ensureSkySceneViewportFraming(prefs) {
  if (!prefs?.panes?.length) return prefs;
  if (!prefs.panes.some((pane) => isInflatedSkyScenePane(pane))) return prefs;
  return {
    ...prefs,
    panes: prefs.panes.map((pane) => {
      if (!isInflatedSkyScenePane(pane)) return pane;
      const home = skyScenePreviewHomePose(pane.cameraMode);
      return {
        ...pane,
        position: [...home.position],
        target: [...home.target],
        frustumSize: home.frustumSize,
      };
    }),
  };
}

/** Widen far so the 80 m wire dome is not clipped. */
export function applySkyScenePreviewClipPlanes(camera) {
  if (!camera) return;
  const far = SKY_SCENE_PREVIEW_CAMERA_FAR_M;
  const near = Math.min(camera.near || 0.05, 0.05);
  if (camera.far === far && camera.near === near) return;
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix?.();
}

/**
 * @returns {{
 *   root: THREE.Group,
 *   mirror: THREE.Mesh,
 *   matte: THREE.Mesh,
 *   skyWire: THREE.Mesh,
 *   dispose: () => void,
 * }}
 */
export function createSkyScenePreviewLookHelpers() {
  const disposables = [];
  const own = (obj) => {
    disposables.push(obj);
    return obj;
  };

  const radius = SKY_SCENE_LOOK_SPHERE_RADIUS_M;
  const gap = SKY_SCENE_LOOK_SPHERE_GAP_M;
  const domeR = SKY_SCENE_WIRE_DOME_RADIUS_M;

  const root = new THREE.Group();
  root.name = 'bb-sky-scene-look-helpers';
  root.userData.editorOnly = true;
  root.userData.bbSkySceneLookHelpers = true;

  const markHelper = (obj) => {
    obj.userData.editorOnly = true;
    obj.userData.pickable = false;
    obj.userData.placementIgnore = true;
    obj.userData.bbSkySceneLookHelpers = true;
    return obj;
  };

  const mirror = markHelper(new THREE.Mesh(
    own(new THREE.SphereGeometry(radius, 48, 24)),
    own(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04 })),
  ));
  mirror.name = 'bb-sky-look-mirror';
  mirror.position.set(-gap, radius * 0.15, 0);

  const matte = markHelper(new THREE.Mesh(
    own(new THREE.SphereGeometry(radius, 48, 24)),
    own(new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0, roughness: 0.85 })),
  ));
  matte.name = 'bb-sky-look-matte';
  matte.position.set(gap, radius * 0.15, 0);

  const skyWire = markHelper(new THREE.Mesh(
    own(new THREE.SphereGeometry(domeR, 32, 16)),
    own(new THREE.MeshBasicMaterial({
      color: 0x7aa0c4,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      toneMapped: false,
    })),
  ));
  skyWire.name = 'bb-sky-wire-dome';
  skyWire.renderOrder = -1;

  root.add(mirror, matte, skyWire);

  return {
    root,
    mirror,
    matte,
    skyWire,
    dispose() {
      root.removeFromParent();
      for (const d of disposables) d.dispose?.();
      disposables.length = 0;
    },
  };
}

/** Attach helpers under a SceneView scene (idempotent if already parented). */
export function attachSkyScenePreviewLookHelpers(scene, helpers) {
  if (!scene || !helpers?.root) return;
  if (helpers.root.parent !== scene) scene.add(helpers.root);
}

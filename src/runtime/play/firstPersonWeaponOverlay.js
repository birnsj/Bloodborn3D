/**
 * Draw first-person weapon visuals after the world/composer pass.
 * World depth is cleared so level geometry cannot cut through the weapon.
 * Weapon materials keep depth testing, so weapon parts still occlude each other.
 */
import { FIRST_PERSON_WEAPON_LAYER, WEAPON_HOLD_NAME } from './equippedWeaponVisuals.js';

function restoreList(items, restore) {
  for (const item of items) restore(item);
}

/**
 * @param {{
 *   renderer: import('three').WebGLRenderer,
 *   scene: import('three').Scene,
 *   camera: import('three').Camera,
 *   toneMapping?: number|null,
 *   toneMappingExposure?: number|null,
 *   gizmoRoot?: import('three').Object3D|null,
 * }} opts
 * @returns {boolean} true when a weapon overlay was drawn
 */
export function drawFirstPersonWeaponOverlay({
  renderer,
  scene,
  camera,
  toneMapping = null,
  toneMappingExposure = null,
  gizmoRoot = null,
} = {}) {
  if (!renderer || !scene || !camera || camera.isOrthographicCamera) return false;
  const hold = camera.getObjectByName?.(WEAPON_HOLD_NAME);
  if (!hold || hold.visible === false) return false;

  const prevAutoClear = renderer.autoClear;
  const prevToneMapping = renderer.toneMapping;
  const prevExposure = renderer.toneMappingExposure;
  const prevBackground = scene.background;
  const prevCameraMask = camera.layers.mask;
  const shadowMap = renderer.shadowMap;
  const prevShadowAuto = shadowMap?.autoUpdate;
  const prevShadowNeeds = shadowMap?.needsUpdate;
  const lightMasks = [];

  scene.traverse((obj) => {
    if (!obj.isLight) return;
    lightMasks.push([obj, obj.layers.mask]);
    obj.layers.enable(FIRST_PERSON_WEAPON_LAYER);
  });

  try {
    if (Number.isFinite(toneMapping)) renderer.toneMapping = toneMapping;
    if (Number.isFinite(toneMappingExposure)) renderer.toneMappingExposure = toneMappingExposure;
    renderer.autoClear = false;
    scene.background = null;
    if (shadowMap) {
      shadowMap.autoUpdate = false;
      shadowMap.needsUpdate = false;
    }
    camera.layers.set(FIRST_PERSON_WEAPON_LAYER);
    renderer.clearDepth();
    renderer.render(scene, camera);

    if (gizmoRoot?.visible) {
      camera.layers.mask = prevCameraMask;
      const hidden = [];
      for (const child of scene.children) {
        if (child === gizmoRoot || child.isLight || child.isCamera) continue;
        if (!child.visible) continue;
        child.visible = false;
        hidden.push(child);
      }
      try {
        renderer.render(scene, camera);
      } finally {
        restoreList(hidden, (child) => {
          child.visible = true;
        });
      }
    }
    return true;
  } finally {
    camera.layers.mask = prevCameraMask;
    scene.background = prevBackground;
    for (const [light, mask] of lightMasks) light.layers.mask = mask;
    if (shadowMap) {
      shadowMap.autoUpdate = prevShadowAuto;
      shadowMap.needsUpdate = prevShadowNeeds;
    }
    renderer.toneMapping = prevToneMapping;
    renderer.toneMappingExposure = prevExposure;
    renderer.autoClear = prevAutoClear;
  }
}

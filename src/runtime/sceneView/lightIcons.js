/**
 * 2D editor icon for each light: a bulb sprite at the light's position, tinted by the light colour.
 * Walls and other solid geometry in front of a light hide its icon (depth-tested).
 * Editor-only (skipped by display modes, never part of Play). Its size is set every frame for the
 * camera drawing it, so it stays the same on screen (see sizeLightIcons, called by viewportRendering).
 */
import * as THREE from 'three';
import { screenPxToWorld } from './screenSize.js';

export const LIGHT_ICON_SIZE_PX = 28;
const _iconCenter = new THREE.Vector3();
const _iconParentScale = new THREE.Vector3();

// Shared by every light: undefined = not built yet, null = no 2D canvas (tests / no DOM).
let iconTexture;

function getLightIconTexture() {
  if (iconTexture !== undefined) return iconTexture;
  iconTexture = null;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  // Dark disc, then black outline, then white bulb. SpriteMaterial.color multiplies the whole texture,
  // so the white becomes the light colour and the black stays black. The disc keeps the icon readable
  // over the bright lens-flare glow (a plain white bulb disappeared into it).
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();
  const bulb = (fill, grow) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(32, 26, 15 + grow, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(23 - grow, 38 - grow / 2, 18 + grow * 2, 6 + grow);
    ctx.fillRect(26 - grow / 2, 46, 12 + grow, 5 + grow / 2);
  };
  bulb('#000000', 4);
  bulb('#ffffff', 0);
  iconTexture = new THREE.CanvasTexture(canvas);
  return iconTexture;
}

/** Bulb sprite for one light gizmo, or null when no canvas is available. */
export function createLightIconSprite(color) {
  const map = getLightIconTexture();
  if (!map) return null;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    // Depth-tested so walls and floors hide an icon that sits behind them. It never writes depth,
    // so it cannot hide anything itself.
    depthTest: true,
    depthWrite: false,
  }));
  // Drawn after the lens-flare glow, which otherwise washes the bulb out to white.
  sprite.renderOrder = 1000;
  sprite.userData.bbLightIcon = true;
  sprite.userData.editorOnly = true;
  return sprite;
}

/** Re-size every light icon under `root` so it covers `sizePx` on screen for this camera. */
export function sizeLightIcons(root, camera, sizePx = LIGHT_ICON_SIZE_PX) {
  if (!root || !camera) return;
  root.traverse((obj) => {
    if (!obj.userData.bbLightIcon || !obj.parent) return;
    obj.getWorldPosition(_iconCenter);
    const worldSize = screenPxToWorld(camera, _iconCenter, sizePx);
    _iconParentScale.setFromMatrixScale(obj.parent.matrixWorld);
    obj.scale.setScalar(worldSize / (_iconParentScale.x || 1));
    obj.updateMatrixWorld();
  });
}

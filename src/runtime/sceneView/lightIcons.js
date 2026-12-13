/**
 * 2D editor icons for lights: a bulb sprite by default, or a starburst when the light
 * has a lensflare. Tint follows the light colour. Walls and other solid geometry in
 * front hide the icon (depth-tested). Editor-only (skipped by display modes, never part
 * of Play). Size is set every frame for the camera drawing it (see sizeLightIcons).
 */
import * as THREE from 'three';
import { screenPxToWorld } from './screenSize.js';

export const LIGHT_ICON_SIZE_PX = 28;
const _iconCenter = new THREE.Vector3();
const _iconParentScale = new THREE.Vector3();

// Shared textures: undefined = not built yet, null = no 2D canvas (tests / no DOM).
let bulbTexture;
let flareTexture;

function makeIconTexture(draw, { darkDisc = true } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  // Bulb icons keep a dark disc so they stay readable over bright areas. Lensflare
  // icons skip it — a Normal-blended black plate on top of the glow reads as a cut-out.
  if (darkDisc) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  draw(ctx);
  return new THREE.CanvasTexture(canvas);
}

function getBulbIconTexture() {
  if (bulbTexture !== undefined) return bulbTexture;
  bulbTexture = makeIconTexture((ctx) => {
    // SpriteMaterial.color multiplies the texture: white becomes the light colour.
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
  });
  return bulbTexture;
}

function getFlareIconTexture() {
  if (flareTexture !== undefined) return flareTexture;
  flareTexture = makeIconTexture((ctx) => {
    const burst = (fill, grow) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill;
      ctx.lineCap = 'round';
      // Long cross rays + shorter diagonals — reads as a flare, not a bulb.
      const rays = [
        [32, 8 - grow, 32, 56 + grow],
        [8 - grow, 32, 56 + grow, 32],
        [14 - grow, 14 - grow, 50 + grow, 50 + grow],
        [50 + grow, 14 - grow, 14 - grow, 50 + grow],
      ];
      ctx.lineWidth = 5 + grow * 2;
      for (const [x0, y0, x1, y1] of rays) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(32, 32, 10 + grow, 0, Math.PI * 2);
      ctx.fill();
    };
    // Outline then fill so the star stays readable without a black disc plate.
    burst('#000000', 3);
    burst('#ffffff', 0);
  }, { darkDisc: false });
  return flareTexture;
}

function createIconSprite(map, color, kind) {
  if (!map) return null;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map,
    color,
    transparent: true,
    // Depth-tested so walls and floors hide an icon that sits behind them. It never
    // writes depth, so it cannot hide anything itself.
    depthTest: true,
    depthWrite: false,
  }));
  // Drawn after the lens-flare glow, which otherwise washes the glyph out to white.
  sprite.renderOrder = 1000;
  sprite.userData.bbLightIcon = true;
  sprite.userData.bbLightIconKind = kind;
  sprite.userData.editorOnly = true;
  return sprite;
}

/** Bulb sprite for one light gizmo, or null when no canvas is available. */
export function createLightIconSprite(color) {
  return createIconSprite(getBulbIconTexture(), color, 'bulb');
}

/** Starburst sprite for a light with lensflare enabled. */
export function createLensflareIconSprite(color) {
  return createIconSprite(getFlareIconTexture(), color, 'lensflare');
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

/**
 * Sky Box presets for the material and Meshy previews.
 *
 * TEMPORARY stand-in: each sky is a flat background colour plus a lighting
 * set. The original HDR/environment skies were lost with the working tree and
 * should be restored (same ids, same `applyPreviewSky` signature) later.
 */
import * as THREE from 'three';

// Shape of a preset: background colour and the lights that go with it.
// `keyDirection` is the direction the key light comes FROM (before rotation).
const PRESETS = {
  day: {
    background: 0x9fc4e6,
    lighting: { keyColor: 0xfff4e0, keyIntensity: 2.2, keyDirection: [0.6, 0.8, 0.4], fillIntensity: 0.5, rimIntensity: 0.3, ambientColor: 0xbfd8f0, ambientIntensity: 0.4 },
  },
  overcast: {
    background: 0xb8bec6,
    lighting: { keyColor: 0xe8ecf0, keyIntensity: 1.1, keyDirection: [0.3, 0.9, 0.3], fillIntensity: 0.7, rimIntensity: 0.1, ambientColor: 0xd0d6dd, ambientIntensity: 0.6 },
  },
  dawn: {
    background: 0xf2b8a2,
    lighting: { keyColor: 0xffc9a0, keyIntensity: 1.6, keyDirection: [0.9, 0.3, 0.2], fillIntensity: 0.4, rimIntensity: 0.4, ambientColor: 0xf0c8b8, ambientIntensity: 0.35 },
  },
  sunset: {
    background: 0xe07a4f,
    lighting: { keyColor: 0xffa060, keyIntensity: 1.9, keyDirection: [-0.8, 0.5, 0.3], fillIntensity: 0.35, rimIntensity: 0.5, ambientColor: 0xd98f6a, ambientIntensity: 0.3 },
  },
  night: {
    background: 0x0b1224,
    lighting: { keyColor: 0x9db4e8, keyIntensity: 0.6, keyDirection: [0.4, 0.9, -0.2], fillIntensity: 0.15, rimIntensity: 0.6, ambientColor: 0x23324f, ambientIntensity: 0.25 },
  },
  neutral: {
    background: 0x6b6f76,
    lighting: { keyColor: 0xffffff, keyIntensity: 1.4, keyDirection: [0.5, 0.8, 0.5], fillIntensity: 0.4, rimIntensity: 0.25, ambientColor: 0xffffff, ambientIntensity: 0.3 },
  },
};

const KEY_DISTANCE = 6;

/** Turns the background and environment to `degrees` around the vertical axis. */
export function setPreviewSkyRotation(scene, degrees) {
  const radians = (Number(degrees) || 0) * (Math.PI / 180);
  scene.backgroundRotation.y = radians;
  scene.environmentRotation.y = radians;
}

/**
 * Applies a preset to the scene. Returns `{ lighting, dispose }`, or null for an
 * unknown id (the caller then keeps the original look).
 */
export function applyPreviewSky(renderer, scene, skyId) {
  const preset = PRESETS[skyId];
  if (!preset) return null;
  const previousBackground = scene.background;
  scene.background = new THREE.Color(preset.background);
  return {
    lighting: preset.lighting,
    dispose() {
      scene.background = previousBackground ?? null;
    },
  };
}

/**
 * Places the lights for a sky. The key light turns with the sky rotation; pass
 * `{ moveKey: false }` when the PBR panel positions the key itself.
 */
export function applySkyLights(lights, lighting, rotationDegrees, { moveKey = true } = {}) {
  lights.ambient.color.set(lighting.ambientColor);
  lights.ambient.intensity = lighting.ambientIntensity;

  lights.key.color.set(lighting.keyColor);
  lights.key.intensity = lighting.keyIntensity;
  if (moveKey) {
    const [x, y, z] = lighting.keyDirection;
    const theta = (Number(rotationDegrees) || 0) * (Math.PI / 180);
    const rx = x * Math.cos(theta) + z * Math.sin(theta);
    const rz = -x * Math.sin(theta) + z * Math.cos(theta);
    lights.key.position.set(rx * KEY_DISTANCE, y * KEY_DISTANCE, rz * KEY_DISTANCE);
  }

  lights.fill.intensity = lighting.fillIntensity;
  lights.rim.intensity = lighting.rimIntensity;
}

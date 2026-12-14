/**
 * Apply level World Settings look bits to standalone editor preview scenes
 * (Particle / Material canvases) — fog + tone-mapping name → Three constant.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';

/**
 * @param {string} [name]
 * @returns {number} THREE.*ToneMapping
 */
export function threeToneMappingFromWorldName(name) {
  switch (name) {
    case 'None':
      return THREE.NoToneMapping;
    case 'Linear':
      return THREE.LinearToneMapping;
    case 'Reinhard':
      return THREE.ReinhardToneMapping;
    case 'Cineon':
      return THREE.CineonToneMapping;
    case 'AgX':
      return THREE.AgXToneMapping;
    case 'Neutral':
      return THREE.NeutralToneMapping;
    case 'ACESFilmic':
    default:
      return THREE.ACESFilmicToneMapping;
  }
}

/**
 * Sync `scene.fog` from authored world.scene.fog (editor units → meters).
 * @param {THREE.Scene} scene
 * @param {object|null|undefined} fog authored fog (`type` none|linear|exp2)
 * @param {{ enabled?: boolean, previewFit?: boolean }} [opts]
 *   when enabled is false, clears fog.
 *   previewFit: soften near/density so a ~3m material/particle preview is not whiteout.
 */
export function applyWorldFogToScene(scene, fog, { enabled = true, previewFit = false } = {}) {
  if (!scene) return;
  if (!enabled || !fog || fog.type === 'none') {
    scene.fog = null;
    return;
  }
  const color = fog.color || '#a0a0a0';
  if (fog.type === 'exp2') {
    let density = Number(fog.density);
    if (!Number.isFinite(density)) density = 0.0005;
    // Level densities assume long sightlines; clamp for desk-scale preview cameras.
    if (previewFit) density = Math.min(density, 0.08);
    scene.fog = new THREE.FogExp2(color, density);
    return;
  }
  let near = toMeters(Number(fog.near) || 500);
  let far = toMeters(Number(fog.far) || 4000);
  if (previewFit) {
    // Keep the floor (~3m) mostly clear; push fog start past the orbit rig.
    near = Math.max(near, 6);
    far = Math.max(far, near + 8);
  }
  scene.fog = new THREE.Fog(color, near, Math.max(near + 0.01, far));
}

/**
 * Lightweight procedural sky + ground for Characters / Meshy / Animation previews.
 * The shared Light slider drives sun azimuth when the rig is enabled.
 *
 * The ground disc stays visible. A Sky Box (externalSky) replaces the backdrop;
 * this procedural sky is not driven by the Sky checkbox.
 */

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const LIGHT_MIN = 0.2;
const LIGHT_MAX = 2;
/** Comfortable key intensity while the slider is remapped to orbit. */
const SKY_KEY_INTENSITY = 1.15;
const SKY_HEMI_INTENSITY = 0.55;
const SUN_ELEVATION_DEG = 28;

/**
 * Map the Meshy/Characters Light range (0.2–2) onto a full sun orbit.
 * @param {number} light
 * @returns {number} azimuth degrees [0, 360)
 */
export function lightSliderToSunAzimuth(light) {
  const n = Number(light);
  const clamped = Number.isFinite(n)
    ? Math.min(LIGHT_MAX, Math.max(LIGHT_MIN, n))
    : 1;
  const t = (clamped - LIGHT_MIN) / (LIGHT_MAX - LIGHT_MIN);
  return t * 360;
}

/**
 * @param {number} elevationDeg
 * @param {number} azimuthDeg
 * @returns {THREE.Vector3}
 */
export function sunDirectionFromElevationAzimuth(elevationDeg, azimuthDeg) {
  const elev = Number.isFinite(elevationDeg) ? elevationDeg : SUN_ELEVATION_DEG;
  const az = Number.isFinite(azimuthDeg) ? azimuthDeg : 140;
  const phi = THREE.MathUtils.degToRad(90 - elev);
  const theta = THREE.MathUtils.degToRad(az);
  return new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
}

/**
 * @param {THREE.Scene} scene
 * @param {{
 *   extentMeters?: number,
 *   clearColor?: number,
 *   hemi?: THREE.HemisphereLight|null,
 *   key?: THREE.DirectionalLight|null,
 * }} [opts]
 */
export function createPreviewSkyRig(scene, {
  extentMeters = 8,
  clearColor = 0x87b5d9,
  hemi = null,
  key = null,
} = {}) {
  const sky = new Sky();
  sky.name = 'PreviewSkyRig.Sky';
  sky.scale.setScalar(450);
  const u = sky.material.uniforms;
  u.turbidity.value = 4;
  u.rayleigh.value = 2;
  u.mieCoefficient.value = 0.005;
  u.mieDirectionalG.value = 0.8;
  sky.visible = false;
  scene.add(sky);

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3c3c3c,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(2, extentMeters), 48),
    groundMat,
  );
  ground.name = 'PreviewSkyRig.Ground';
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  ground.receiveShadow = false;
  ground.visible = false;
  scene.add(ground);

  let enabled = false;
  // Characters / Animation keep the ground disc showing even with the sky rig off.
  let groundAlways = false;
  // A Sky Box preset owns the background and reflections; the rig keeps only its ground disc.
  let externalSky = false;
  let lightValue = 1;
  const editorClear = new THREE.Color(0x141820);
  const skyClear = new THREE.Color(clearColor);
  const keyDistance = 6;
  const keyHome = key ? key.position.clone() : null;
  const hemiBase = 0.85;
  const keyBase = key ? key.intensity || 1.1 : 1.1;

  const applySun = () => {
    const azimuth = lightSliderToSunAzimuth(lightValue);
    const dir = sunDirectionFromElevationAzimuth(SUN_ELEVATION_DEG, azimuth);
    u.sunPosition.value.copy(dir);
    if (key) {
      key.position.copy(dir).multiplyScalar(keyDistance);
      if (enabled) key.intensity = SKY_KEY_INTENSITY;
    }
    if (hemi && enabled) hemi.intensity = SKY_HEMI_INTENSITY;
  };

  applySun();

  return {
    get enabled() {
      return enabled;
    },
    setEnabled(on) {
      enabled = Boolean(on);
      sky.visible = enabled && !externalSky;
      ground.visible = enabled || groundAlways;
      if (!externalSky) {
        if (scene.background instanceof THREE.Color) {
          scene.background.copy(enabled ? skyClear : editorClear);
        } else {
          scene.background = (enabled ? skyClear : editorClear).clone();
        }
      }
      if (!enabled) {
        if (hemi) hemi.intensity = hemiBase * lightValue;
        if (key) {
          key.intensity = keyBase * lightValue;
          if (keyHome) key.position.copy(keyHome);
        }
        return;
      }
      applySun();
    },
    /** Intensity when off; sun azimuth when on. */
    setLight(value) {
      const n = Number(value);
      lightValue = Number.isFinite(n) ? n : 1;
      if (!enabled) {
        if (hemi) hemi.intensity = hemiBase * lightValue;
        if (key) {
          key.intensity = keyBase * lightValue;
          if (keyHome) key.position.copy(keyHome);
        }
        return;
      }
      applySun();
    },
    /**
     * While true the rig neither draws its procedural sky nor touches `scene.background`.
     * Call after the Sky Box has set (or released) the background.
     */
    setExternalSky(on) {
      externalSky = Boolean(on);
      sky.visible = enabled && !externalSky;
      if (!externalSky) {
        scene.background = (enabled ? skyClear : editorClear).clone();
      }
    },
    /** Ground disc colour from the active Skybox; null puts back the default dark grey. */
    setGroundColor(color) {
      groundMat.color.set(color || 0x3c3c3c);
    },
    /** Show the dark-grey ground disc whether or not the procedural sky is on. */
    setGroundAlways(on) {
      groundAlways = Boolean(on);
      ground.visible = enabled || groundAlways;
    },
    setGroundReceivesShadow(on) {
      ground.receiveShadow = Boolean(on);
    },
    dispose() {
      scene.remove(sky);
      scene.remove(ground);
      sky.material?.dispose?.();
      ground.geometry?.dispose?.();
      groundMat.dispose();
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(editorClear);
      }
    },
  };
}

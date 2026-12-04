/**
 * Lights that carry a Skybox's lighting into its sky scene (Part D, `skySceneUseLighting`).
 *
 * They live only inside the sky view's scene, so they light the sky level's meshes and
 * leave the level's own lights untouched. Placement and intensities reuse the preview
 * sky's `applySkyLights`, so the sky scene is lit the way the Skybox preview is lit.
 */

import * as THREE from 'three';
import { applySkyLights } from '../previewSky.js';

/** A group holding ambient, key, fill and rim lights, ready to add to a sky scene. */
export function createSkySceneLights() {
  const group = new THREE.Group();
  group.name = 'SkySceneLights';
  const lights = {
    ambient: new THREE.AmbientLight(),
    key: new THREE.DirectionalLight(),
    fill: new THREE.DirectionalLight(),
    rim: new THREE.DirectionalLight(),
  };
  group.add(lights.ambient, lights.key, lights.fill, lights.rim);
  return { group, lights };
}

/** Sets the lights to a Skybox's lighting and sky rotation (the key light turns with the sky). */
export function applySkySceneLighting(skyLights, lighting, rotationDegrees) {
  applySkyLights(skyLights.lights, lighting, rotationDegrees);
}

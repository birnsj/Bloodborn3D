/**
 * Level use of a Skybox asset. The level only stores `scene.skyboxAssetId`; at apply time the
 * Skybox's image, colour, rotation and exposure replace the authored background/environment
 * fields. The level's own lights are untouched: a Skybox's preview lights are editor-preview only.
 * `scene.skyboxRotation` adds yaw for this level. `scene.skyboxOffset` raises sky-scene objects
 * and the cloud sphere later in the runtime. `scene.skyboxSkyOffset` shifts the image sky.
 */

/**
 * @param {object} scene normalized world scene (see normalizeWorldScene)
 * @param {object|null} skybox normalized SkyboxDefinition, or null when the id did not resolve
 * @returns {object} `scene` itself when there is nothing to apply, else a copy with the overrides
 */
export function worldSceneWithSkybox(scene, skybox) {
  if (!scene?.skyboxAssetId || !skybox) return scene;
  const hasImage = Boolean(skybox.imageAssetId);
  const yaw = (Number(skybox.rotation) || 0) + (Number(scene.skyboxRotation) || 0);
  const turn = { x: 0, y: yaw, z: 0 };
  return {
    ...scene,
    background: skybox.backgroundColor,
    backgroundType: hasImage ? 'environment' : 'color',
    backgroundIntensity: skybox.exposure,
    backgroundBlurriness: 0,
    backgroundRotation: { ...turn },
    environmentAssetId: hasImage ? skybox.imageAssetId : null,
    environmentIntensity: skybox.exposure,
    environmentRotation: { ...turn },
  };
}

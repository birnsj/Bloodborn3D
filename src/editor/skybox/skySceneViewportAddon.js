import { applySkyboxDefinition, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import {
  applySkyScenePreviewClipPlanes,
  attachSkyScenePreviewLookHelpers,
  createSkyScenePreviewLookHelpers,
  SKY_SCENE_PREVIEW_CLOUD_SCALE,
} from './skyScenePreviewLookHelpers.js';

const PANE_IDS = ['pane-0', 'pane-1', 'pane-2', 'pane-3'];

/** The owned-map viewport draws its own scene, so the cloud sphere has to live in that scene. */
function attachSkyScenePreviewClouds(view) {
  const clouds = view?.skyCloudSphere;
  if (!clouds?.mesh || !view?.scene) return;
  clouds.mesh.scale.setScalar(SKY_SCENE_PREVIEW_CLOUD_SCALE);
  if (clouds.mesh.parent !== view.scene) view.scene.add(clouds.mesh);
}

/**
 * What Sky Works adds to the shared owned-map viewport: the draft sky and clouds,
 * the look spheres and wire dome, and the longer camera range.
 */
export function createSkySceneViewportAddon(view) {
  applySkyScenePreviewClipPlanes(view.camera);
  const look = createSkyScenePreviewLookHelpers();
  attachSkyScenePreviewLookHelpers(view.scene, look);
  let sky = null;
  let definition = null;

  const applyLook = () => {
    if (!definition) return;
    if (!sky) sky = applySkyboxDefinition(view.renderer, view.scene, definition);
    else sky.update(definition);
    setPreviewSkyRotation(view.scene, definition.rotation);
    view.setSkyCloudOverride?.(definition);
    attachSkyScenePreviewClouds(view);
  };

  return {
    setState(next) {
      definition = next || null;
      applyLook();
    },
    afterSync() {
      // World sync replaces the authored background and environment.
      attachSkyScenePreviewLookHelpers(view.scene, look);
      applyLook();
    },
    beforeCamera(rig) {
      applySkyScenePreviewClipPlanes(view.camera);
      applySkyScenePreviewClipPlanes(rig.camera);
      for (const id of PANE_IDS) applySkyScenePreviewClipPlanes(rig.host?.getCamera?.(id));
    },
    afterCamera(rig, dt) {
      applySkyScenePreviewClipPlanes(rig.camera);
      const clouds = view.skyCloudSphere;
      clouds?.tick?.(dt);
      clouds?.setPerspectiveVisible?.(!rig.camera?.isOrthographicCamera);
    },
    dispose() {
      sky?.dispose?.();
      sky = null;
      look.dispose();
    },
  };
}

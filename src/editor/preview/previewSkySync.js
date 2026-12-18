/**
 * Sky Box preset state machine shared by the Meshy/Tripo Results preview and the
 * Characters / Animation preview. Both used to carry the same ~40 lines:
 * keep the ground disc up, apply (or retry applying) the wanted Sky Box, mirror its ground
 * colour and rotation, then light the scene.
 *
 * Lighting is the only thing that differs per host, so the caller passes `applyLighting`.
 */

import { applyPreviewSky, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { DEFAULT_PREVIEW_SKY, isPreviewSkyNone } from '../materials/previewDisplayOptions.js';

/**
 * @param {object} opts
 * @param {import('three').WebGLRenderer} opts.renderer
 * @param {import('three').Scene} opts.scene
 * @param {ReturnType<typeof import('../../runtime/previewSkyRig.js').createPreviewSkyRig>} opts.skyRig
 * @param {() => void} opts.syncShadows host shadow policy (re-asserted every sync)
 * @param {(handle: object|null, rotationDeg: number, light: number) => void} opts.applyLighting
 *   Called every sync. `handle` is the applied Sky Box (`.lighting`, `.rotated()`), or null
 *   when the host should use its original look.
 */
export function createPreviewSkySync({ renderer, scene, skyRig, syncShadows, applyLighting }) {
  let handle = null;
  let applied = DEFAULT_PREVIEW_SKY;

  return {
    /**
     * @param {{ sky: string, rotation: number, light: number }} want
     *   `sky` is a Sky Box id, or None when the Sky checkbox is off.
     */
    sync({ sky, rotation, light }) {
      // Ground stays on; the Sky checkbox only changes `sky` (None when off).
      skyRig.setGroundAlways(true);
      syncShadows();
      if (skyRig.enabled) skyRig.setEnabled(false);
      if (sky !== applied) {
        handle?.dispose();
        handle = null;
        if (isPreviewSkyNone(sky)) {
          skyRig.setExternalSky(false);
          applied = sky;
        } else {
          // Retry on later frames if the project sky library has not published this id yet.
          const next = applyPreviewSky(renderer, scene, sky);
          if (next) {
            handle = next;
            skyRig.setExternalSky(true);
            applied = sky;
          } else {
            skyRig.setExternalSky(false);
          }
        }
      } else if (handle) {
        skyRig.setExternalSky(true);
      }
      skyRig.setGroundColor(handle?.definition.groundColor);
      if (handle) setPreviewSkyRotation(scene, handle.rotated(rotation));
      applyLighting(handle, rotation, light);
    },

    dispose() {
      handle?.dispose();
      handle = null;
    },
  };
}

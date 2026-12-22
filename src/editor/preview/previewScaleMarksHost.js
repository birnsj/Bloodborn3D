/**
 * Attach / detach the Metrics height ruler on a preview or Level scene.
 * Shared by displays that do not already own scale-mark overlays.
 */

import { createScaleMarksGroup, disposeOverlayObject } from '../meshy/modelPreviewOverlays.js';
import { PREVIEW_SCALE_MARKS } from '../meshy/previewScaleMarks.js';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';

function markEditorOnly(group) {
  group.userData.editorOnly = true;
  group.traverse((obj) => {
    obj.userData.editorOnly = true;
  });
}

/**
 * @param {import('three').Scene} scene
 * @param {{
 *   floorY?: number,
 *   editorOnly?: boolean,
 *   getMarks?: () => typeof PREVIEW_SCALE_MARKS,
 * }} [options]
 * @returns {() => void} detach
 */
export function attachPreviewScaleMarks(scene, options = {}) {
  if (!scene) return () => {};
  const floorY = Number(options.floorY) || 0;
  const editorOnly = options.editorOnly === true;
  const getMarks = typeof options.getMarks === 'function'
    ? options.getMarks
    : () => PREVIEW_SCALE_MARKS;
  const holder = { group: null };

  const clear = () => {
    if (!holder.group) return;
    scene.remove(holder.group);
    disposeOverlayObject(holder.group);
    holder.group = null;
  };

  const sync = () => {
    clear();
    if (!getMeasuringRigState().show) return;
    const marks = getMarks();
    const group = createScaleMarksGroup(floorY, marks);
    if (editorOnly) {
      markEditorOnly(group);
      group.visible = scene.userData?.bbShowEditorOverlays !== false;
    }
    scene.add(group);
    holder.group = group;
  };

  sync();
  const stop = subscribeMeasuringRig(sync);
  return () => {
    stop();
    clear();
  };
}

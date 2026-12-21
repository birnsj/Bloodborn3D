/**
 * Main Characters preview: collision-helper visibility and overlap highlights
 * while Edit ragdoll is on (no second viewport).
 */

import {
  applyRagdollHelperOverlapHighlight,
  updateRagdollHelperOverlapHighlight,
} from '../../runtime/ragdoll/ragdollCollisionOverlap.js';

export function ragdollHelpersWanted(showCollision, jointEdit) {
  return Boolean(showCollision) || Boolean(jointEdit);
}

/**
 * @param {object} opts
 * @param {() => import('three').Object3D|null} opts.getHelpers
 * @param {() => boolean} opts.getJointEdit
 * @param {(count: number) => void} [opts.onOverlapCount]
 */
export function createRagdollMainCollisionView({
  getHelpers,
  getJointEdit,
  onOverlapCount = null,
}) {
  let lastOverlap = -1;

  const reportOverlap = (count) => {
    if (count === lastOverlap) return;
    lastOverlap = count;
    try { onOverlapCount?.(count); } catch { /* ignore */ }
  };

  return {
    tick() {
      const helpers = getHelpers?.() || null;
      if (!getJointEdit?.()) {
        if (helpers) applyRagdollHelperOverlapHighlight(helpers, null);
        reportOverlap(0);
        return;
      }
      if (!helpers) {
        reportOverlap(0);
        return;
      }
      const result = updateRagdollHelperOverlapHighlight(helpers);
      reportOverlap(result.count);
    },
    dispose() {
      lastOverlap = -1;
      reportOverlap(0);
    },
  };
}

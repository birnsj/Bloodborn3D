/**
 * Wire Ragdoll Editor mini-view into the Characters pawn preview tick.
 */

import { createRagdollEditorOrthoBlit } from './ragdollEditorOrthoBlit.js';
import { updateRagdollHelperOverlapHighlight } from '../../runtime/ragdoll/ragdollCollisionOverlap.js';

/**
 * @param {object} opts
 * @param {import('three').WebGLRenderer} opts.renderer
 * @param {import('three').Scene} opts.scene
 * @param {() => import('three').Object3D|null} opts.getCharacterMesh
 * @param {() => import('three').Object3D|null} opts.getStandingHelpers
 * @param {() => import('three').Object3D|null} opts.getLimpHelpers
 * @param {() => boolean} opts.getLimpActive
 * @param {() => boolean} opts.getEditorOpen
 * @param {(count: number) => void} [opts.onOverlapCount]
 * @param {() => import('three').Object3D[]} [opts.getHideWhileRender]
 */
export function setupRagdollEditorOrthoView({
  renderer,
  scene,
  getCharacterMesh,
  getStandingHelpers,
  getLimpHelpers,
  getLimpActive,
  getEditorOpen,
  onOverlapCount = null,
  getHideWhileRender = () => [],
}) {
  const blit = createRagdollEditorOrthoBlit({ renderer });
  let lastOverlap = -1;

  const reportOverlap = (count) => {
    if (count === lastOverlap) return;
    lastOverlap = count;
    try { onOverlapCount?.(count); } catch { /* ignore */ }
  };

  return {
    setCanvas(canvas) {
      blit.setCanvas(canvas);
      if (!canvas) {
        lastOverlap = -1;
        reportOverlap(0);
      }
    },
    setAngle(id) {
      return blit.setAngle(id);
    },
    setShade(id) {
      return blit.setShade(id);
    },
    setShowFloor(on) {
      return blit.setShowFloor(on);
    },
    /** Call once per preview tick when the editor may be open. */
    tick() {
      if (!getEditorOpen?.()) return;
      const limp = Boolean(getLimpActive?.());
      const helpers = limp ? getLimpHelpers?.() : getStandingHelpers?.();
      const mesh = getCharacterMesh?.();
      const restored = [];
      if (helpers) {
        helpers.traverse((obj) => {
          // Keep the collision floor slab hidden — it reads as a white box.
          if (obj.name === 'bbRagdollColFloor') {
            restored.push({ obj, visible: obj.visible });
            obj.visible = false;
            return;
          }
          restored.push({ obj, visible: obj.visible });
          obj.visible = true;
        });
        helpers.visible = true;
        const result = updateRagdollHelperOverlapHighlight(helpers);
        reportOverlap(result.count);
      } else {
        reportOverlap(0);
      }
      const focus = helpers || mesh;
      if (focus) {
        blit.render({
          scene,
          focusRoot: focus,
          characterMesh: mesh,
          hideWhileRender: getHideWhileRender() || [],
        });
      }
      for (let i = restored.length - 1; i >= 0; i -= 1) {
        restored[i].obj.visible = restored[i].visible;
      }
    },
    dispose() {
      blit.dispose();
    },
  };
}

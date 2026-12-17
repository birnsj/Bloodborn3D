/**
 * Characters preview: joint-edit pointer + limit-arc overlay (Edit ragdoll).
 */

import { attachJointEditPointer } from './ragdollJointEditPick.js';
import { createRagdollJointLimitOverlay } from './ragdollJointLimitOverlay.js';
import { listEditableRagdollJoints } from '../../runtime/ragdoll/ragdollJointCatalog.js';

/**
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {import('three').Scene} opts.scene
 * @param {import('three').Camera} opts.camera
 * @param {import('three').Raycaster} opts.raycaster
 * @param {import('three').Vector2} opts.pointer
 * @param {{ current: boolean }} opts.jointEditRef
 * @param {{ current: object|null }} opts.hoverRef
 * @param {{ current: string|null }} opts.selectedJointKeyRef
 * @param {{ current: object|null }} opts.ragdollSettingsRef
 * @param {() => import('three').Object3D|null} opts.getCharacterMesh
 * @param {() => object|null} opts.getRagdoll
 * @param {(payload: { jointKey: string|null, childKey: string|null }) => void} opts.onPick
 */
export function setupRagdollJointEditPreview({
  canvas,
  scene,
  camera,
  raycaster,
  pointer,
  jointEditRef,
  hoverRef,
  selectedJointKeyRef,
  ragdollSettingsRef,
  getCharacterMesh,
  getRagdoll,
  onPick,
}) {
  const jointEditPointer = attachJointEditPointer({
    canvas,
    scene,
    camera,
    raycaster,
    pointer,
    jointEditRef,
    hoverRef,
    getCharacterMesh,
    getRagdoll,
    getSettings: () => ragdollSettingsRef.current || {},
    onPick,
  });
  const jointLimitOverlay = createRagdollJointLimitOverlay(scene);
  const syncJointLimitOverlay = () => {
    if (!jointEditRef.current) {
      jointLimitOverlay.set(null, null);
      return;
    }
    const key = selectedJointKeyRef.current;
    const joints = listEditableRagdollJoints();
    const row = key ? joints.find((j) => j.key === key) : null;
    jointLimitOverlay.set(
      getCharacterMesh(),
      row ? { parentKey: row.parentKey, childKey: row.childKey } : null,
      ragdollSettingsRef.current || {},
    );
  };
  return {
    jointEditPointer,
    syncJointLimitOverlay,
    dispose() {
      jointEditPointer.dispose();
      jointLimitOverlay.dispose();
    },
  };
}

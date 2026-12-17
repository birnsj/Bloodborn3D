/**
 * Edit-ragdoll joint pick: hover/click a bone → select hinge (no limp).
 */

import {
  createAimBoneHighlight,
  listAimPickParts,
  pickAimPartAlongRay,
} from './previewRagdollAimPick.js';
import { jointKeyForChildPart } from '../../runtime/ragdoll/ragdollJointCatalog.js';

/**
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {THREE.Scene} opts.scene
 * @param {THREE.Camera} opts.camera
 * @param {THREE.Raycaster} opts.raycaster
 * @param {THREE.Vector2} opts.pointer
 * @param {{ current: boolean }} opts.jointEditRef
 * @param {{ current: object|null }} opts.hoverRef
 * @param {() => THREE.Object3D|null} opts.getCharacterMesh
 * @param {() => object|null} opts.getRagdoll
 * @param {() => object} opts.getSettings
 * @param {(payload: { jointKey: string|null, childKey: string|null }) => void} opts.onPick
 */
export function attachJointEditPointer({
  canvas,
  scene,
  camera,
  raycaster,
  pointer,
  jointEditRef,
  hoverRef,
  getCharacterMesh,
  getRagdoll,
  getSettings,
  onPick,
}) {
  const CLICK_PX = 6;
  const highlight = createAimBoneHighlight(scene);
  let press = null;

  const syncHover = (clientX, clientY) => {
    const mesh = getCharacterMesh();
    if (!jointEditRef.current || !mesh) {
      hoverRef.current = null;
      highlight.set(null);
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      hoverRef.current = null;
      highlight.set(null);
      return null;
    }
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = pickAimPartAlongRay(
      raycaster.ray,
      listAimPickParts(mesh, getRagdoll(), getSettings() || {}),
    );
    hoverRef.current = hit;
    highlight.set(hit);
    return hit;
  };

  const onPointerDown = (event) => {
    if (event.button !== 0 || !jointEditRef.current) return false;
    syncHover(event.clientX, event.clientY);
    press = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    return true;
  };

  const onPointerMove = (event) => {
    if (!jointEditRef.current || press) return;
    syncHover(event.clientX, event.clientY);
  };

  const onPointerUp = (event) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    press = null;
    if (!jointEditRef.current) return;
    if (Math.hypot(dx, dy) > CLICK_PX) return;
    const hover = syncHover(event.clientX, event.clientY);
    const childKey = hover?.key || null;
    const jointKey = childKey ? jointKeyForChildPart(childKey) : null;
    try {
      onPick?.({ jointKey, childKey });
    } catch { /* ignore */ }
  };

  const onPointerCancel = (event) => {
    if (press && event.pointerId === press.pointerId) press = null;
  };

  const onPointerLeave = () => {
    if (press) return;
    hoverRef.current = null;
    highlight.set(null);
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);

  return {
    /** @returns {boolean} true when Edit mode consumed the press */
    onPointerDown,
    clearHover() {
      hoverRef.current = null;
      highlight.set(null);
    },
    dispose() {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      highlight.dispose();
    },
  };
}

export { jointKeyForChildPart };

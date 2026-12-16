import * as THREE from 'three';
import {
  LINK_RADIUS_DENSITY,
  boneTipWorld,
  boneWorldPos,
  ragdollPartIncluded,
  resolveRagdollBones,
} from '../meshy/previewRagdoll.js';

const _segClosest = new THREE.Vector3();
const _rayClosest = new THREE.Vector3();
const _segLine = new THREE.Line3();

/**
 * Closest distance between a ray (t ≥ 0) and a finite bone segment (origin→tip).
 * `outPoint` receives the closest point on the segment (highlight / shove anchor).
 */
export function distanceRayToSegment(ray, origin, tip, outPoint = null) {
  _segLine.start.copy(origin);
  _segLine.end.copy(tip);
  // Seed from the segment midpoint projected onto the ray, then clamp to the segment.
  _segClosest.copy(origin).lerp(tip, 0.5);
  ray.closestPointToPoint(_segClosest, _rayClosest);
  let t = _rayClosest.sub(ray.origin).dot(ray.direction);
  if (t < 0) t = 0;
  _rayClosest.copy(ray.origin).addScaledVector(ray.direction, t);
  _segLine.closestPointToPoint(_rayClosest, true, _segClosest);
  // Re-project the segment point onto the ray so parallel limbs stay accurate.
  ray.closestPointToPoint(_segClosest, _rayClosest);
  t = _rayClosest.sub(ray.origin).dot(ray.direction);
  if (t < 0) {
    if (outPoint) outPoint.copy(_segClosest);
    return Infinity;
  }
  _rayClosest.copy(ray.origin).addScaledVector(ray.direction, t);
  if (outPoint) outPoint.copy(_segClosest);
  return _segClosest.distanceTo(_rayClosest);
}

/**
 * Map a ragdoll part key (hips, leftUpperArm, …) to a Body-part impulseTarget id.
 * @param {string} key
 * @returns {string}
 */
export function partKeyToImpulseTarget(key) {
  if (!key) return 'hips';
  if (key === 'hips') return 'hips';
  if (key === 'spine' || key === 'spine1' || key === 'spine2') return 'chest';
  if (key === 'head' || key === 'neck') return 'head';
  if (key === 'leftHand') return 'leftHand';
  if (key === 'rightHand') return 'rightHand';
  if (key === 'leftFoot') return 'leftFoot';
  if (key === 'rightFoot') return 'rightFoot';
  if (key === 'leftShoulder' || key === 'leftUpperArm' || key === 'leftLowerArm') return 'leftArm';
  if (key === 'rightShoulder' || key === 'rightUpperArm' || key === 'rightLowerArm') {
    return 'rightArm';
  }
  if (key === 'leftUpperLeg' || key === 'leftLowerLeg') return 'leftLeg';
  if (key === 'rightUpperLeg' || key === 'rightLowerLeg') return 'rightLeg';
  return 'hips';
}

/**
 * @param {THREE.Object3D|null} characterMesh
 * @param {{ debugSnapshot?: () => Record<string, { pos: number[] }> }|null} ragdoll
 * @param {object} [settings]
 * @returns {{ key: string, impulseTarget: string, pos: THREE.Vector3,
 *   origin?: THREE.Vector3, tip?: THREE.Vector3, radius: number }[]}
 */
export function listAimPickParts(characterMesh, ragdoll, settings = {}) {
  const out = [];
  const snap = ragdoll?.debugSnapshot?.();
  if (snap && typeof snap === 'object') {
    // Limp: body translation is already near the capsule centre of mass.
    for (const [key, row] of Object.entries(snap)) {
      if (!row?.pos || !ragdollPartIncluded(key, settings)) continue;
      const [baseR] = LINK_RADIUS_DENSITY[key] || [0.05, 1];
      out.push({
        key,
        impulseTarget: partKeyToImpulseTarget(key),
        pos: new THREE.Vector3(row.pos[0], row.pos[1], row.pos[2]),
        radius: Math.max(0.05, baseR * 1.8),
      });
    }
    return out;
  }
  if (!characterMesh) return out;
  characterMesh.updateMatrixWorld(true);
  const bones = resolveRagdollBones(characterMesh);
  for (const [key, bone] of Object.entries(bones)) {
    if (!bone || !ragdollPartIncluded(key, settings)) continue;
    const [baseR] = LINK_RADIUS_DENSITY[key] || [0.05, 1];
    // Midpoint of the bone segment (joint → tip) — not the joint, which reads
    // as sitting in the gap between limbs.
    const origin = boneWorldPos(bone, new THREE.Vector3());
    const tip = boneTipWorld(bone);
    const pos = origin.clone().lerp(tip, 0.5);
    const len = origin.distanceTo(tip);
    out.push({
      key,
      impulseTarget: partKeyToImpulseTarget(key),
      pos,
      origin,
      tip,
      radius: Math.max(0.045, Math.min(baseR * 1.7, Math.max(0.04, len * 0.35))),
    });
  }
  return out;
}

/**
 * Closest ragdoll part whose capsule segment (or COM sphere) the ray grazes.
 * @param {THREE.Ray} ray
 * @param {ReturnType<typeof listAimPickParts>} parts
 * @returns {{ key: string, impulseTarget: string, pos: THREE.Vector3, radius: number }|null}
 */
export function pickAimPartAlongRay(ray, parts) {
  if (!ray || !parts?.length) return null;
  let best = null;
  let bestScore = Infinity;
  const hitPoint = new THREE.Vector3();
  for (const part of parts) {
    let dist;
    let along;
    if (part.origin && part.tip) {
      dist = distanceRayToSegment(ray, part.origin, part.tip, hitPoint);
      along = hitPoint.clone().sub(ray.origin).dot(ray.direction);
    } else {
      ray.closestPointToPoint(part.pos, hitPoint);
      along = hitPoint.clone().sub(ray.origin).dot(ray.direction);
      dist = hitPoint.distanceTo(part.pos);
    }
    if (along < 0) continue;
    const hitR = part.radius * 1.25;
    if (dist > hitR) continue;
    const score = dist + along * 0.015;
    if (score < bestScore) {
      bestScore = score;
      best = part;
    }
  }
  return best;
}

/**
 * Yellow highlight sphere for the hovered Aim-mode bone.
 * @param {THREE.Scene} scene
 */
export function createAimBoneHighlight(scene) {
  const geo = new THREE.SphereGeometry(1, 16, 12);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffcc33,
    depthTest: false,
    transparent: true,
    opacity: 0.55,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'bbRagdollAimHighlight';
  mesh.frustumCulled = false;
  mesh.renderOrder = 25;
  mesh.visible = false;
  scene.add(mesh);

  return {
    /** @param {{ pos: THREE.Vector3, radius: number }|null} part */
    set(part) {
      if (!part) {
        mesh.visible = false;
        return;
      }
      mesh.position.copy(part.pos);
      const s = Math.max(0.04, part.radius * 1.15);
      mesh.scale.setScalar(s);
      mesh.visible = true;
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Aim-mode pointer: hover highlight + click-to-fire (not orbit drag).
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {THREE.Scene} opts.scene
 * @param {THREE.Camera} opts.camera
 * @param {THREE.Raycaster} opts.raycaster
 * @param {THREE.Vector2} opts.pointer
 * @param {{ current: boolean }} opts.navAimRef
 * @param {{ current: object|null }} opts.hoverRef
 * @param {() => THREE.Object3D|null} opts.getCharacterMesh
 * @param {() => object|null} opts.getRagdoll
 * @param {() => object} opts.getSettings
 * @param {(payload: { impulseTarget: string|null }) => void} opts.onShoot
 */
export function attachNavAimPointer({
  canvas,
  scene,
  camera,
  raycaster,
  pointer,
  navAimRef,
  hoverRef,
  getCharacterMesh,
  getRagdoll,
  getSettings,
  onShoot,
}) {
  const CLICK_PX = 6;
  const highlight = createAimBoneHighlight(scene);
  let press = null;

  const syncHover = (clientX, clientY) => {
    const mesh = getCharacterMesh();
    if (!navAimRef.current || !mesh) {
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
    if (event.button !== 0 || !navAimRef.current) return false;
    syncHover(event.clientX, event.clientY);
    press = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    return true;
  };

  const onPointerMove = (event) => {
    if (!navAimRef.current || press) return;
    syncHover(event.clientX, event.clientY);
  };

  const onPointerUp = (event) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    press = null;
    if (!navAimRef.current) return;
    if (Math.hypot(dx, dy) > CLICK_PX) return;
    const hover = syncHover(event.clientX, event.clientY);
    try {
      onShoot?.({ impulseTarget: hover?.impulseTarget || null });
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
    /** @returns {boolean} true when Aim mode consumed the press */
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

import * as THREE from 'three';
import {
  flattenCameraLookToXZ,
  resolveImpulseTargetKey,
  resolveRagdollBones,
  resolveShotTraceBone,
  resolveShotTraceDirection,
} from '../meshy/previewRagdoll.js';

/**
 * Red incoming shot-trace line for Characters ragdoll preview.
 * Aim mode follows camera look (XZ); otherwise uses resolveShotTraceDirection.
 */
export function createPreviewRagdollShotTrace(scene) {
  let shotTrace = null;
  const origin = new THREE.Vector3();
  const end = new THREE.Vector3();
  const lookScratch = new THREE.Vector3();
  const boxScratch = new THREE.Box3();

  const ensure = () => {
    if (shotTrace) return shotTrace;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(6);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xff2244,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    shotTrace = new THREE.Line(geo, mat);
    shotTrace.name = 'bbRagdollShotTrace';
    shotTrace.frustumCulled = false;
    shotTrace.renderOrder = 20;
    shotTrace.visible = false;
    scene.add(shotTrace);
    return shotTrace;
  };

  const dispose = () => {
    if (!shotTrace) return;
    scene.remove(shotTrace);
    shotTrace.geometry?.dispose?.();
    shotTrace.material?.dispose?.();
    shotTrace = null;
  };

  const readNavAimDir = (camera) => {
    camera.getWorldDirection(lookScratch);
    return flattenCameraLookToXZ(lookScratch);
  };

  /** Bake live camera XZ into a hit payload (Aim mode Apply). */
  const bakeNavAimIntoHit = (hitSettings, camera) => {
    if (!hitSettings || typeof hitSettings !== 'object') return null;
    const xz = readNavAimDir(camera);
    return {
      ...hitSettings,
      shoveDirX: xz.x,
      shoveDirZ: xz.z,
      impulseAim: hitSettings.impulseAim === 'drop' ? 'drop' : 'forward',
    };
  };

  const resolveOrigin = (settings, characterMesh, ragdoll, originOverride = null) => {
    if (originOverride && Number.isFinite(originOverride.x)) {
      origin.copy(originOverride);
      return true;
    }
    if (ragdoll?.debugSnapshot) {
      const snap = ragdoll.debugSnapshot();
      const key = resolveImpulseTargetKey(
        new Map(Object.keys(snap).map((k) => [k, true])),
        settings.impulseTarget,
      ) || 'hips';
      const part = snap[key] || snap.hips;
      if (part?.pos) {
        origin.set(part.pos[0], part.pos[1], part.pos[2]);
        return true;
      }
    }
    if (characterMesh) {
      const bones = resolveRagdollBones(characterMesh);
      const bone = resolveShotTraceBone(bones, settings.impulseTarget);
      if (bone) {
        bone.getWorldPosition(origin);
        return true;
      }
      boxScratch.setFromObject(characterMesh);
      if (!boxScratch.isEmpty()) {
        boxScratch.getCenter(origin);
        return true;
      }
    }
    // Capsule-only preview: hips-height stand-in.
    origin.set(0, 1, 0);
    return true;
  };

  /**
   * @param {{ navAim: boolean, showTrace: boolean, camera: THREE.Camera,
   *   settings: object, characterMesh: THREE.Object3D|null, ragdoll: object|null,
   *   originOverride?: THREE.Vector3|null }} opts
   */
  const update = ({
    navAim,
    showTrace,
    camera,
    settings,
    characterMesh,
    ragdoll,
    originOverride = null,
  }) => {
    // Aim mode always draws the live look ray; otherwise needs Show shot trace.
    if (!(navAim || showTrace)) {
      if (shotTrace) shotTrace.visible = false;
      return;
    }
    let dir = null;
    if (navAim) {
      const xz = readNavAimDir(camera);
      dir = { x: xz.x, y: 0, z: xz.z };
    } else {
      dir = resolveShotTraceDirection(settings || {});
    }
    if (!dir) {
      if (shotTrace) shotTrace.visible = false;
      return;
    }
    resolveOrigin(settings || {}, characterMesh, ragdoll, originOverride);
    const strength = Number(settings?.impulseStrength) || 0;
    const len = 0.4 + strength * 2.8;
    // Incoming shot: outside → impact along force dir (same vector as the shove).
    end.copy(origin);
    origin.set(
      end.x - dir.x * len,
      end.y - dir.y * len,
      end.z - dir.z * len,
    );
    const line = ensure();
    const pos = line.geometry.attributes.position;
    pos.setXYZ(0, origin.x, origin.y, origin.z);
    pos.setXYZ(1, end.x, end.y, end.z);
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    line.visible = true;
  };

  return { update, dispose, readNavAimDir, bakeNavAimIntoHit };
}

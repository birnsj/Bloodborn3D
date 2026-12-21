/**
 * Viewport arc for the selected ragdoll hinge limit (Characters Edit ragdoll).
 */

import * as THREE from 'three';
import {
  boneTipWorld,
  boneWorldPos,
  measureRagdollShoulderPose,
  resolveRagdollBones,
} from '../meshy/previewRagdoll.js';
import {
  buildCharacterBasis,
  resolveHingeAxisWorld,
  resolveRuntimeRagdollLinkTemplate,
} from '../meshy/ragdollHumanTemplate.js';

const ARC_SEGS = 28;
const _tmp = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _quat = new THREE.Quaternion();

/**
 * @param {THREE.Scene} scene
 */
export function createRagdollJointLimitOverlay(scene) {
  const positions = new Float32Array((ARC_SEGS + 1) * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x5ec8ff,
    depthTest: false,
    transparent: true,
    opacity: 0.95,
  });
  const line = new THREE.Line(geo, mat);
  line.name = 'bbRagdollJointLimitArc';
  line.frustumCulled = false;
  line.renderOrder = 28;
  line.visible = false;
  scene.add(line);

  const endGeo = new THREE.SphereGeometry(1, 10, 8);
  const endMat = new THREE.MeshBasicMaterial({
    color: 0xffb040,
    depthTest: false,
    transparent: true,
    opacity: 0.85,
  });
  const endA = new THREE.Mesh(endGeo, endMat.clone());
  const endB = new THREE.Mesh(endGeo, endMat);
  endA.name = 'bbRagdollJointLimitMin';
  endB.name = 'bbRagdollJointLimitMax';
  endA.frustumCulled = false;
  endB.frustumCulled = false;
  endA.renderOrder = 29;
  endB.renderOrder = 29;
  endA.visible = false;
  endB.visible = false;
  scene.add(endA);
  scene.add(endB);

  return {
    /**
     * @param {THREE.Object3D|null} characterMesh
     * @param {{ parentKey: string, childKey: string }|null} joint
     * @param {object} [settings]
     */
    set(characterMesh, joint, settings = {}) {
      if (!characterMesh || !joint?.parentKey || !joint?.childKey) {
        line.visible = false;
        endA.visible = false;
        endB.visible = false;
        return;
      }
      const bones = resolveRagdollBones(characterMesh);
      const parent = bones[joint.parentKey];
      const child = bones[joint.childKey];
      if (!parent || !child || !bones.hips) {
        line.visible = false;
        endA.visible = false;
        endB.visible = false;
        return;
      }
      const basis = buildCharacterBasis(bones.hips);
      const template = resolveRuntimeRagdollLinkTemplate(
        joint.parentKey,
        joint.childKey,
        settings,
        measureRagdollShoulderPose(bones, basis),
      );
      if (template.kind !== 'revolute') {
        line.visible = false;
        endA.visible = false;
        endB.visible = false;
        return;
      }
      const parentOrigin = boneWorldPos(parent);
      const childOrigin = boneWorldPos(child);
      const tip = boneTipWorld(child);
      const limbDir = childOrigin.clone().sub(parentOrigin);
      const nextDir = tip.clone().sub(childOrigin);
      const axisWorld = resolveHingeAxisWorld(template, basis, limbDir, nextDir);
      _axis.copy(axisWorld).normalize();

      const center = childOrigin;
      // Reference direction: limb from joint toward tip, projected off hinge axis.
      _ref.copy(nextDir);
      if (_ref.lengthSq() < 1e-8) _ref.copy(limbDir);
      _ref.addScaledVector(_axis, -_ref.dot(_axis));
      if (_ref.lengthSq() < 1e-8) {
        _ref.copy(basis.forward).addScaledVector(_axis, -basis.forward.dot(_axis));
      }
      if (_ref.lengthSq() < 1e-8) {
        line.visible = false;
        endA.visible = false;
        endB.visible = false;
        return;
      }
      _ref.normalize();
      const radius = Math.max(0.08, nextDir.length() * 0.55);
      const lo = Number.isFinite(template.limitMin) ? template.limitMin : -0.2;
      const hi = Number.isFinite(template.limitMax) ? template.limitMax : 1.5;
      const attr = geo.getAttribute('position');
      for (let i = 0; i <= ARC_SEGS; i += 1) {
        const t = i / ARC_SEGS;
        const ang = lo + (hi - lo) * t;
        _quat.setFromAxisAngle(_axis, ang);
        _tmp.copy(_ref).applyQuaternion(_quat).multiplyScalar(radius).add(center);
        attr.setXYZ(i, _tmp.x, _tmp.y, _tmp.z);
      }
      attr.needsUpdate = true;
      geo.computeBoundingSphere();
      line.visible = true;

      const endScale = Math.max(0.012, radius * 0.08);
      _quat.setFromAxisAngle(_axis, lo);
      _tmp.copy(_ref).applyQuaternion(_quat).multiplyScalar(radius).add(center);
      endA.position.copy(_tmp);
      endA.scale.setScalar(endScale);
      endA.visible = true;
      _quat.setFromAxisAngle(_axis, hi);
      _tmp.copy(_ref).applyQuaternion(_quat).multiplyScalar(radius).add(center);
      endB.position.copy(_tmp);
      endB.scale.setScalar(endScale);
      endB.visible = true;
    },
    dispose() {
      scene.remove(line);
      scene.remove(endA);
      scene.remove(endB);
      geo.dispose();
      mat.dispose();
      endGeo.dispose();
      endMat.dispose();
      endA.material.dispose();
    },
  };
}

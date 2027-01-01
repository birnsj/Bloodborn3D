/**
 * Motion Shop weapon-part gizmo. Reuses SceneView BrushGizmo.
 * Preview nodes stay in meters; the gizmo pose is editor units.
 */
import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';

const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _axis = new THREE.Vector3();
const _deltaQuat = new THREE.Quaternion();

export function placeWeaponPartGizmo(view, node, { transformMode, gizmoSpace }) {
  if (!view?.gizmo) return;
  if (!node) {
    view.gizmo.setVisible(false);
    return;
  }
  node.getWorldPosition(_worldPos);
  node.getWorldQuaternion(_worldQuat);
  _euler.setFromQuaternion(_worldQuat, 'XYZ');
  const state = {
    position: {
      x: toEditorUnits(_worldPos.x),
      y: toEditorUnits(_worldPos.y),
      z: toEditorUnits(_worldPos.z),
    },
  };
  view.setScaleHandleStyle?.('gizmo');
  view.setGizmoSpace?.(gizmoSpace);
  view.setTransformMode?.(transformMode);
  view.gizmo.setLocalRotation({
    x: THREE.MathUtils.radToDeg(_euler.x),
    y: THREE.MathUtils.radToDeg(_euler.y),
    z: THREE.MathUtils.radToDeg(_euler.z),
  });
  view.gizmo.update([state], state);
}

export function captureWeaponPartPose(node) {
  if (!node) return null;
  return {
    px: node.position.x,
    py: node.position.y,
    pz: node.position.z,
    qx: node.quaternion.x,
    qy: node.quaternion.y,
    qz: node.quaternion.z,
    qw: node.quaternion.w,
    sx: node.scale.x,
    sy: node.scale.y,
    sz: node.scale.z,
  };
}

export function restoreWeaponPartPose(node, pose) {
  if (!node || !pose) return;
  node.position.set(pose.px, pose.py, pose.pz);
  node.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
  node.scale.set(pose.sx, pose.sy, pose.sz);
}

function snapValue(value, step, enabled) {
  if (!enabled || !(step > 0)) return value;
  return Math.round(value / step) * step;
}

/**
 * Apply one gizmo sample to a preview node local pose.
 * Move deltas arrive in editor units.
 */
export function applyWeaponPartGizmoSample(node, startPose, drag, sample, {
  gizmoSpace = 'world',
  gridSnap = true,
  gridSize = 25,
  rotationSnapDegrees = 5,
  scaleSnapIncrement = 0.1,
  altKey = false,
} = {}) {
  if (!node || !startPose || !drag || !sample) return;
  restoreWeaponPartPose(node, startPose);
  const free = !gridSnap && !altKey;

  if (drag.type === 'move' && sample.deltaEditor != null) {
    const snapStep = altKey ? 1 : gridSize;
    let delta = sample.deltaEditor;
    if (!free) delta = snapValue(delta, snapStep, true);
    if (sample.dir && gizmoSpace === 'local') {
      _axis.set(sample.dir[0], sample.dir[1], sample.dir[2]).normalize();
      const parent = node.parent;
      if (parent) {
        parent.getWorldQuaternion(_worldQuat).invert();
        _axis.applyQuaternion(_worldQuat);
      }
      node.position.addScaledVector(_axis, toMeters(delta));
    } else {
      const axis = drag.axis;
      const worldDelta = new THREE.Vector3();
      worldDelta[axis] = toMeters(delta);
      const parent = node.parent;
      if (parent) {
        parent.getWorldQuaternion(_worldQuat).invert();
        worldDelta.applyQuaternion(_worldQuat);
      }
      node.position.add(worldDelta);
    }
    return;
  }

  if (drag.type === 'rotate' && sample.deltaDegrees != null) {
    const rotStep = rotationSnapDegrees ?? 5;
    const snapDeg = gridSnap && !altKey
      ? snapValue(sample.deltaDegrees, rotStep, true)
      : sample.deltaDegrees;
    _axis.set(drag.axis === 'x' ? 1 : 0, drag.axis === 'y' ? 1 : 0, drag.axis === 'z' ? 1 : 0);
    if (gizmoSpace !== 'local') {
      const parent = node.parent;
      if (parent) {
        parent.getWorldQuaternion(_worldQuat).invert();
        _axis.applyQuaternion(_worldQuat).normalize();
      }
    }
    _deltaQuat.setFromAxisAngle(_axis, THREE.MathUtils.degToRad(snapDeg));
    node.quaternion.multiply(_deltaQuat);
    return;
  }

  if (drag.type === 'scale' && sample.deltaEditor != null) {
    const snapStep = altKey ? 0.01 : (scaleSnapIncrement ?? 0.1);
    let delta = sample.deltaEditor / 100;
    if (!free) delta = snapValue(delta, snapStep, true);
    const axis = drag.axis;
    node.scale[axis] = Math.max(0.001, startPose[`s${axis}`] + delta);
  }
}

export function pickWeaponPartId(root, raycaster, actorIds) {
  if (!root || !raycaster) return null;
  const hits = raycaster.intersectObject(root, true);
  const ids = new Set(actorIds || []);
  for (const hit of hits) {
    let obj = hit.object;
    while (obj && obj !== root) {
      if (ids.has(obj.name)) return obj.name;
      obj = obj.parent;
    }
  }
  return null;
}

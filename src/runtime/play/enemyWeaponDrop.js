/**
 * Detach an Enemy weapon at its current world transform and let Play physics drop it.
 */
import * as THREE from 'three';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _box = new THREE.Box3();
const _meshBox = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _bodyPos = new THREE.Vector3();
const _bodyQuat = new THREE.Quaternion();

/** Visible weapon meshes only. Muzzle-flash Points park unused particles at y = -9999. */
function setWeaponMeshBox(hold) {
  _box.makeEmpty();
  hold.traverse((obj) => {
    if (!obj?.isMesh || obj.visible === false) return;
    let parent = obj.parent;
    while (parent && parent !== hold) {
      if (parent.visible === false) return;
      parent = parent.parent;
    }
    const geom = obj.geometry;
    if (!geom) return;
    if (!geom.boundingBox) geom.computeBoundingBox?.();
    if (!geom.boundingBox || geom.boundingBox.isEmpty()) return;
    _meshBox.copy(geom.boundingBox).applyMatrix4(obj.matrixWorld);
    _box.union(_meshBox);
  });
}

function holdOf(entry) {
  return entry?.weaponVisuals?.hold || entry?.weaponVisuals?.motion || null;
}

export function dropEnemyWeapon(entry, { scene, physics } = {}) {
  const hold = holdOf(entry);
  if (!hold || !scene || !physics?.spawnDroppedWeapon) return false;
  hold.updateMatrixWorld(true);
  hold.matrixWorld.decompose(_pos, _quat, _scale);
  scene.attach(hold);
  hold.updateMatrixWorld(true);
  setWeaponMeshBox(hold);
  if (_box.isEmpty()) {
    _center.copy(_pos);
    _size.set(0.08, 0.08, 0.16);
  } else {
    _box.getCenter(_center);
    _box.getSize(_size);
  }
  const id = `drop:${entry.actorId}`;
  const body = physics.spawnDroppedWeapon({
    id,
    position: { x: _center.x, y: _center.y, z: _center.z },
    rotation: { x: _quat.x, y: _quat.y, z: _quat.z, w: _quat.w },
    halfExtents: {
      x: Math.max(0.02, _size.x * 0.5),
      y: Math.max(0.02, _size.y * 0.5),
      z: Math.max(0.04, _size.z * 0.5),
    },
    mass: Math.min(2.5, Math.max(0.4, _size.x * _size.y * _size.z * 400)),
  });
  if (!body) return false;
  entry.droppedWeapon = {
    id,
    hold,
    offset: hold.position.clone().sub(_center),
  };
  return true;
}

export function syncDroppedWeapon(entry, physics) {
  const drop = entry?.droppedWeapon;
  const body = drop && physics?.getDroppedWeaponBody?.(drop.id);
  if (!drop?.hold || !body) return;
  const t = body.translation();
  const r = body.rotation();
  _bodyPos.set(t.x, t.y, t.z);
  _bodyQuat.set(r.x, r.y, r.z, r.w);
  drop.hold.quaternion.copy(_bodyQuat);
  drop.hold.position.copy(_bodyPos).add(drop.offset.clone().applyQuaternion(_bodyQuat));
}

export function disposeDroppedWeapon(entry, physics) {
  const drop = entry?.droppedWeapon;
  if (!drop) return;
  physics?.removeDroppedWeapon?.(drop.id);
  entry.droppedWeapon = null;
}

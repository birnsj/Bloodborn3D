/**
 * Bind Character Prefab sockets to named bones on the body mesh.
 * Attachments follow bone position and rotation. Bone / armature import scale
 * is ignored so authored socket scale stays in meters.
 */
import * as THREE from 'three';
import { applyLocalPose } from './characterPrefabHierarchy.js';

const _bonePos = new THREE.Vector3();
const _boneQuat = new THREE.Quaternion();
const _boneScale = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _localQuat = new THREE.Quaternion();
const _localScale = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _parentPos = new THREE.Vector3();
const _parentQuat = new THREE.Quaternion();
const _parentScale = new THREE.Vector3();
const _invParentQuat = new THREE.Quaternion();

export function listCharacterBoneNames(root) {
  const names = [];
  const seen = new Set();
  root?.traverse?.((obj) => {
    if (!obj?.isBone || !obj.name || seen.has(obj.name)) return;
    seen.add(obj.name);
    names.push(obj.name);
  });
  return names;
}

export function findCharacterBone(root, boneName) {
  const want = String(boneName || '').trim();
  if (!root || !want) return null;
  let found = null;
  root.traverse((obj) => {
    if (found || !obj?.isBone) return;
    if (obj.name === want) found = obj;
  });
  return found;
}

export function rememberSocketBindState(node, socket) {
  if (!node) return;
  const bone = String(socket?.bone || '').trim();
  node.userData.bbSocketBone = bone || null;
  node.userData.bbSocketLocal = {
    position: { ...(socket?.position || { x: 0, y: 0, z: 0 }) },
    rotation: { ...(socket?.rotation || { x: 0, y: 0, z: 0 }) },
    scale: { ...(socket?.scale || { x: 1, y: 1, z: 1 }) },
  };
}

function applyBoneBoundSocketPose(socketNode, bone, prefabRoot) {
  bone.updateWorldMatrix(true, false);
  bone.matrixWorld.decompose(_bonePos, _boneQuat, _boneScale);

  applyLocalPose(socketNode, socketNode.userData.bbSocketLocal);
  _localPos.copy(socketNode.position);
  _localQuat.copy(socketNode.quaternion);
  _localScale.copy(socketNode.scale);

  _worldPos.copy(_localPos).applyQuaternion(_boneQuat).add(_bonePos);
  _worldQuat.copy(_boneQuat).multiply(_localQuat);

  prefabRoot.updateWorldMatrix(true, false);
  prefabRoot.matrixWorld.decompose(_parentPos, _parentQuat, _parentScale);
  _invParentQuat.copy(_parentQuat).invert();
  socketNode.position.copy(_worldPos).sub(_parentPos).applyQuaternion(_invParentQuat);
  if (Math.abs(_parentScale.x) > 1e-8) socketNode.position.x /= _parentScale.x;
  if (Math.abs(_parentScale.y) > 1e-8) socketNode.position.y /= _parentScale.y;
  if (Math.abs(_parentScale.z) > 1e-8) socketNode.position.z /= _parentScale.z;
  socketNode.quaternion.copy(_invParentQuat).multiply(_worldQuat);
  socketNode.scale.copy(_localScale);
}

/**
 * Parent bone-bound socket nodes under `prefabRoot` and pose them on the body.
 * A missing bone keeps `socket.bone` and leaves the socket on its hierarchy parent.
 * @returns {{ missing: { socketId: string, bone: string }[] }}
 */
export function bindCharacterPrefabSocketsToBones({
  prefabRoot,
  characterMesh,
  sockets,
} = {}) {
  const missing = [];
  if (!prefabRoot) return { missing };
  for (const socket of sockets || []) {
    if (!socket?.id) continue;
    const node = prefabRoot.getObjectByName(socket.id);
    if (!node) continue;
    rememberSocketBindState(node, socket);
    const boneName = node.userData.bbSocketBone;
    if (!boneName) {
      node.userData.bbBoneBound = false;
      node.userData.bbMissingBone = null;
      continue;
    }
    const bone = characterMesh ? findCharacterBone(characterMesh, boneName) : null;
    if (!bone) {
      node.userData.bbBoneBound = false;
      node.userData.bbMissingBone = boneName;
      missing.push({ socketId: socket.id, bone: boneName });
      applyLocalPose(node, node.userData.bbSocketLocal);
      continue;
    }
    node.userData.bbBoneBound = true;
    node.userData.bbMissingBone = null;
    if (node.parent !== prefabRoot) prefabRoot.add(node);
    applyBoneBoundSocketPose(node, bone, prefabRoot);
  }
  return { missing };
}

export function updateCharacterPrefabBoneBinds(prefabRoot, characterMesh) {
  if (!prefabRoot || !characterMesh) return;
  const bound = [];
  prefabRoot.traverse((node) => {
    if (node.userData?.bbBoneBound && node.userData?.bbSocketBone) bound.push(node);
  });
  for (const node of bound) {
    const bone = findCharacterBone(characterMesh, node.userData.bbSocketBone);
    if (!bone) {
      node.userData.bbBoneBound = false;
      node.userData.bbMissingBone = node.userData.bbSocketBone;
      continue;
    }
    applyBoneBoundSocketPose(node, bone, prefabRoot);
  }
}

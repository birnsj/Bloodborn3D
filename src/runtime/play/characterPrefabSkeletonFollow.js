/**
 * Compatible Character Prefab skeletal extras follow the body skeleton.
 * Compatibility uses original rest poses captured before animation.
 * One body mixer poses the body; extras copy that pose. No retargeting.
 */
import * as THREE from 'three';

const POS_EPS = 1e-4;
const SCALE_EPS = 1e-4;
const QUAT_EPS = 1e-5;

const _invRoot = new THREE.Matrix4();
const _bodyInRoot = new THREE.Matrix4();

function collectBones(root) {
  const bones = [];
  root?.traverse?.((obj) => {
    if (obj?.isBone && obj.name) bones.push(obj);
  });
  return bones;
}

function parentNameOf(bone) {
  return bone?.parent?.name || '';
}

function armatureScaleOf(root) {
  const bones = collectBones(root);
  if (!bones.length) return null;
  let node = bones[0];
  while (node.parent?.isBone) node = node.parent;
  const armature = node.parent;
  if (!armature) return { x: 1, y: 1, z: 1 };
  return { x: armature.scale.x, y: armature.scale.y, z: armature.scale.z };
}

function boneIndex(root) {
  const map = new Map();
  root?.traverse?.((obj) => {
    if (obj?.isBone && obj.name && !map.has(obj.name)) map.set(obj.name, obj);
  });
  return map;
}

function nearly(a, b, eps) {
  return Math.abs((Number(a) || 0) - (Number(b) || 0)) <= eps;
}

function quatMatch(a, b) {
  const dot = Math.abs(
    (a?.x || 0) * (b?.x || 0)
    + (a?.y || 0) * (b?.y || 0)
    + (a?.z || 0) * (b?.z || 0)
    + (a?.w || 0) * (b?.w || 0),
  );
  return 1 - dot <= QUAT_EPS;
}

/** Snapshot local bone rest TRS, parents, and armature scale. */
export function captureSkeletonRest(root) {
  if (!root) return null;
  const bones = {};
  const seen = new Set();
  for (const bone of collectBones(root)) {
    if (seen.has(bone.name)) continue;
    seen.add(bone.name);
    bones[bone.name] = {
      parentName: parentNameOf(bone),
      position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
      quaternion: {
        x: bone.quaternion.x,
        y: bone.quaternion.y,
        z: bone.quaternion.z,
        w: bone.quaternion.w,
      },
      scale: { x: bone.scale.x, y: bone.scale.y, z: bone.scale.z },
    };
  }
  if (!Object.keys(bones).length) return null;
  const rest = { bones, armatureScale: armatureScaleOf(root) };
  root.userData.bbSkeletonRest = rest;
  return rest;
}

export function ensureSkeletonRest(root) {
  if (!root) return null;
  if (root.userData?.bbSkeletonRest) return root.userData.bbSkeletonRest;
  return captureSkeletonRest(root);
}

/**
 * Exact rest-pose match: same bone names, parents, local TRS, and armature scale.
 * @returns {boolean}
 */
export function skeletonsCompatible(bodyRest, extraRest) {
  if (!bodyRest?.bones || !extraRest?.bones) return false;
  const bodyNames = Object.keys(bodyRest.bones).sort();
  const extraNames = Object.keys(extraRest.bones).sort();
  if (bodyNames.length !== extraNames.length) return false;
  for (let i = 0; i < bodyNames.length; i += 1) {
    if (bodyNames[i] !== extraNames[i]) return false;
  }
  const bodyScale = bodyRest.armatureScale;
  const extraScale = extraRest.armatureScale;
  if (bodyScale && extraScale) {
    if (
      !nearly(bodyScale.x, extraScale.x, SCALE_EPS)
      || !nearly(bodyScale.y, extraScale.y, SCALE_EPS)
      || !nearly(bodyScale.z, extraScale.z, SCALE_EPS)
    ) {
      return false;
    }
  } else if (bodyScale || extraScale) {
    return false;
  }
  for (const name of bodyNames) {
    const body = bodyRest.bones[name];
    const extra = extraRest.bones[name];
    if (body.parentName !== extra.parentName) return false;
    if (
      !nearly(body.position.x, extra.position.x, POS_EPS)
      || !nearly(body.position.y, extra.position.y, POS_EPS)
      || !nearly(body.position.z, extra.position.z, POS_EPS)
    ) {
      return false;
    }
    if (!quatMatch(body.quaternion, extra.quaternion)) return false;
    if (
      !nearly(body.scale.x, extra.scale.x, SCALE_EPS)
      || !nearly(body.scale.y, extra.scale.y, SCALE_EPS)
      || !nearly(body.scale.z, extra.scale.z, SCALE_EPS)
    ) {
      return false;
    }
  }
  return true;
}

function extraMeshRoot(actorNode) {
  if (!actorNode) return null;
  return actorNode.children.find((child) => !child.userData?.bbCharacterPrefabNode) || null;
}

function hasSocketAncestor(node) {
  let current = node;
  while (current) {
    if (current.userData?.bbCharacterPrefabSocket) return true;
    current = current.parent;
  }
  return false;
}

function alignCompatibleExtraToBody(actorNode, extraRoot, characterMesh, prefabRoot) {
  if (!actorNode || !extraRoot || !characterMesh || !prefabRoot) return;
  if (hasSocketAncestor(actorNode)) return;
  prefabRoot.updateWorldMatrix(true, false);
  characterMesh.updateWorldMatrix(true, false);
  _invRoot.copy(prefabRoot.matrixWorld).invert();
  _bodyInRoot.copy(_invRoot).multiply(characterMesh.matrixWorld);
  _bodyInRoot.decompose(extraRoot.position, extraRoot.quaternion, extraRoot.scale);
}

/**
 * Validate each skeletal extra once against the body rest pose and cache the bone map.
 */
export function bindCharacterPrefabSkeletalFollow(prefabRoot, characterMesh) {
  if (!prefabRoot) return;
  const bodyRest = characterMesh ? ensureSkeletonRest(characterMesh) : null;
  prefabRoot.traverse((node) => {
    if (!node.userData?.bbCharacterPrefabMesh) return;
    const extraRoot = extraMeshRoot(node);
    const extraRest = extraRoot ? ensureSkeletonRest(extraRoot) : null;
    if (!extraRest) {
      node.userData.bbSkeletonFollow = null;
      node.userData.bbSkeletonIncompatible = false;
      return;
    }
    if (!characterMesh || !bodyRest) {
      node.userData.bbSkeletonFollow = { pending: true, extraRoot };
      node.userData.bbSkeletonIncompatible = false;
      return;
    }
    const compatible = skeletonsCompatible(bodyRest, extraRest);
    const mapping = [];
    if (compatible) {
      const bodyBones = boneIndex(characterMesh);
      const extraBones = boneIndex(extraRoot);
      for (const name of Object.keys(extraRest.bones)) {
        const extraBone = extraBones.get(name);
        const bodyBone = bodyBones.get(name);
        if (extraBone && bodyBone) mapping.push({ extraBone, bodyBone });
      }
    }
    node.userData.bbSkeletonFollow = {
      pending: false,
      compatible,
      bodyId: characterMesh.uuid,
      mapping,
      extraRoot,
    };
    node.userData.bbSkeletonIncompatible = !compatible;
  });
}

function followNeedsBind(prefabRoot, characterMesh) {
  let needs = false;
  prefabRoot.traverse((node) => {
    if (needs || !node.userData?.bbCharacterPrefabMesh) return;
    const extraRoot = extraMeshRoot(node);
    if (!extraRoot || !ensureSkeletonRest(extraRoot)) return;
    const state = node.userData.bbSkeletonFollow;
    if (!state || state.pending || state.extraRoot !== extraRoot) {
      needs = true;
      return;
    }
    if (characterMesh && state.bodyId !== characterMesh.uuid) needs = true;
  });
  return needs;
}

/**
 * Copy the body pose onto compatible extras and match the seated body root.
 * Authored actor Location / Rotation / Scale stay on the Prefab node.
 */
export function updateCharacterPrefabSkeletalFollow(prefabRoot, characterMesh) {
  if (!prefabRoot) return;
  if (followNeedsBind(prefabRoot, characterMesh)) {
    bindCharacterPrefabSkeletalFollow(prefabRoot, characterMesh);
  }
  if (!characterMesh) return;
  prefabRoot.traverse((node) => {
    const state = node.userData?.bbSkeletonFollow;
    if (!state?.compatible || !state.extraRoot) return;
    alignCompatibleExtraToBody(node, state.extraRoot, characterMesh, prefabRoot);
    for (const pair of state.mapping || []) {
      pair.extraBone.position.copy(pair.bodyBone.position);
      pair.extraBone.quaternion.copy(pair.bodyBone.quaternion);
      pair.extraBone.scale.copy(pair.bodyBone.scale);
    }
  });
}

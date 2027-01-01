/**
 * World AABB for character preview / seating.
 * Meshy rigged GLBs: POSITION is already meters; Armature scale ~0.01 is for cm bones.
 * Applying that scale to bind-pose geometry makes the AABB ~100× too small, so seating
 * then scales the root ~100× and the skinned character looks enormous.
 */

import * as THREE from 'three';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _unit = new THREE.Vector3(1, 1, 1);
const _mat = new THREE.Matrix4();
const _meshBox = new THREE.Box3();

/** Names that mark weapon, muzzle-flash, or Character Prefab attachment trees. */
const HITSCAN_SKIP_NAMES = new Set([
  'PlayerPawn.weaponHold',
  'PlayerPawn.weaponMotion',
  'equipped-weapon-anim',
  'equipped-weapon-grip',
  'equipped-weapon-muzzle-flash',
  'character-prefab',
]);

function unionCharacterMesh(obj, box) {
  if (!obj.isMesh || !obj.geometry) return;
  const geo = obj.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingBox) return;

  obj.matrixWorld.decompose(_pos, _quat, _scale);
  const uniform = (
    Math.abs(_scale.x) + Math.abs(_scale.y) + Math.abs(_scale.z)
  ) / 3;
  // Ignore Meshy cm→m Armature scale on skinned bind-pose meter geometry.
  const useUnitScale = obj.isSkinnedMesh && uniform > 0 && uniform < 0.05;
  _mat.compose(_pos, _quat, useUnitScale ? _unit : _scale);

  _meshBox.copy(geo.boundingBox).applyMatrix4(_mat);
  box.union(_meshBox);
}

/**
 * @param {import('three').Object3D|null|undefined} object
 * @returns {THREE.Box3}
 */
export function computeCharacterMeshBounds(object) {
  const box = new THREE.Box3();
  if (!object) return box;
  object.updateMatrixWorld(true);

  object.traverse((obj) => {
    unionCharacterMesh(obj, box);
  });
  return box;
}

function hitscanSkip(obj) {
  if (!obj || obj.visible === false) return true;
  if (HITSCAN_SKIP_NAMES.has(obj.name)) return true;
  if (obj.userData?.bbEquippedWeaponVisual) return true;
  return false;
}

function walkHitscanMeshes(obj, box) {
  if (hitscanSkip(obj)) return;
  unionCharacterMesh(obj, box);
  const children = obj.children;
  if (!children) return;
  for (let i = 0; i < children.length; i += 1) {
    walkHitscanMeshes(children[i], box);
  }
}

/**
 * Hitscan AABB for the character the designer sees.
 * Weapons, parked muzzle Points, helpers, and Character Prefab attachments stay out.
 * @param {import('three').Object3D|null|undefined} object
 * @returns {THREE.Box3}
 */
export function computeHitscanCharacterBounds(object) {
  const box = new THREE.Box3();
  if (!object) return box;
  object.updateMatrixWorld(true);
  walkHitscanMeshes(object, box);
  return box;
}

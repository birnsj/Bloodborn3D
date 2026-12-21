import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyRagdollWorldPoseToBone,
  boneNameMatchesAlias,
  buildRagdollLinks,
  collectSpineChainFromHips,
  collisionGroupsForPart,
  computeRagdollFloorY,
  buildStandingRagdollCollisionHelpers,
  createRagdollCollisionHelperGroup,
  diagnoseRagdollSetup,
  findRagdollBone,
  measureRagdollWorldExtents,
  packCollisionGroups,
  RAGDOLL_BONE_ALIASES,
  RAGDOLL_GROUP_GROUND,
  RAGDOLL_GROUP_LIMB_L,
  RAGDOLL_GROUP_LIMB_R,
  RAGDOLL_GROUP_TORSO,
  ragdollHeightRadiusScale,
  ragdollJointKind,
  resolveDeathImpulse,
  resolveImpulseTargetKey,
  resolveRagdollBones,
} from '../editor/meshy/previewRagdoll.js';

function bone(name, parent = null) {
  const b = new THREE.Bone();
  b.name = name;
  if (parent) parent.add(b);
  return b;
}

/** Mixamo-style fallback chain. */
function makeMixamoLike() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  root.add(armature);
  const hips = bone('mixamorigHips', armature);
  const spine = bone('mixamorigSpine', hips);
  const spine2 = bone('mixamorigSpine2', spine);
  const neck = bone('mixamorigNeck', spine2);
  bone('mixamorigHead', neck);
  const lUp = bone('mixamorigLeftUpLeg', hips);
  const lLeg = bone('mixamorigLeftLeg', lUp);
  bone('mixamorigLeftFoot', lLeg);
  const rUp = bone('mixamorigRightUpLeg', hips);
  const rLeg = bone('mixamorigRightLeg', rUp);
  bone('mixamorigRightFoot', rLeg);
  const lArm = bone('mixamorigLeftArm', spine2);
  const lFore = bone('mixamorigLeftForeArm', lArm);
  bone('mixamorigLeftHand', lFore);
  const rArm = bone('mixamorigRightArm', spine2);
  const rFore = bone('mixamorigRightForeArm', rArm);
  bone('mixamorigRightHand', rFore);
  return root;
}

/** Tripo-native: BoneRoot → Hip → Waist → Spine01 + L_/R_ limbs. */
function makeTripoLike() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  root.add(armature);
  const boneRoot = bone('BoneRoot', armature);
  const hip = bone('Hip', boneRoot);
  const waist = bone('Waist', hip);
  const spine01 = bone('Spine01', waist);
  const neck = bone('Neck', spine01);
  bone('Head', neck);
  const lClav = bone('L_Clavicle', spine01);
  const lArm = bone('L_Upperarm', lClav);
  const lFore = bone('L_Forearm', lArm);
  bone('L_Hand', lFore);
  const rClav = bone('R_Clavicle', spine01);
  const rArm = bone('R_Upperarm', rClav);
  const rFore = bone('R_Forearm', rArm);
  bone('R_Hand', rFore);
  const lThigh = bone('L_Thigh', hip);
  const lCalf = bone('L_Calf', lThigh);
  bone('L_Foot', lCalf);
  const rThigh = bone('R_Thigh', hip);
  const rCalf = bone('R_Calf', rThigh);
  bone('R_Foot', rCalf);
  return root;
}

/** Unreal-like lowercase chain. */
function makeUnrealLike() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  root.add(armature);
  const pelvis = bone('pelvis', armature);
  const spine = bone('spine_01', pelvis);
  const spine2 = bone('spine_02', spine);
  const neck = bone('neck_01', spine2);
  bone('head', neck);
  const lClav = bone('clavicle_l', spine2);
  const lArm = bone('upperarm_l', lClav);
  const lFore = bone('lowerarm_l', lArm);
  bone('hand_l', lFore);
  const rClav = bone('clavicle_r', spine2);
  const rArm = bone('upperarm_r', rClav);
  const rFore = bone('lowerarm_r', rArm);
  bone('hand_r', rFore);
  const lThigh = bone('thigh_l', pelvis);
  const lCalf = bone('calf_l', lThigh);
  bone('foot_l', lCalf);
  const rThigh = bone('thigh_r', pelvis);
  const rCalf = bone('calf_r', rThigh);
  bone('foot_r', rCalf);
  return root;
}

/** Meshy meshyrig: Hips → Spine02 → Spine01 → Spine → shoulders/neck. */
function makeMeshyLike() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.scale.setScalar(0.01);
  root.add(armature);
  const hips = bone('Hips', armature);
  const spine02 = bone('Spine02', hips);
  const spine01 = bone('Spine01', spine02);
  const spine = bone('Spine', spine01);
  const neck = bone('neck', spine);
  bone('Head', neck);
  const lSh = bone('LeftShoulder', spine);
  const lArm = bone('LeftArm', lSh);
  const lFore = bone('LeftForeArm', lArm);
  bone('LeftHand', lFore);
  const rSh = bone('RightShoulder', spine);
  const rArm = bone('RightArm', rSh);
  const rFore = bone('RightForeArm', rArm);
  bone('RightHand', rFore);
  const lUp = bone('LeftUpLeg', hips);
  const lLeg = bone('LeftLeg', lUp);
  bone('LeftFoot', lLeg);
  const rUp = bone('RightUpLeg', hips);
  const rLeg = bone('RightLeg', rUp);
  bone('RightFoot', rLeg);
  return root;
}

describe('previewRagdoll bone resolve', () => {
  it('finds Mixamo-prefixed bones by alias', () => {
    const root = makeMixamoLike();
    expect(findRagdollBone(root, ['Hips'])?.name).toBe('mixamorigHips');
    expect(findRagdollBone(root, ['LeftUpLeg'])?.name).toBe('mixamorigLeftUpLeg');
    expect(boneNameMatchesAlias('LeftForeArm', 'LeftArm')).toBe(false);
    expect(boneNameMatchesAlias('mixamorigLeftArm', 'LeftArm')).toBe(true);
  });

  it('builds torso and limb links when bones exist', () => {
    const bones = resolveRagdollBones(makeMixamoLike());
    const links = buildRagdollLinks(bones);
    expect(links.some((l) => l.parentKey === 'hips' && l.childKey === 'spine')).toBe(true);
    expect(links.some((l) => l.parentKey === 'leftUpperLeg' && l.childKey === 'leftLowerLeg')).toBe(true);
    expect(links.some((l) => l.parentKey === 'spine2' && l.childKey === 'leftUpperArm')).toBe(true);
    expect(links.length).toBeGreaterThanOrEqual(10);
  });

  it('follows Meshy meshyrig spine and shoulders', () => {
    const root = makeMeshyLike();
    const hips = findRagdollBone(root, ['Hips']);
    expect(collectSpineChainFromHips(hips).map((b) => b.name)).toEqual([
      'Spine02', 'Spine01', 'Spine',
    ]);
    const bones = resolveRagdollBones(root);
    expect(bones.spine?.name).toBe('Spine02');
    expect(bones.spine1?.name).toBe('Spine01');
    expect(bones.spine2?.name).toBe('Spine');
    expect(bones.leftShoulder?.name).toBe('LeftShoulder');
    const links = buildRagdollLinks(bones, { includeHands: false });
    expect(links.some((l) => l.parentKey === 'hips' && l.childKey === 'spine')).toBe(true);
    expect(links.some((l) => l.parentKey === 'spine' && l.childKey === 'spine1')).toBe(true);
    expect(links.some((l) => l.parentKey === 'spine1' && l.childKey === 'spine2')).toBe(true);
    expect(links.some((l) => l.parentKey === 'spine2' && l.childKey === 'leftShoulder')).toBe(true);
    expect(links.some((l) => l.parentKey === 'leftShoulder' && l.childKey === 'leftUpperArm')).toBe(true);
    expect(links.some((l) => l.childKey === 'leftHand')).toBe(true);
  });

  it('resolves Tripo-native Hip (not BoneRoot) and builds links', () => {
    const root = makeTripoLike();
    const bones = resolveRagdollBones(root);
    expect(bones.hips?.name).toBe('Hip');
    expect(bones.hips?.name).not.toBe('BoneRoot');
    expect(collectSpineChainFromHips(bones.hips).map((b) => b.name)).toEqual([
      'Waist', 'Spine01',
    ]);
    expect(bones.spine?.name).toBe('Waist');
    expect(bones.spine2?.name).toBe('Spine01');
    expect(bones.leftUpperArm?.name).toBe('L_Upperarm');
    expect(bones.leftUpperLeg?.name).toBe('L_Thigh');
    const links = buildRagdollLinks(bones, { includeHands: false });
    expect(links.length).toBeGreaterThanOrEqual(10);
    expect(diagnoseRagdollSetup(root)).toMatchObject({ ok: true, hipsName: 'Hip' });
  });

  it('resolves Unreal-like pelvis / thigh_l bones', () => {
    const root = makeUnrealLike();
    const bones = resolveRagdollBones(root);
    expect(bones.hips?.name).toBe('pelvis');
    expect(bones.leftUpperLeg?.name).toBe('thigh_l');
    expect(bones.leftUpperArm?.name).toBe('upperarm_l');
    const links = buildRagdollLinks(bones, { includeHands: false });
    expect(links.length).toBeGreaterThanOrEqual(10);
    expect(diagnoseRagdollSetup(root).ok).toBe(true);
  });

  it('diagnoses missing hips for unsupported skeletons', () => {
    const root = new THREE.Group();
    const armature = new THREE.Group();
    root.add(armature);
    bone('Root', armature);
    bone('Bone.001', armature);
    const diag = diagnoseRagdollSetup(root);
    expect(diag.ok).toBe(false);
    expect(diag.reason).toMatch(/hips/i);
    expect(RAGDOLL_BONE_ALIASES.hips).toContain('Hip');
    expect(RAGDOLL_BONE_ALIASES.leftUpperLeg).toContain('L_Thigh');
  });

  it('keeps hands with the arms and can omit feet and scale radii', () => {
    const bones = resolveRagdollBones(makeMixamoLike());
    const links = buildRagdollLinks(bones, {
      includeHands: false,
      includeFeet: false,
      radiusScale: 2,
    });
    expect(links.some((l) => l.childKey === 'leftHand')).toBe(true);
    expect(links.some((l) => l.childKey === 'leftFoot')).toBe(false);
    const hipsSpine = links.find((l) => l.parentKey === 'hips' && l.childKey === 'spine');
    expect(hipsSpine.radius).toBeCloseTo(0.14);
  });

  it('can omit arms and head', () => {
    const bones = resolveRagdollBones(makeMixamoLike());
    const links = buildRagdollLinks(bones, {
      includeArms: false,
      includeHead: false,
    });
    expect(links.some((l) => (
      l.childKey.includes('Arm')
      || l.childKey.includes('Hand')
      || l.childKey.includes('Shoulder')
    ))).toBe(false);
    expect(links.some((l) => l.childKey === 'head' || l.childKey === 'neck')).toBe(false);
  });

  it('uses limb↔torso and opposite-limb collision groups', () => {
    expect(ragdollJointKind('leftUpperLeg', 'leftLowerLeg')).toBe('knee');
    expect(ragdollJointKind('leftUpperArm', 'leftLowerArm')).toBe('elbow');
    expect(ragdollJointKind('leftLowerLeg', 'leftFoot')).toBe('ankle');
    expect(ragdollJointKind('spine', 'spine1')).toBe('spineBend');
    expect(collisionGroupsForPart('hips', false)).toBe(
      packCollisionGroups(RAGDOLL_GROUP_TORSO, RAGDOLL_GROUP_GROUND),
    );
    expect(collisionGroupsForPart('hips', true)).toBe(
      packCollisionGroups(
        RAGDOLL_GROUP_TORSO,
        RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_LIMB_L | RAGDOLL_GROUP_LIMB_R,
      ),
    );
    expect(collisionGroupsForPart('leftUpperArm', true)).toBe(
      packCollisionGroups(
        RAGDOLL_GROUP_LIMB_L,
        RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_TORSO | RAGDOLL_GROUP_LIMB_R,
      ),
    );
    expect(collisionGroupsForPart('rightUpperLeg', true)).toBe(
      packCollisionGroups(
        RAGDOLL_GROUP_LIMB_R,
        RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_TORSO | RAGDOLL_GROUP_LIMB_L,
      ),
    );
    expect(collisionGroupsForPart('rightUpperLeg', false)).toBe(
      packCollisionGroups(RAGDOLL_GROUP_LIMB_R, RAGDOLL_GROUP_GROUND),
    );
  });

  it('builds wireframe collision helpers for capsules and floor', () => {
    const group = createRagdollCollisionHelperGroup(
      [
        { key: 'hips', shape: 'ball', radius: 0.05 },
        {
          key: 'leftUpperLeg',
          shape: 'capsule',
          radius: 0.04,
          halfHeight: 0.08,
          midLocal: new THREE.Vector3(0, 0.1, 0),
          capsuleRot: new THREE.Quaternion(),
        },
      ],
      { floorY: 0, floorHalf: 0.2 },
    );
    expect(group.children.length).toBeGreaterThanOrEqual(3);
    expect(group.getObjectByName('bbRagdollColFloor')).toBeTruthy();
    expect(group.getObjectByName('bbRagdollColPivot_hips')).toBeTruthy();
  });

  it('builds standing collision helpers from a posed skeleton without Rapier', () => {
    const root = makeMixamoLike();
    root.updateMatrixWorld(true);
    const helpers = buildStandingRagdollCollisionHelpers(root, {
      includeArms: true,
      includeHead: true,
      includeFeet: true,
    });
    expect(helpers).toBeTruthy();
    expect(helpers.name).toBe('bbRagdollStandingCollisionHelpers');
    expect(helpers.getObjectByName('bbRagdollColFloor')).toBeTruthy();
    expect(helpers.getObjectByName('bbRagdollColPivot_hips')).toBeTruthy();
    expect(helpers.getObjectByName('bbRagdollColPivot_leftHand')).toBeTruthy();
    expect(helpers.children.length).toBeGreaterThan(4);
  });

  it('marks ankle and spine links as hinged on a full meshyrig', () => {
    const bones = resolveRagdollBones(makeMeshyLike());
    const links = buildRagdollLinks(bones);
    expect(links.some((l) => l.joint === 'ankle')).toBe(true);
    expect(links.some((l) => l.joint === 'spineBend')).toBe(true);
    expect(links.some((l) => l.joint === 'knee')).toBe(true);
  });

  it('measures floor and height in bone world space (includes Armature scale)', () => {
    const root = makeMeshyLike();
    root.updateMatrixWorld(true);
    const bones = resolveRagdollBones(root);
    const extents = measureRagdollWorldExtents(bones);
    expect(extents).toBeTruthy();
    expect(extents.height).toBeGreaterThan(0);
    // Armature 0.01 → world height is ~cm values × 0.01, not raw cm.
    expect(extents.height).toBeLessThan(5);
    const floorY = computeRagdollFloorY(bones);
    expect(floorY).toBeLessThanOrEqual(extents.minY + 1e-6);
    expect(ragdollHeightRadiusScale(1.7)).toBeCloseTo(1);
    expect(ragdollHeightRadiusScale(3.4)).toBeCloseTo(2);
  });

  it('writes physics poses without baking Armature scale into bone.scale', () => {
    const root = makeMeshyLike();
    const hips = findRagdollBone(root, ['Hips']);
    hips.position.set(0, 100, 0); // cm under Armature 0.01 → 1 m world
    root.updateMatrixWorld(true);
    const bindScale = hips.scale.clone();
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    hips.getWorldPosition(worldPos);
    hips.getWorldQuaternion(worldQuat);
    // Nudge like a physics step.
    worldPos.y += 0.05;
    applyRagdollWorldPoseToBone(hips, worldPos, worldQuat, bindScale);
    root.updateMatrixWorld(true);
    expect(hips.scale.x).toBeCloseTo(bindScale.x);
    expect(hips.scale.y).toBeCloseTo(bindScale.y);
    expect(hips.scale.z).toBeCloseTo(bindScale.z);
    const after = new THREE.Vector3();
    hips.getWorldPosition(after);
    expect(after.y).toBeCloseTo(worldPos.y, 4);
    // World scale must still reflect Armature 0.01 (not explode to ~1).
    const worldScale = new THREE.Vector3();
    hips.getWorldScale(worldScale);
    expect(worldScale.y).toBeCloseTo(0.01, 3);
  });

  it('resolves directed death impulse and target fallbacks', () => {
    expect(resolveDeathImpulse({
      impulseStrength: 1,
      impulseUpBias: 0.5,
      impulseAim: 'forward',
    })).toEqual({ x: 0, y: 0.5, z: 1 });
    const entries = new Map([
      ['hips', { key: 'hips' }],
      ['spine', { key: 'spine' }],
    ]);
    expect(resolveImpulseTargetKey(entries, 'chest')).toBe('spine');
    expect(resolveImpulseTargetKey(entries, 'hips')).toBe('hips');
    const limbs = new Map([
      ['hips', { key: 'hips' }],
      ['leftUpperArm', { key: 'leftUpperArm' }],
      ['rightUpperLeg', { key: 'rightUpperLeg' }],
    ]);
    expect(resolveImpulseTargetKey(limbs, 'leftArm')).toBe('leftUpperArm');
    expect(resolveImpulseTargetKey(limbs, 'rightLeg')).toBe('rightUpperLeg');
  });

  it('skips links when skeleton is incomplete', () => {
    const root = new THREE.Group();
    const hips = bone('Hips', root);
    bone('Spine', hips);
    const bones = resolveRagdollBones(root);
    const links = buildRagdollLinks(bones);
    expect(links).toEqual([
      expect.objectContaining({ parentKey: 'hips', childKey: 'spine' }),
    ]);
  });
});

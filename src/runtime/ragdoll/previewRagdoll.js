/**
 * Characters-preview ragdoll for humanoid Auto-rig skeletons.
 *
 * Supported naming (same vocabulary as adaptClipToSkeleton / detectSkeletonRig):
 * - Meshy meshyrig / Mixamo (+ mixamorig* prefix)
 * - Tripo-native (Hip / BoneRoot, Waist, L_/R_ limbs)
 * - Unity-like (LeftUpperArm / LeftUpperLeg) and Unreal-like (pelvis, thigh_l, …)
 *
 * meshyrig facts (from Meshy + our GLBs):
 * - Armature scale ~0.01 (cm bones → meter world)
 * - Spine: Hips → Spine02 → Spine01 → Spine → neck / LeftShoulder / RightShoulder
 *
 * Sim rules (keep simple until the limp looks right):
 * - Physics in bone world meters (Armature 0.01 + import height wrap included)
 * - Floor Y + capsule radii from that same bone space (not computePreviewBounds)
 * - Sync writes physics pos/rot into bones using parent world scale × bind local scale
 *   (unit-scale world compose tears Meshy skin / IBMs — “explode into polys”)
 * - Never bake Armature scale into bone.scale
 * - Selective body collision (limbs vs torso); contacts off between linked pairs
 * - Human template: hinged hips/shoulders/spine/knees/elbows/ankles
 * - Optional wireframe collision helpers (Show collision)
 */

import * as THREE from 'three';
import { RAPIER } from '../physics/rapierModule.js';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  normalizeCharacterRagdoll,
} from '../../characters/characterSchema.js';
import { ensureRapier } from '../PhysicsWorld.js';
import {
  addRagdollEnvironmentColliders,
  propUnstickOffset,
} from './ragdollEnvironmentColliders.js';
import {
  armElevationFromDir,
  buildCharacterBasis,
  lookupRagdollLinkTemplate,
  ragdollPartDensityMul,
  resolveHingeAxisWorld,
  resolveRagdollLinkTemplate,
  resolveRuntimeRagdollLinkTemplate,
} from './ragdollHumanTemplate.js';
import {
  LINK_RADIUS_DENSITY,
  collisionGroupsForPart,
  groundCollisionGroups,
  resolveRagdollBones,
  buildRagdollLinks,
  resolveDeathImpulse,
  resolveImpulseTargetKey,
  boneWorldPos,
  boneTipWorld,
  RAGDOLL_BODY_MASS_KG,
  RAGDOLL_SHOVE_SPEED_PER_UNIT,
  RAGDOLL_TUMBLE_SPIN_PER_UNIT,
  RAGDOLL_SETTLE_FRAMES,
  RAGDOLL_SETTLE_ANG_DRAG,
  RAGDOLL_SETTLE_STILL_SPEED,
  RAGDOLL_SETTLE_STILL_SECONDS,
  normalizeRagdollMass,
  RAGDOLL_REFERENCE_HEIGHT_M,
  measureRagdollWorldExtents,
  computeRagdollFloorY,
  ragdollHeightRadiusScale,
} from './ragdollRig.js';
import {
  createRagdollCollisionHelperGroup,
  disposeRagdollCollisionHelperGroup,
} from './ragdollCollisionHelpers.js';

// Public surface is unchanged: rig setup and collision helpers live in their own modules.
export * from './ragdollRig.js';
export * from './ragdollCollisionHelpers.js';


function worldToBodyLocal(body, worldPoint) {
  const t = body.translation();
  const r = body.rotation();
  const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  const local = worldPoint.clone().sub(new THREE.Vector3(t.x, t.y, t.z));
  local.applyQuaternion(q.clone().invert());
  return { x: local.x, y: local.y, z: local.z };
}

function worldDirToBodyLocal(body, worldDir) {
  const r = body.rotation();
  const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  const local = worldDir.clone().applyQuaternion(q.clone().invert());
  if (local.lengthSq() < 1e-10) return { x: 1, y: 0, z: 0 };
  local.normalize();
  return { x: local.x, y: local.y, z: local.z };
}

/**
 * Give both bodies the same joint reference frame (X = hinge axis) as seen in the spawn pose,
 * so the hinge angle starts at 0 and limits are relative to that pose.
 */
function alignHingeZeroToSpawnPose(joint, parentBody, childBody, anchor1, anchor2, axisWorld) {
  const frame = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    axisWorld.clone().normalize(),
  );
  const local = (body) => {
    const r = body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w).invert().multiply(frame);
    return { x: q.x, y: q.y, z: q.z, w: q.w };
  };
  joint.setLocalFrame1(anchor1, local(parentBody));
  joint.setLocalFrame2(anchor2, local(childBody));
}

/**
 * Current arm elevation and serial shoulder-hinge counts for pose-aware limits.
 * @param {Record<string, THREE.Bone|null|undefined>} bones
 * @param {{ right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3 }|null} [basis]
 */
export function measureRagdollShoulderPose(bones, basis = null) {
  const b = basis || buildCharacterBasis(bones?.hips);
  const elevationBySide = { left: 0, right: 0 };
  const hingeCountBySide = { left: 0, right: 0 };
  for (const side of ['left', 'right']) {
    const upper = bones?.[`${side}UpperArm`];
    if (!upper) continue;
    const lower = bones?.[`${side}LowerArm`];
    const from = boneWorldPos(upper);
    const to = lower ? boneWorldPos(lower) : boneTipWorld(upper);
    elevationBySide[side] = armElevationFromDir(to.sub(from), b, side);
  }
  const links = buildRagdollLinks(bones || {}, {});
  for (const link of links) {
    const t = lookupRagdollLinkTemplate(link.parentKey, link.childKey);
    if (t.role === 'shoulder' && (t.side === 'left' || t.side === 'right')) {
      hingeCountBySide[t.side] += 1;
    }
  }
  if (hingeCountBySide.left < 1) hingeCountBySide.left = 1;
  if (hingeCountBySide.right < 1) hingeCountBySide.right = 1;
  return { elevationBySide, hingeCountBySide };
}


/**
 * Write a physics world pose onto a bone without destroying Meshy Armature scale.
 * Target world matrix = T(physics) · R(physics) · S(parentWorld × bindLocal).
 * Then local TRS is recovered and bind local scale is restored.
 *
 * @param {THREE.Bone} bone
 * @param {THREE.Vector3} worldPos
 * @param {THREE.Quaternion} worldQuat
 * @param {THREE.Vector3} bindScale
 * @param {{
 *   worldMat?: THREE.Matrix4,
 *   localMat?: THREE.Matrix4,
 *   invParent?: THREE.Matrix4,
 *   worldScale?: THREE.Vector3,
 *   junkScale?: THREE.Vector3,
 * }} [scratch]
 */
export function applyRagdollWorldPoseToBone(bone, worldPos, worldQuat, bindScale, scratch = {}) {
  const worldMat = scratch.worldMat || new THREE.Matrix4();
  const localMat = scratch.localMat || new THREE.Matrix4();
  const invParent = scratch.invParent || new THREE.Matrix4();
  const worldScale = scratch.worldScale || new THREE.Vector3();
  const junkScale = scratch.junkScale || new THREE.Vector3();

  const parent = bone.parent;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    parent.getWorldScale(worldScale);
    worldScale.multiply(bindScale);
    worldMat.compose(worldPos, worldQuat, worldScale);
    invParent.copy(parent.matrixWorld).invert();
    localMat.copy(invParent).multiply(worldMat);
    localMat.decompose(bone.position, bone.quaternion, junkScale);
    bone.scale.copy(bindScale);
  } else {
    bone.position.copy(worldPos);
    bone.quaternion.copy(worldQuat);
    bone.scale.copy(bindScale);
  }
}

export { ragdollSettingsKey } from './ragdollSettingsKey.js';

/**
 * @param {THREE.Object3D} root
 * @param {{ floorY?: number, settings?: object, onSettled?: (() => void)|null, environmentColliders?: object[] }} [options]
 */
export async function createPreviewRagdoll(root, options = {}) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const settings = normalizeCharacterRagdoll({
    ...DEFAULT_CHARACTER_RAGDOLL,
    ...(options.settings || {}),
    enabled: true,
  });
  const bones = resolveRagdollBones(root);
  const extents = measureRagdollWorldExtents(bones);
  const heightScale = ragdollHeightRadiusScale(extents?.height ?? RAGDOLL_REFERENCE_HEIGHT_M);
  const links = buildRagdollLinks(bones, {
    ...settings,
    // Wrists always simulate with the arms so hand bones follow the limp.
    includeHands: true,
    // Capsule radii follow live bone-world height (Armature 0.01 + import wrap).
    radiusScale: (Number(settings.radiusScale) || 1) * heightScale,
  });
  if (!bones.hips || links.length === 0) return null;

  await ensureRapier();
  const basis = buildCharacterBasis(bones.hips);
  const shoulderPose = measureRagdollShoulderPose(bones, basis);
  // Floor in bone world space — never computePreviewBounds (that strips Meshy scale).
  const floorY = Number.isFinite(options.floorY)
    ? options.floorY
    : computeRagdollFloorY(bones, 0);
  const world = new RAPIER.World({ x: 0, y: -9.81 * settings.gravityScale, z: 0 });
  world.timestep = 1 / 60;
  // Impulse joints stretch under strong death shove unless PGS runs hard.
  world.integrationParameters.numSolverIterations = 24;
  world.integrationParameters.numInternalPgsIterations = 8;

  const floorHalf = Math.max(0.25, 0.2 * heightScale);
  const ground = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, floorY - floorHalf, 0),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(10, floorHalf, 10)
      .setFriction(Math.max(0.6, settings.floorFriction))
      .setRestitution(0)
      .setCollisionGroups(groundCollisionGroups()),
    ground,
  );
  const environmentColliders = Array.isArray(options.environmentColliders)
    ? options.environmentColliders
    : [];
  /** @type {Map<number, string>} */
  const envActorByHandle = new Map();
  addRagdollEnvironmentColliders(world, environmentColliders, {
    floorFriction: settings.floorFriction,
    bodyRestitution: settings.restitution,
    onCollider(collider, snap) {
      if (snap?.actorId) envActorByHandle.set(collider.handle, snap.actorId);
    },
  });

  const linDamp = THREE.MathUtils.clamp(settings.linearDamping, 0.05, 2);
  const angDamp = THREE.MathUtils.clamp(settings.angularDamping, 0.2, 4);
  // Slightly slim vs bone length so limb↔torso hits at the armpit/hip are less sticky.
  const radiusMul = 0.82;
  const lengthMul = 0.88;
  const bodyCollision = settings.selfCollision !== false;
  const useJointLimits = settings.jointLimits !== false;
  if (bodyCollision) {
    world.integrationParameters.numSolverIterations = Math.max(
      world.integrationParameters.numSolverIterations,
      28,
    );
  }

  /** @type {Map<string, {
   *   key: string,
   *   bone: THREE.Bone,
   *   body: import('@dimforge/rapier3d-compat').RigidBody,
   *   bindScale: THREE.Vector3,
   *   helperShape: object,
   * }>} */
  const entries = new Map();
  const yUp = new THREE.Vector3(0, 1, 0);
  const tipLocal = new THREE.Vector3();
  const midLocal = new THREE.Vector3();
  const boneQuat = new THREE.Quaternion();
  const capsuleRot = new THREE.Quaternion();

  const ensureBody = (key, radius, density) => {
    if (entries.has(key)) return entries.get(key);
    const bone = bones[key];
    if (!bone) return null;

    const origin = boneWorldPos(bone);
    const tip = boneTipWorld(bone);
    bone.getWorldQuaternion(boneQuat);

    tipLocal.copy(tip).sub(origin).applyQuaternion(boneQuat.clone().invert());
    let length = tipLocal.length();
    if (length < 0.04) {
      length = 0.08;
      tipLocal.set(0, length, 0);
    }
    length *= lengthMul;
    tipLocal.setLength(length);
    const dir = tipLocal.clone().normalize();
    const safeRadius = Math.min(radius * radiusMul, length * 0.24);
    const halfHeight = Math.max(0.006, (length * 0.5) - safeRadius);
    midLocal.copy(dir).multiplyScalar(length * 0.5);
    capsuleRot.setFromUnitVectors(yUp, dir);

    const torsoKey = key === 'hips' || key === 'spine' || key === 'spine1'
      || key === 'spine2' || key === 'neck' || key === 'head';
    const armKey = key === 'leftShoulder' || key === 'rightShoulder'
      || key === 'leftUpperArm' || key === 'rightUpperArm'
      || key === 'leftLowerArm' || key === 'rightLowerArm'
      || key === 'leftHand' || key === 'rightHand';
    const hipLimb = key === 'leftUpperLeg' || key === 'rightUpperLeg'
      || key === 'leftShoulder' || key === 'rightShoulder'
      || key === 'leftUpperArm' || key === 'rightUpperArm';
    const densityMul = ragdollPartDensityMul(key);
    // Torso needs heavy drag so hips cannot whip the chest into a ball.
    // Arms stay lighter so a limp can drop instead of holding the spawn pose.
    const partAng = torsoKey
      ? Math.max(angDamp * 1.45, 1.85)
      : armKey
        ? Math.max(angDamp * 0.85, 0.95)
        : hipLimb
          ? Math.max(angDamp * 0.85, 0.95)
          : Math.max(angDamp, 0.95);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation({ x: boneQuat.x, y: boneQuat.y, z: boneQuat.z, w: boneQuat.w })
        .setLinearDamping(linDamp)
        .setAngularDamping(partAng)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );

    const useBall = length < 0.1;
    const ballR = Math.max(safeRadius, 0.028);
    const colliderDesc = useBall
      ? RAPIER.ColliderDesc.ball(ballR)
      : RAPIER.ColliderDesc.capsule(halfHeight, safeRadius)
        .setTranslation(midLocal.x, midLocal.y, midLocal.z)
        .setRotation({
          x: capsuleRot.x,
          y: capsuleRot.y,
          z: capsuleRot.z,
          w: capsuleRot.w,
        });

    world.createCollider(
      colliderDesc
        .setFriction(armKey ? Math.min(settings.bodyFriction, 0.38) : settings.bodyFriction)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule?.Min ?? 1)
        .setRestitution(settings.restitution)
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule?.Max ?? 3)
        .setDensity(density * densityMul * settings.densityScale)
        .setCollisionGroups(collisionGroupsForPart(key, bodyCollision)),
      body,
    );

    const helperShape = useBall
      ? { key, shape: 'ball', radius: ballR }
      : {
        key,
        shape: 'capsule',
        radius: safeRadius,
        halfHeight,
        midLocal: midLocal.clone(),
        capsuleRot: capsuleRot.clone(),
      };

    const entry = {
      key,
      bone,
      body,
      bindScale: bone.scale.clone(),
      helperShape,
    };
    entries.set(key, entry);
    return entry;
  };

  for (const link of links) {
    ensureBody(link.parentKey, link.radius, link.density);
    ensureBody(link.childKey, link.radius * 0.92, Math.max(0.45, link.density * 0.9));
  }

  // Hips may only appear as a parent — ensure it exists for helpers / impulse.
  if (bones.hips && !entries.has('hips')) {
    const [hipsR, hipsD] = LINK_RADIUS_DENSITY.spine || [0.08, 1.6];
    ensureBody('hips', hipsR * (Number(settings.radiusScale) || 1) * heightScale, hipsD);
  }

  // Capsule volumes × ~1 kg/m³ gave a 14 g "person": any shove or stiff spring then launched it
  // at tens of m/s. Normalize to a human-scale mass so impulses/springs behave like a body.
  normalizeRagdollMass(entries, RAGDOLL_BODY_MASS_KG * (Number(settings.densityScale) || 1));

  for (const link of links) {
    const parent = entries.get(link.parentKey);
    const child = entries.get(link.childKey);
    if (!parent || !child) continue;
    const jointWorld = boneWorldPos(child.bone);
    const anchor1 = worldToBodyLocal(parent.body, jointWorld);
    const anchor2 = { x: 0, y: 0, z: 0 };
    const template = resolveRuntimeRagdollLinkTemplate(
      link.parentKey,
      link.childKey,
      settings,
      shoulderPose,
    ) || link.template
      || resolveRagdollLinkTemplate(link.parentKey, link.childKey, settings);
    let params;
    let hingeAxisWorld = null;
    if (template.kind === 'revolute') {
      const parentOrigin = boneWorldPos(parent.bone);
      const childOrigin = boneWorldPos(child.bone);
      const tip = boneTipWorld(child.bone);
      const limbDir = childOrigin.clone().sub(parentOrigin);
      const nextDir = tip.clone().sub(childOrigin);
      const axisWorld = resolveHingeAxisWorld(template, basis, limbDir, nextDir);
      // Same world axis expressed per body (child bones are rotated vs parent); passing one
      // local vector to both bodies misaligned the hinge and the solver snapped it at t=0.
      params = RAPIER.JointData.revoluteWithAxes(
        anchor1,
        anchor2,
        worldDirToBodyLocal(parent.body, axisWorld),
        worldDirToBodyLocal(child.body, axisWorld),
      );
      hingeAxisWorld = axisWorld;
    } else {
      params = RAPIER.JointData.spherical(anchor1, anchor2);
    }
    const joint = world.createImpulseJoint(params, parent.body, child.body, true);
    joint.setContactsEnabled(false);
    if (hingeAxisWorld) {
      // Pin the hinge's zero angle to the pose we spawn in, so limits are measured from the
      // straight limb instead of an arbitrary roll between the two bone frames.
      alignHingeZeroToSpawnPose(joint, parent.body, child.body, anchor1, anchor2, hingeAxisWorld);
    }
    if (
      useJointLimits
      && template.kind === 'revolute'
      && typeof joint.setLimits === 'function'
    ) {
      const lo = Number.isFinite(template.limitMin) ? template.limitMin : -0.12;
      const hi = Number.isFinite(template.limitMax) ? template.limitMax : 1.2;
      joint.setLimits(lo, hi);
    }
  }

  // Mild torso length stays only — limb ranges come from hinged human joints now.
  const addStaySpring = (parentKey, childKey, stiffness, damping) => {
    const parent = entries.get(parentKey);
    const child = entries.get(childKey);
    if (!parent || !child) return;
    const a = parent.body.translation();
    const b = child.body.translation();
    const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (!(dist > 0.05)) return;
    const spring = RAPIER.JointData.spring(
      dist,
      stiffness,
      damping,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    );
    const joint = world.createImpulseJoint(spring, parent.body, child.body, true);
    joint.setContactsEnabled(false);
  };
  addStaySpring('hips', 'spine2', 14000, 320);
  addStaySpring('hips', 'head', 10000, 280);
  addStaySpring('spine', 'spine2', 9000, 240);
  addStaySpring('hips', 'spine', 8000, 220);
  addStaySpring('spine2', 'head', 7000, 200);
  // Crotch / shoulders: contacts off so L↔R self-collision does not explode at bind.
  addStaySpring('leftUpperLeg', 'rightUpperLeg', 600, 100);
  addStaySpring('leftShoulder', 'rightShoulder', 400, 80);
  // Mild arm stays resist overhead fold when joint limits alone are not enough.
  addStaySpring('spine2', 'leftUpperArm', 40, 12);
  addStaySpring('spine2', 'rightUpperArm', 40, 12);
  addStaySpring('spine2', 'leftLowerArm', 16, 6);
  addStaySpring('spine2', 'rightLowerArm', 16, 6);

  const helperShapes = [...entries.values()].map((e) => e.helperShape).filter(Boolean);
  const helpers = createRagdollCollisionHelperGroup(helperShapes, { floorY, floorHalf });
  const helperPivots = new Map();
  helpers.traverse((obj) => {
    const key = obj.userData?.ragdollPartKey;
    if (key && obj.parent === helpers) helperPivots.set(key, obj);
  });
  // Pose helpers immediately — they stay at the origin until the first step otherwise
  // and are easy to miss (or look "broken") when Show collision is on.
  for (const [key, entry] of entries) {
    const pivot = helperPivots.get(key);
    if (!pivot) continue;
    const t = entry.body.translation();
    const r = entry.body.rotation();
    pivot.position.set(t.x, t.y, t.z);
    pivot.quaternion.set(r.x, r.y, r.z, r.w);
  }
  helpers.visible = true;

  // Start / Restart pose the limp only — Apply / Aim click call applyHit → deliverShove.
  const onSettled = typeof options.onSettled === 'function' ? options.onSettled : null;
  /** Re-armed after each hit; fires once when motion stays still ~1s. */
  let settleArmed = false;
  let settleStillAccum = 0;
  let settledFired = false;
  let drapeStillAccum = 0;
  // Gentle tumble around the shove side-axis (not random XYZ spin).
  // Random-aim hits get a small yaw/noise so deaths do not look identical.
  const tumbleFromShove = (shoveVec, torque, { naturalNoise = false } = {}) => {
    if (!(torque > 0)) return { x: 0, y: 0, z: 0 };
    const sx = shoveVec.x;
    const sz = shoveVec.z;
    const len = Math.hypot(sx, sz);
    if (len < 1e-6) {
      return {
        x: torque * 0.35,
        y: naturalNoise ? torque * (Math.random() - 0.5) * 0.15 : 0,
        z: 0,
      };
    }
    // Perpendicular in XZ → pitch/roll tumble without yaw spaghetti.
    const tx = (-sz / len) * torque;
    const tz = (sx / len) * torque;
    if (!naturalNoise) return { x: tx, y: 0, z: tz };
    const n = torque * 0.18;
    return {
      x: tx + (Math.random() - 0.5) * n,
      y: (Math.random() - 0.5) * n * 0.35,
      z: tz + (Math.random() - 0.5) * n,
    };
  };

  const mergeHitCfg = (hitSettings = null) => {
    const cfg = hitSettings && typeof hitSettings === 'object'
      ? { ...settings, ...hitSettings }
      : { ...settings };
    // Unset / random aim → keep continuous random in resolveDeathImpulse
    // (do not snap to the 8 compass cells).
    if (!cfg.impulseAim) cfg.impulseAim = 'random';
    return cfg;
  };

  let settleStillSeconds = THREE.MathUtils.clamp(
    Number(settings.settleStillSeconds) || RAGDOLL_SETTLE_STILL_SECONDS,
    0.25,
    8,
  );

  /** Frame index when the last shove landed — settle watch starts after this. */
  let shoveFrame = -1;

  const deliverShove = (hitSettings = null) => {
    if (disposed) return false;
    const cfg = mergeHitCfg(hitSettings);
    const key = resolveImpulseTargetKey(entries, cfg.impulseTarget);
    const primary = key ? entries.get(key) : null;
    const hips = entries.get('hips');
    if (!primary && !hips) return false;
    settleArmed = true;
    settleStillAccum = 0;
    settledFired = false;
    drapeStillAccum = 0;
    shoveFrame = frames;
    const isRandomAim = !cfg.impulseAim || cfg.impulseAim === 'random';
    const shoveVec = resolveDeathImpulse(cfg);
    const torqueAmt = Number(cfg.torqueStrength) || 0;
    const tumble = tumbleFromShove(shoveVec, torqueAmt, { naturalNoise: isRandomAim });
    const applyLinearShove = (entry, scale) => {
      if (!entry || !(scale > 0)) return;
      const speed = RAGDOLL_SHOVE_SPEED_PER_UNIT * scale;
      // Direct velocity kick — readable direction even when joints soak an impulse.
      try { entry.body.wakeUp?.(); } catch { /* older builds */ }
      const v = entry.body.linvel();
      entry.body.setLinvel(
        {
          x: v.x + shoveVec.x * speed,
          y: v.y + shoveVec.y * speed,
          z: v.z + shoveVec.z * speed,
        },
        true,
      );
      const m = entry.body.mass();
      entry.body.applyImpulse(
        {
          x: shoveVec.x * m * speed * 0.35,
          y: shoveVec.y * m * speed * 0.35,
          z: shoveVec.z * m * speed * 0.35,
        },
        true,
      );
    };
    // Primary-first: aimed part owns the hit; hips only get a small residual so the
    // whole figure still translates a little (head/arm/leg/foot reads as local).
    if (primary) applyLinearShove(primary, key === 'hips' ? 1 : 0.9);
    else if (hips) applyLinearShove(hips, 1);
    if (hips && primary && primary !== hips) applyLinearShove(hips, 0.12);
    // Head hits: a touch of chest so the neck does not shear alone.
    if (key === 'head') {
      const chest = entries.get('spine2') || entries.get('spine1') || entries.get('spine');
      if (chest && chest !== primary && chest !== hips) {
        applyLinearShove(chest, 0.08);
      }
    }
    const torqueBody = primary || hips;
    if (torqueAmt > 0 && torqueBody) {
      const pi = torqueBody.body.principalInertia();
      const inertia = Math.max(1e-6, (pi.x + pi.y + pi.z) / 3);
      const k = inertia * RAGDOLL_TUMBLE_SPIN_PER_UNIT;
      torqueBody.body.applyTorqueImpulse(
        { x: tumble.x * k, y: tumble.y * k, z: tumble.z * k },
        true,
      );
    }
    return true;
  };

  let simSpeed = THREE.MathUtils.clamp(Number(settings.simulationSpeed) || 1, 0.05, 2);
  let timeAccum = 0;

  const order = [];
  const seen = new Set();
  const visit = (key) => {
    if (!key || seen.has(key) || !entries.has(key)) return;
    seen.add(key);
    for (const link of links) {
      if (link.childKey === key) visit(link.parentKey);
    }
    order.push(entries.get(key));
  };
  for (const key of entries.keys()) visit(key);

  const skinned = [];
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) skinned.push(obj.skeleton);
  });

  const scratch = {
    worldMat: new THREE.Matrix4(),
    localMat: new THREE.Matrix4(),
    invParent: new THREE.Matrix4(),
    worldScale: new THREE.Vector3(),
    junkScale: new THREE.Vector3(),
  };
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const syncBones = () => {
    for (const entry of order) {
      const t = entry.body.translation();
      const r = entry.body.rotation();
      pos.set(t.x, t.y, t.z);
      quat.set(r.x, r.y, r.z, r.w);
      applyRagdollWorldPoseToBone(entry.bone, pos, quat, entry.bindScale, scratch);
      const pivot = helperPivots.get(entry.key);
      if (pivot) {
        pivot.position.copy(pos);
        pivot.quaternion.copy(quat);
      }
    }
    root.updateMatrixWorld(true);
    for (const sk of skinned) sk.update();
  };

  let disposed = false;
  let frames = 0;
  let helpersVisible = true;
  /** @type {Array<{ actorId: string, point: object, normal: object, speed: number }>} */
  let environmentHits = [];

  function collectEnvironmentHits() {
    const hits = [];
    if (!world || envActorByHandle.size === 0) return hits;
    for (const entry of entries.values()) {
      const body = entry.body;
      const n = body.numColliders?.() || 0;
      const vel = body.linvel();
      const speed = Math.hypot(vel.x, vel.y, vel.z);
      const limbPos = body.translation();
      for (let i = 0; i < n; i += 1) {
        const limb = body.collider(i);
        if (!limb) continue;
        world.contactPairsWith(limb, (other) => {
          const actorId = envActorByHandle.get(other.handle);
          if (!actorId) return;
          world.contactPair(limb, other, (manifold, flipped) => {
            const count = manifold.numSolverContacts?.() || manifold.numContacts?.() || 0;
            if (!(count > 0)) return;
            let raw = manifold.normal();
            if (flipped) raw = { x: -raw.x, y: -raw.y, z: -raw.z };
            const solver = manifold.numSolverContacts?.() > 0
              ? manifold.solverContactPoint(0)
              : null;
            const point = solver || other.translation();
            let nx = raw.x;
            let ny = raw.y;
            let nz = raw.z;
            const dx = limbPos.x - point.x;
            const dy = limbPos.y - point.y;
            const dz = limbPos.z - point.z;
            if (nx * dx + ny * dy + nz * dz < 0) {
              nx = -nx;
              ny = -ny;
              nz = -nz;
            }
            hits.push({
              actorId,
              point: { x: point.x, y: point.y, z: point.z },
              normal: { x: nx, y: ny, z: nz },
              speed,
            });
          });
        });
      }
    }
    return hits;
  }

  return {
    boneCount: entries.size,
    helpers,
    consumeEnvironmentHits() {
      const hits = environmentHits;
      environmentHits = [];
      return hits;
    },
    /** Read-only body state for tests / diagnostics (key -> mass, position, speed). */
    debugSnapshot() {
      const out = {};
      if (disposed) return out;
      for (const [key, e] of entries) {
        const t = e.body.translation();
        const v = e.body.linvel();
        out[key] = {
          mass: e.body.mass(),
          pos: [t.x, t.y, t.z],
          speed: Math.hypot(v.x, v.y, v.z),
        };
      }
      return out;
    },
    setHelpersVisible(visible) {
      helpersVisible = Boolean(visible);
      helpers.visible = helpersVisible;
      // Pivots / meshes can retain a stale hidden flag after a raced rebuild.
      helpers.traverse((obj) => {
        if (obj === helpers) return;
        if (obj.isMesh || obj.isGroup) obj.visible = helpersVisible;
      });
      // Floor should follow the group flag even when part pivots were toggled.
      const floor = helpers.getObjectByName('bbRagdollColFloor');
      if (floor) floor.visible = helpersVisible;
    },
    setSimulationSpeed(speed) {
      if (disposed) return;
      const n = Number(speed);
      simSpeed = THREE.MathUtils.clamp(Number.isFinite(n) && n > 0 ? n : 1, 0.05, 2);
    },
    /** Live Sim length — seconds nearly still after a hit before auto-Reset. */
    setSettleStillSeconds(seconds) {
      if (disposed) return;
      const n = Number(seconds);
      settleStillSeconds = THREE.MathUtils.clamp(
        Number.isFinite(n) && n > 0 ? n : RAGDOLL_SETTLE_STILL_SECONDS,
        0.25,
        8,
      );
    },
    /**
     * Apply a directed hit using current (or override) aim / target / strength.
     * Used by Apply / Aim-mode click.
     */
    applyHit(hitSettings = null) {
      return deliverShove(hitSettings);
    },
    /** Allow settle auto-reset after a drop-only limp without a shove. */
    armSettleWatch() {
      settleArmed = true;
      settleStillAccum = 0;
      settledFired = false;
      drapeStillAccum = 0;
    },
    step(dt) {
      if (disposed || !world) return;
      try {
        const fixed = 1 / 60;
        const frameDt = Number(dt);
        timeAccum += Math.max(0, Number.isFinite(frameDt) ? frameDt : fixed) * simSpeed;
        // Cap catch-up so a huge scrub / tab-focus spike cannot explode the solver.
        if (timeAccum > fixed * 8) timeAccum = fixed * 8;
        let n = 0;
        world.timestep = fixed;
        while (timeAccum >= fixed && n < 8) {
          if (disposed) return;
          // Extra downward pull so overhead arms fall instead of riding the hit.
          const assistUntil = Math.max(48, shoveFrame + 48);
          if (frames < assistUntil) {
            for (const side of ['left', 'right']) {
              const upper = entries.get(`${side}UpperArm`);
              const lower = entries.get(`${side}LowerArm`);
              if (!upper || !lower) continue;
              // T-pose / hang already drop under gravity; only yank clearly raised arms.
              if (lower.body.translation().y <= upper.body.translation().y + 0.11) continue;
              for (const arm of [upper, lower]) {
                const m = arm.body.mass();
                try {
                  arm.body.addForce({ x: 0, y: -m * 8, z: 0 }, true);
                } catch { /* older builds */ }
              }
            }
          }
          const leftFore = entries.get('leftLowerArm');
          const rightFore = entries.get('rightLowerArm');
          if (leftFore && rightFore) {
            const a = leftFore.body.translation();
            const b = rightFore.body.translation();
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dz = a.z - b.z;
            const dist = Math.hypot(dx, dy, dz);
            if (dist > 1e-4 && dist < 0.34) {
              const push = (0.34 - dist) * 90;
              const nx = dx / dist;
              const ny = dy / dist;
              const nz = dz / dist;
              try {
                leftFore.body.addForce({ x: nx * push, y: ny * push, z: nz * push }, true);
                rightFore.body.addForce({ x: -nx * push, y: -ny * push, z: -nz * push }, true);
              } catch { /* older builds */ }
            }
          }
          world.step();
          timeAccum -= fixed;
          n += 1;
          frames += 1;
          // Early-fall angular bleed ≈ dying muscle tone (limbs stop looking like string puppets).
          if (frames > 0 && frames <= RAGDOLL_SETTLE_FRAMES) {
            const drag = RAGDOLL_SETTLE_ANG_DRAG;
            for (const e of entries.values()) {
              const arm = e.key === 'leftShoulder' || e.key === 'rightShoulder'
                || e.key === 'leftUpperArm' || e.key === 'rightUpperArm'
                || e.key === 'leftLowerArm' || e.key === 'rightLowerArm'
                || e.key === 'leftHand' || e.key === 'rightHand';
              if (arm) continue;
              const w = e.body.angvel();
              e.body.setAngvel(
                { x: w.x * drag, y: w.y * drag, z: w.z * drag },
                false,
              );
            }
          }
          // A limp that stalls draped on a crate or piled on a wall gets a small slide-off.
          if (
            environmentColliders.length > 0
            && settleArmed
            && shoveFrame >= 0
            && frames > shoveFrame + 18
          ) {
            const hips = entries.get('hips');
            const head = entries.get('head');
            if (hips) {
              const hp = hips.body.translation();
              const hv = hips.body.linvel();
              const headY = head ? head.body.translation().y : hp.y;
              const speed = Math.hypot(hv.x, hv.y, hv.z);
              const elevated = hp.y > floorY + 0.26 || headY > floorY + 0.3;
              const chest = entries.get('spine2') || entries.get('spine1') || entries.get('spine');
              const probe = chest ? chest.body.translation() : hp;
              const push = elevated
                ? (propUnstickOffset(hp, environmentColliders)
                  || propUnstickOffset(probe, environmentColliders)
                  || (head ? propUnstickOffset(head.body.translation(), environmentColliders) : null))
                : null;
              if (push && speed < 0.35) {
                drapeStillAccum += fixed;
                if (drapeStillAccum >= 0.18) {
                  drapeStillAccum = 0;
                  for (const [key, entry] of entries) {
                    const torso = key === 'hips' || key === 'spine' || key === 'spine1'
                      || key === 'spine2' || key === 'neck' || key === 'head';
                    const scale = torso ? 1 : 0.8;
                    try { entry.body.wakeUp?.(); } catch { /* older builds */ }
                    const v = entry.body.linvel();
                    entry.body.setLinvel(
                      {
                        x: v.x + push.x * 1.85 * scale,
                        y: Math.min(v.y, 0) - 0.55 * scale,
                        z: v.z + push.z * 1.85 * scale,
                      },
                      true,
                    );
                  }
                  try {
                    hips.body.applyTorqueImpulse?.(
                      { x: push.z * 1.4, y: 0, z: -push.x * 1.4 },
                      true,
                    );
                  } catch { /* older builds */ }
                }
              } else {
                drapeStillAccum = 0;
              }
            }
          }
          // After a hit, reset when torso is nearly still for ~1s (ignore fidgety limb spin).
          // Wait relative to the shove frame so a late-delivered hit is not settled away.
          if (
            settleArmed
            && !settledFired
            && shoveFrame >= 0
            && frames > shoveFrame + RAGDOLL_SETTLE_FRAMES
          ) {
            const torso = entries.get('hips')
              || entries.get('spine2')
              || entries.get('spine1')
              || entries.get('spine');
            let speed = 0;
            if (torso) {
              const v = torso.body.linvel();
              const w = torso.body.angvel();
              speed = Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) * 0.25;
            }
            if (speed < RAGDOLL_SETTLE_STILL_SPEED) {
              settleStillAccum += fixed;
              if (settleStillAccum >= settleStillSeconds) {
                settledFired = true;
                settleArmed = false;
                // Defer so React setState is not inside the physics step / rAF.
                queueMicrotask(() => {
                  if (disposed) return;
                  try { onSettled?.(); } catch { /* ignore */ }
                });
              }
            } else {
              settleStillAccum = 0;
            }
          }
        }
        if (n > 0 && !disposed) {
          syncBones();
          environmentHits = collectEnvironmentHits();
        }
      } catch {
        // Avoid taking down the Characters workspace if Rapier rejects a mid-dispose step.
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        if (helpers.parent) helpers.parent.remove(helpers);
        disposeRagdollCollisionHelperGroup(helpers);
      } catch {
        /* ignore helper teardown */
      }
      try {
        world.free();
      } catch {
        /* ignore */
      }
      entries.clear();
    },
  };
}

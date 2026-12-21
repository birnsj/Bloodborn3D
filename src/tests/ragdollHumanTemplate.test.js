import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildCharacterBasis,
  ensureFlexionSign,
  humanRagdollJointRole,
  lookupRagdollLinkTemplate,
  ragdollPartDensityMul,
  poseAwareShoulderLimits,
  resolveHingeAxisWorld,
  resolveRagdollLinkTemplate,
  resolveRuntimeRagdollLinkTemplate,
} from '../editor/meshy/ragdollHumanTemplate.js';
import { ragdollSettingsKey } from '../editor/meshy/previewRagdoll.js';

describe('ragdollHumanTemplate', () => {
  it('builds an orthonormal character basis from hips', () => {
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    hips.updateMatrixWorld(true);
    const basis = buildCharacterBasis(hips);
    expect(basis.right.length()).toBeCloseTo(1, 5);
    expect(basis.up.length()).toBeCloseTo(1, 5);
    expect(basis.forward.length()).toBeCloseTo(1, 5);
    expect(Math.abs(basis.right.dot(basis.up))).toBeLessThan(1e-5);
    expect(Math.abs(basis.forward.dot(basis.right))).toBeLessThan(1e-5);
  });

  it('maps human hinge roles for hips shoulders knees elbows ankles and spine', () => {
    expect(humanRagdollJointRole('leftUpperLeg', 'leftLowerLeg')).toBe('knee');
    expect(humanRagdollJointRole('rightUpperArm', 'rightLowerArm')).toBe('elbow');
    expect(humanRagdollJointRole('leftLowerLeg', 'leftFoot')).toBe('ankle');
    expect(humanRagdollJointRole('spine', 'spine1')).toBe('spineBend');
    expect(humanRagdollJointRole('hips', 'leftUpperLeg')).toBe('hip');
    expect(humanRagdollJointRole('spine2', 'leftUpperArm')).toBe('shoulder');
    expect(lookupRagdollLinkTemplate('hips', 'leftUpperLeg').kind).toBe('revolute');
    expect(lookupRagdollLinkTemplate('leftShoulder', 'leftUpperArm').kind).toBe('revolute');
  });

  it('keeps knee flexion axis aligned with character right', () => {
    const basis = {
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, -1),
    };
    const template = lookupRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg');
    const flipped = ensureFlexionSign(new THREE.Vector3(-1, 0, 0), template, basis);
    expect(flipped.x).toBeGreaterThan(0);
    const axis = resolveHingeAxisWorld(template, basis);
    expect(axis.dot(basis.right)).toBeGreaterThan(0.5);
  });

  it('keeps left and right hip hinges on the same character-right axis', () => {
    const basis = {
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, 1),
    };
    const leftDir = new THREE.Vector3(0.09, -0.05, 0);
    const rightDir = new THREE.Vector3(-0.09, -0.05, 0);
    const down = new THREE.Vector3(0, -0.42, 0);
    const left = resolveHingeAxisWorld(
      lookupRagdollLinkTemplate('hips', 'leftUpperLeg'),
      basis,
      leftDir,
      down,
    );
    const right = resolveHingeAxisWorld(
      lookupRagdollLinkTemplate('hips', 'rightUpperLeg'),
      basis,
      rightDir,
      down,
    );
    expect(left.dot(basis.right)).toBeLessThan(-0.9);
    expect(right.dot(basis.right)).toBeLessThan(-0.9);
    expect(left.dot(right)).toBeGreaterThan(0.9);
  });

  it('swings the thigh forward and the shin backward on positive hinge angles', () => {
    const basis = {
      right: new THREE.Vector3(1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, 1),
    };
    const down = new THREE.Vector3(0, -1, 0);
    const hip = resolveHingeAxisWorld(lookupRagdollLinkTemplate('hips', 'leftUpperLeg'), basis);
    const knee = resolveHingeAxisWorld(lookupRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg'), basis);
    const hipSwing = down.clone().applyAxisAngle(hip, 0.45);
    const kneeSwing = down.clone().applyAxisAngle(knee, 0.45);
    expect(hip.dot(knee)).toBeLessThan(-0.9);
    expect(hipSwing.dot(basis.forward)).toBeGreaterThan(0.3);
    expect(kneeSwing.dot(basis.forward)).toBeLessThan(-0.3);
  });

  it('biases torso denser than hands', () => {
    expect(ragdollPartDensityMul('hips')).toBeGreaterThan(ragdollPartDensityMul('leftHand'));
    expect(ragdollPartDensityMul('spine2')).toBeGreaterThan(ragdollPartDensityMul('leftLowerArm'));
  });

  it('exposes hinge limit bands on knee and elbow templates', () => {
    const knee = lookupRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg');
    expect(knee.kind).toBe('revolute');
    expect(knee.limitMax).toBeGreaterThanOrEqual(1.0);
    expect(knee.limitMax).toBeLessThanOrEqual(1.35);
    expect(lookupRagdollLinkTemplate('hips', 'leftUpperLeg').limitMax).toBeLessThanOrEqual(1.25);
    const elbow = lookupRagdollLinkTemplate('leftUpperArm', 'leftLowerArm');
    expect(elbow.kind).toBe('revolute');
    expect(elbow.limitMin).toBeLessThan(0);
    expect(elbow.limitMax).toBeGreaterThanOrEqual(1.15);
    expect(elbow.limitMax).toBeLessThanOrEqual(1.4);
    const shoulder = lookupRagdollLinkTemplate('spine2', 'leftUpperArm');
    expect(shoulder.role).toBe('shoulder');
    // Cap overhead swing so hands do not end up behind the head.
    expect(shoulder.limitMax).toBeLessThanOrEqual(1.05);
    const tPose = poseAwareShoulderLimits(shoulder, 0, 2, 'leftUpperArm');
    expect(tPose.limitMin).toBeLessThan(-0.7);
    expect(tPose.limitMax).toBeLessThanOrEqual(0.16);
    const hanging = poseAwareShoulderLimits(shoulder, -1.3, 2, 'leftUpperArm');
    expect(hanging.limitMin).toBeCloseTo(shoulder.limitMin, 5);
    expect(hanging.limitMax).toBeLessThanOrEqual(0.16);
    const overhead = poseAwareShoulderLimits(shoulder, 1.05, 2, 'leftUpperArm');
    expect(overhead.limitMin).toBeLessThan(-1.4);
    expect(overhead.limitMax).toBeLessThanOrEqual(0.09);
    const authored = resolveRuntimeRagdollLinkTemplate('spine2', 'leftUpperArm', {
      jointOverrides: {
        'spine2>leftUpperArm': { limitMin: -0.2, limitMax: 0.4 },
      },
    }, { elevationBySide: { left: 0 }, hingeCountBySide: { left: 2 } });
    expect(authored.limitMin).toBeCloseTo(-0.2, 5);
    expect(authored.limitMax).toBeCloseTo(0.4, 5);
  });

  it('keeps spine bend limits narrow so the torso cannot fold into a ball', () => {
    const spine = lookupRagdollLinkTemplate('spine', 'spine1');
    expect(spine.role).toBe('spineBend');
    expect(spine.limitMax - spine.limitMin).toBeLessThan(0.2);
    expect(spine.limitMax).toBeLessThanOrEqual(0.1);
  });

  it('merges jointOverrides onto template limits', () => {
    const base = lookupRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg');
    const merged = resolveRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg', {
      jointOverrides: {
        'leftUpperLeg>leftLowerLeg': { limitMin: -0.05, limitMax: 0.9 },
      },
    });
    expect(merged.kind).toBe(base.kind);
    expect(merged.role).toBe(base.role);
    expect(merged.limitMin).toBeCloseTo(-0.05, 5);
    expect(merged.limitMax).toBeCloseTo(0.9, 5);
    expect(resolveRagdollLinkTemplate('leftUpperLeg', 'leftLowerLeg', null).limitMax)
      .toBe(base.limitMax);
  });

  it('fingerprints jointOverrides in ragdollSettingsKey', () => {
    const a = ragdollSettingsKey({ jointLimits: true });
    const b = ragdollSettingsKey({
      jointLimits: true,
      jointOverrides: {
        'leftUpperLeg>leftLowerLeg': { limitMin: 0, limitMax: 1 },
      },
    });
    const c = ragdollSettingsKey({
      jointLimits: true,
      jointOverrides: {
        'leftUpperLeg>leftLowerLeg': { limitMin: 0, limitMax: 1.1 },
      },
    });
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
  });
});

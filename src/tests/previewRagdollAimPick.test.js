import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  distanceRayToSegment,
  partKeyToImpulseTarget,
  pickAimPartAlongRay,
} from '../editor/characters/previewRagdollAimPick.js';

describe('previewRagdollAimPick', () => {
  it('maps part keys to Body part impulse targets', () => {
    expect(partKeyToImpulseTarget('leftUpperArm')).toBe('leftArm');
    expect(partKeyToImpulseTarget('leftHand')).toBe('leftHand');
    expect(partKeyToImpulseTarget('rightFoot')).toBe('rightFoot');
    expect(partKeyToImpulseTarget('spine2')).toBe('chest');
    expect(partKeyToImpulseTarget('head')).toBe('head');
    expect(partKeyToImpulseTarget('hips')).toBe('hips');
  });

  it('picks along a bone segment midshaft, not the joint gap', () => {
    const ray = new THREE.Ray(
      new THREE.Vector3(0.2, 1.2, -2),
      new THREE.Vector3(0, 0, 1),
    );
    const upper = {
      key: 'leftUpperArm',
      impulseTarget: 'leftArm',
      pos: new THREE.Vector3(0.2, 1.2, 0),
      origin: new THREE.Vector3(0.2, 1.4, 0),
      tip: new THREE.Vector3(0.2, 1.0, 0),
      radius: 0.06,
    };
    const hand = {
      key: 'leftHand',
      impulseTarget: 'leftHand',
      pos: new THREE.Vector3(0.2, 0.7, 0),
      origin: new THREE.Vector3(0.2, 0.8, 0),
      tip: new THREE.Vector3(0.2, 0.6, 0),
      radius: 0.04,
    };
    expect(pickAimPartAlongRay(ray, [upper, hand])?.key).toBe('leftUpperArm');
    expect(distanceRayToSegment(
      ray,
      upper.origin,
      upper.tip,
    )).toBeLessThan(0.05);
  });
});

import { describe, expect, it } from 'vitest';
import {
  capsulesOverlap,
  findCapsuleOverlaps,
  segmentSegmentDistance,
} from '../geometry/capsuleIntersection.js';
import {
  shouldSkipRagdollOverlapPair,
} from '../runtime/ragdoll/ragdollCollisionOverlap.js';

describe('capsuleIntersection', () => {
  it('measures segment distance (parallel and crossing)', () => {
    expect(segmentSegmentDistance(
      { x: 0, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 1, y: 1, z: 0 },
    )).toBeCloseTo(1, 5);
    expect(segmentSegmentDistance(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 3, y: 4, z: 0 },
      { x: 3, y: 4, z: 0 },
    )).toBeCloseTo(5, 5);
  });

  it('detects overlapping capsules and balls', () => {
    expect(capsulesOverlap(
      { kind: 'capsule', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 1, z: 0 }, radius: 0.2 },
      { kind: 'capsule', a: { x: 0.3, y: 0, z: 0 }, b: { x: 0.3, y: 1, z: 0 }, radius: 0.2 },
    )).toBe(true);
    expect(capsulesOverlap(
      { kind: 'ball', center: { x: 0, y: 0, z: 0 }, radius: 0.1 },
      { kind: 'ball', center: { x: 1, y: 0, z: 0 }, radius: 0.1 },
    )).toBe(false);
  });

  it('lists overlapping pairs and skips linked / same-side', () => {
    const shapes = [
      {
        key: 'leftUpperArm',
        kind: 'capsule',
        a: { x: -0.2, y: 1.2, z: 0 },
        b: { x: -0.2, y: 0.9, z: 0 },
        radius: 0.15,
      },
      {
        key: 'rightUpperArm',
        kind: 'capsule',
        a: { x: -0.15, y: 1.2, z: 0 },
        b: { x: -0.15, y: 0.9, z: 0 },
        radius: 0.15,
      },
      {
        key: 'leftLowerArm',
        kind: 'capsule',
        a: { x: -0.2, y: 0.9, z: 0 },
        b: { x: -0.2, y: 0.6, z: 0 },
        radius: 0.12,
      },
    ];
    expect(shouldSkipRagdollOverlapPair('leftUpperArm', 'leftLowerArm')).toBe(true);
    expect(shouldSkipRagdollOverlapPair('leftUpperArm', 'rightUpperArm')).toBe(false);
    const hit = findCapsuleOverlaps(shapes, shouldSkipRagdollOverlapPair);
    expect(hit.count).toBeGreaterThanOrEqual(1);
    expect(hit.keys.has('leftUpperArm')).toBe(true);
    expect(hit.keys.has('rightUpperArm')).toBe(true);
  });
});

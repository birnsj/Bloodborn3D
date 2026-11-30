import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  isRootPositionTrack,
  stripRootMotionFromClip,
} from '../editor/meshy/stripRootMotion.js';

describe('stripRootMotion', () => {
  it('detects Hips.position tracks', () => {
    expect(isRootPositionTrack('Hips.position')).toBe(true);
    expect(isRootPositionTrack('mixamorigHips.position')).toBe(true);
    expect(isRootPositionTrack('Spine.position')).toBe(false);
    expect(isRootPositionTrack('Hips.quaternion')).toBe(false);
  });

  it('locks XZ to the first key and keeps Y', () => {
    const times = [0, 0.5, 1];
    const values = [
      1, 10, 2,
      5, 11, 8,
      9, 12, 20,
    ];
    const clip = new THREE.AnimationClip('run', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', times, values),
      new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
      new THREE.VectorKeyframeTrack('Spine.position', [0, 1], [0, 1, 0, 0, 1.1, 0]),
    ]);
    const stripped = stripRootMotionFromClip(clip);
    expect(stripped.name).toBe('run__noRoot');
    const hips = stripped.tracks.find((t) => t.name === 'Hips.position');
    expect(hips.values[0]).toBe(1);
    expect(hips.values[2]).toBe(2);
    expect(hips.values[3]).toBe(1);
    expect(hips.values[4]).toBe(11);
    expect(hips.values[5]).toBe(2);
    expect(hips.values[6]).toBe(1);
    expect(hips.values[7]).toBe(12);
    expect(hips.values[8]).toBe(2);
    const spine = stripped.tracks.find((t) => t.name === 'Spine.position');
    expect(spine.values[3]).toBe(0);
    expect(spine.values[4]).toBeCloseTo(1.1, 5);
  });
});

import { describe, expect, it } from 'vitest';
import {
  editAnimationClipTracks,
  reverseAnimationClip,
  scaleAnimationClipSpeed,
  smoothLoopAnimationClip,
  smoothLoopBlendWindowSec,
  strideForValueType,
  stripRootMotionAnimationClip,
  trimAnimationClip,
} from '../animation/editAnimationClip.js';
import { scoreLoopSeam } from '../animation/loopSeamScore.js';
import { isRootPositionTrack } from '../animation/rootMotionTracks.js';

function hipsRun() {
  return {
    path: 'Hips.position',
    valueType: 'vector3',
    times: [0, 0.5, 1],
    values: [
      1, 10, 2,
      5, 11, 8,
      9, 12, 20,
    ],
  };
}

function spine() {
  return {
    path: 'Spine.quaternion',
    valueType: 'quaternion',
    times: [0, 1],
    values: [0, 0, 0, 1, 0, 0, 0, 1],
  };
}

describe('editAnimationClip', () => {
  it('reports strides by value type', () => {
    expect(strideForValueType('vector3')).toBe(3);
    expect(strideForValueType('quaternion')).toBe(4);
    expect(strideForValueType('number')).toBe(1);
  });

  it('trims to In–Out and retimes to zero', () => {
    const result = trimAnimationClip([hipsRun(), spine()], 1, 0.25, 0.75);
    expect(result).toBeTruthy();
    expect(result.duration).toBeCloseTo(0.5, 5);
    const hips = result.tracks.find((t) => t.path === 'Hips.position');
    expect(hips.times[0]).toBeCloseTo(0, 5);
    expect(hips.times[hips.times.length - 1]).toBeCloseTo(0.5, 5);
    expect(hips.values[0]).toBeCloseTo(3, 5); // 0.25 mid of 0–0.5 → lerp 1→5
    expect(hips.values[1]).toBeCloseTo(10.5, 5);
    expect(hips.values[2]).toBeCloseTo(5, 5); // lerp 2→8
  });

  it('rejects empty or inverted trim', () => {
    expect(trimAnimationClip([hipsRun()], 1, 0.5, 0.5)).toBeNull();
    expect(trimAnimationClip([hipsRun()], 1, 0.8, 0.2)).toBeNull();
  });

  it('bakes speed into times', () => {
    const result = scaleAnimationClipSpeed([hipsRun()], 1, 2);
    expect(result.duration).toBeCloseTo(0.5, 5);
    expect(result.tracks[0].times).toEqual([0, 0.25, 0.5]);
    expect(scaleAnimationClipSpeed([hipsRun()], 1, 0)).toBeNull();
  });

  it('reverses keys in time', () => {
    const result = reverseAnimationClip([hipsRun()], 1);
    expect(result.duration).toBe(1);
    expect(result.tracks[0].times[0]).toBeCloseTo(0, 5);
    expect(result.tracks[0].times[2]).toBeCloseTo(1, 5);
    expect(result.tracks[0].values[0]).toBe(9);
    expect(result.tracks[0].values[6]).toBe(1);
  });

  it('strips root XZ and leaves other tracks', () => {
    expect(isRootPositionTrack('Hips.position')).toBe(true);
    const result = stripRootMotionAnimationClip([hipsRun(), spine()], 1);
    expect(result.changed).toBe(true);
    const hips = result.tracks.find((t) => t.path === 'Hips.position');
    expect(hips.values[0]).toBe(1);
    expect(hips.values[2]).toBe(2);
    expect(hips.values[3]).toBe(1);
    expect(hips.values[5]).toBe(2);
    expect(hips.values[4]).toBe(11);
    const q = result.tracks.find((t) => t.path === 'Spine.quaternion');
    expect(q.values).toEqual(spine().values);
  });

  it('routes ops through editAnimationClipTracks', () => {
    expect(editAnimationClipTracks([hipsRun()], 1, 'speed', { speed: 2 })?.duration)
      .toBeCloseTo(0.5, 5);
    expect(editAnimationClipTracks([spine()], 1, 'stripRoot')).toBeNull();
    expect(editAnimationClipTracks([hipsRun()], 1, 'smoothLoop')?.tracks?.length).toBe(1);
  });

  it('matches Out to In and leaves In unchanged', () => {
    const tracks = [
      {
        path: 'Spine.quaternion',
        valueType: 'quaternion',
        times: [0, 0.5, 1],
        values: [
          0, 0, 0, 1,
          0, 0.2, 0, 0.98,
          0, 0.6, 0, 0.8, // mismatched end
        ],
      },
      {
        path: 'Hips.position',
        valueType: 'vector3',
        times: [0, 1],
        values: [
          0, 10, 0,
          20, 14, 8, // root XZ should stay; Y matches In at end
        ],
      },
    ];
    const before = scoreLoopSeam(tracks, 1);
    const result = smoothLoopAnimationClip(tracks, 1, { windowSec: 0.2 });
    expect(result).toBeTruthy();
    // Root XZ still differs by design, but matched bones improve the seam.
    const after = scoreLoopSeam(result.tracks, result.duration);
    expect(after.score).toBeLessThan(before.score);
    const spineOnly = scoreLoopSeam(
      [result.tracks.find((t) => t.path === 'Spine.quaternion')],
      result.duration,
    );
    expect(spineOnly.grade).toBe('good');

    const spine = result.tracks.find((t) => t.path === 'Spine.quaternion');
    expect(spine.values.slice(0, 4)).toEqual([0, 0, 0, 1]); // In unchanged
    const endQ = spine.values.slice(spine.values.length - 4);
    expect(endQ[0]).toBeCloseTo(0, 5);
    expect(endQ[1]).toBeCloseTo(0, 5);
    expect(endQ[2]).toBeCloseTo(0, 5);
    expect(endQ[3]).toBeCloseTo(1, 5);

    const hips = result.tracks.find((t) => t.path === 'Hips.position');
    expect(hips.values[0]).toBe(0);
    expect(hips.values[1]).toBe(10);
    expect(hips.values[2]).toBe(0);
    expect(hips.values[hips.values.length - 3]).toBe(20); // root X unchanged at end
    expect(hips.values[hips.values.length - 2]).toBeCloseTo(10, 5); // Y matched to In
    expect(hips.values[hips.values.length - 1]).toBe(8); // root Z unchanged
  });

  it('clamps and defaults blend window seconds', () => {
    expect(smoothLoopBlendWindowSec(1)).toBeCloseTo(0.15, 5);
    expect(smoothLoopBlendWindowSec(1, 0.25)).toBeCloseTo(0.25, 5);
    expect(smoothLoopBlendWindowSec(1, 2)).toBeCloseTo(0.55, 5); // span*0.55
    expect(smoothLoopBlendWindowSec(2, 2)).toBeCloseTo(0.75, 5); // absolute max
  });

  it('wider blend morphs earlier before Out than a tiny window', () => {
    const tracks = [
      {
        path: 'Spine.quaternion',
        valueType: 'quaternion',
        times: [0, 0.25, 0.5, 0.75, 1],
        values: [
          0, 0, 0, 1,
          0, 0.1, 0, 0.995,
          0, 0.2, 0, 0.98,
          0, 0.4, 0, 0.916,
          0, 0.7, 0, 0.714,
        ],
      },
    ];
    const narrow = smoothLoopAnimationClip(tracks, 1, { windowSec: 0.05 });
    const wide = smoothLoopAnimationClip(tracks, 1, { windowSec: 0.35 });
    expect(narrow.window).toBeLessThan(wide.window);
    // t=0.75 is outside a 0.05s end window but inside a 0.35s end blend.
    const at075 = (clip) => {
      const i = clip.tracks[0].times.findIndex((t) => Math.abs(t - 0.75) < 1e-6);
      expect(i).toBeGreaterThanOrEqual(0);
      return clip.tracks[0].values.slice(i * 4, i * 4 + 4);
    };
    const src075 = tracks[0].values.slice(12, 16);
    const dist = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0);
    expect(dist(at075(narrow), src075)).toBeLessThan(dist(at075(wide), src075));
  });

  it('adds dense frames in the blend window', () => {
    const tracks = [
      {
        path: 'Spine.quaternion',
        valueType: 'quaternion',
        times: [0, 1],
        values: [0, 0, 0, 1, 0, 0.7, 0, 0.714],
      },
    ];
    const result = smoothLoopAnimationClip(tracks, 1, { windowSec: 0.2, sampleFps: 30 });
    expect(result.tracks[0].times.length).toBeGreaterThan(tracks[0].times.length + 4);
    const inWindow = result.tracks[0].times.filter((t) => t >= 0.8 - 1e-6);
    expect(inWindow.length).toBeGreaterThanOrEqual(6);
  });
});

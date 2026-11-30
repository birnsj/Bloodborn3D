import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createAnimationClipDoc,
  libraryClipPlayName,
  normalizeAnimationClip,
  normalizeAnimationIndex,
} from '../animation/animationClipSchema.js';
import {
  animationDocToThreeClip,
  threeClipToTrackPayload,
} from '../editor/animation/clipThreeBridge.js';

describe('animationClipSchema', () => {
  it('creates and normalizes a clip doc', () => {
    const doc = createAnimationClipDoc({
      id: 'anim_test',
      name: 'Run',
      duration: 1.2,
      tracks: [{
        path: 'Hips.position',
        valueType: 'vector3',
        times: [0, 1],
        values: [0, 1, 0, 0, 1.1, 0],
      }],
      characterId: 'char_1',
      meshAssetId: 'mesh_1',
      source: { kind: 'meshy-text-to-motion', prompt: 'running' },
    });
    expect(doc.schemaVersion).toBe(1);
    expect(doc.tracks).toHaveLength(1);
    expect(doc.source.kind).toBe('meshy-text-to-motion');
    expect(normalizeAnimationClip(doc)).toEqual(doc);
    expect(libraryClipPlayName(doc)).toBe('Library/anim_test');
  });

  it('rejects empty tracks', () => {
    expect(createAnimationClipDoc({ id: 'x', name: 'Nope', tracks: [] })).toBeNull();
  });

  it('index stores summaries without requiring tracks', () => {
    const index = normalizeAnimationIndex({
      animations: [
        { id: 'a', name: 'A', duration: 2, characterId: 'c1' },
        { name: 'missing-id' },
      ],
    });
    expect(index.animations).toHaveLength(1);
    expect(index.animations[0].name).toBe('A');
    expect(index.animations[0].tracks).toBeUndefined();
  });

  it('round-trips through THREE.AnimationClip', () => {
    const clip = new THREE.AnimationClip('retarget_clip', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [1, 10, 2, 5, 11, 8]),
      new THREE.QuaternionKeyframeTrack('Hips.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const payload = threeClipToTrackPayload(clip);
    expect(payload.tracks).toHaveLength(2);
    const doc = createAnimationClipDoc({
      id: 'anim_rt',
      name: 'Retarget',
      duration: payload.duration,
      tracks: payload.tracks,
    });
    const back = animationDocToThreeClip(doc);
    expect(back.name).toBe('Library/anim_rt');
    expect(back.tracks).toHaveLength(2);
    expect(back.tracks[0].name).toBe('Hips.position');
  });
});

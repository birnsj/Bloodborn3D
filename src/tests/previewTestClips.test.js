import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PREVIEW_TEST_CLIP_META,
  createPreviewTestClips,
  mergePreviewClipLists,
} from '../editor/meshy/previewTestClips.js';

function makeRig() {
  const root = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  const spine = new THREE.Bone();
  spine.name = 'Spine01';
  const head = new THREE.Bone();
  head.name = 'Head';
  const rightArm = new THREE.Bone();
  rightArm.name = 'RightArm';
  const rightFore = new THREE.Bone();
  rightFore.name = 'RightForeArm';
  const leftArm = new THREE.Bone();
  leftArm.name = 'LeftArm';
  const leftFore = new THREE.Bone();
  leftFore.name = 'LeftForeArm';
  const leftUp = new THREE.Bone();
  leftUp.name = 'LeftUpLeg';
  const rightUp = new THREE.Bone();
  rightUp.name = 'RightUpLeg';
  const leftLeg = new THREE.Bone();
  leftLeg.name = 'LeftLeg';
  const rightLeg = new THREE.Bone();
  rightLeg.name = 'RightLeg';
  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  hips.add(spine);
  spine.add(head);
  hips.add(rightArm);
  rightArm.add(rightFore);
  hips.add(leftArm);
  leftArm.add(leftFore);
  hips.add(leftUp);
  leftUp.add(leftLeg);
  leftLeg.add(leftFoot);
  hips.add(rightUp);
  rightUp.add(rightLeg);
  rightLeg.add(rightFoot);
  root.add(hips);
  return root;
}

describe('previewTestClips', () => {
  it('exposes Idle / Wave / Look / Run meta', () => {
    expect(PREVIEW_TEST_CLIP_META.map((c) => c.name)).toEqual([
      'Test/Idle',
      'Test/Wave',
      'Test/Look',
      'Test/Run',
    ]);
  });

  it('builds procedural clips from a Mixamo-style rig', () => {
    const clips = createPreviewTestClips(makeRig());
    expect(clips.map((c) => c.name).sort()).toEqual([
      'Test/Idle',
      'Test/Look',
      'Test/Run',
      'Test/Wave',
    ].sort());
    for (const clip of clips) {
      expect(clip.tracks.length).toBeGreaterThan(0);
      expect(clip.duration).toBeGreaterThan(0);
    }
    const run = clips.find((c) => c.name === 'Test/Run');
    expect(run.duration).toBe(0.7);
    expect(run.tracks.length).toBeGreaterThanOrEqual(6);
  });

  it('returns no clips without bones', () => {
    expect(createPreviewTestClips(new THREE.Group())).toEqual([]);
    expect(createPreviewTestClips(null)).toEqual([]);
  });

  it('merges GLB clips ahead of test meta', () => {
    const merged = mergePreviewClipLists([
      { name: 'Armature|clip0|baselayer', duration: 1.2 },
    ]);
    expect(merged[0]).toEqual({
      name: 'Armature|clip0|baselayer',
      duration: 1.2,
      source: 'glb',
    });
    expect(merged.filter((c) => c.source === 'procedural')).toHaveLength(4);
  });
});

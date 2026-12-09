import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  adaptClipTracksToSkeleton,
  resolveClipBoneName,
} from '../editor/meshy/adaptClipToSkeleton.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeRoot(bones) {
  const root = new THREE.Group();
  const armature = new THREE.Object3D();
  armature.name = 'Armature';
  root.add(armature);
  for (const { name, y = 0, quat = null } of bones) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(0, y, 0);
    if (quat) bone.quaternion.copy(quat);
    armature.add(bone);
  }
  return root;
}

function boneMap(root) {
  const map = new Map();
  root.traverse((obj) => {
    if (obj.isBone && obj.name) map.set(obj.name, obj);
  });
  return map;
}

function quatVals(...quats) {
  const out = [];
  for (const q of quats) {
    out.push(q.x, q.y, q.z, q.w);
  }
  return out;
}

describe('adaptClipTracksToSkeleton', () => {
  it('resolves Mixamo clip bones onto Tripo-native names', () => {
    const root = makeRoot([
      { name: 'BoneRoot', y: 0.5 },
      { name: 'Waist', y: 0.05 },
      { name: 'L_Upperarm', y: 0.07 },
      { name: 'L_Thigh', y: 0.04 },
      { name: 'R_Forearm', y: 0.16 },
      { name: 'Head', y: 0.03 },
    ]);
    const bones = boneMap(root);
    expect(resolveClipBoneName('Hips', bones)).toBe('BoneRoot');
    expect(resolveClipBoneName('Spine', bones)).toBe('Waist');
    expect(resolveClipBoneName('LeftArm', bones)).toBe('L_Upperarm');
    expect(resolveClipBoneName('LeftUpLeg', bones)).toBe('L_Thigh');
    expect(resolveClipBoneName('RightForeArm', bones)).toBe('R_Forearm');
    expect(resolveClipBoneName('Head', bones)).toBe('Head');
    expect(resolveClipBoneName('head_end', bones)).toBe(null);
  });

  it('resolves Meshy clip bones onto mixamorig Tripo Mixamo names', () => {
    const root = makeRoot([
      { name: 'mixamorigHips', y: 0.9 },
      { name: 'mixamorigSpine', y: 0.1 },
      { name: 'mixamorigLeftArm', y: 0.25 },
    ]);
    const bones = boneMap(root);
    expect(resolveClipBoneName('Hips', bones)).toBe('mixamorigHips');
    expect(resolveClipBoneName('Spine', bones)).toBe('mixamorigSpine');
    expect(resolveClipBoneName('LeftArm', bones)).toBe('mixamorigLeftArm');
  });

  it('leaves compatible Meshy-scale position tracks alone', () => {
    const root = makeRoot([{ name: 'Spine01', y: 10.4 }]);
    const clip = new THREE.AnimationClip('dance', 1, [
      new THREE.VectorKeyframeTrack('Spine01.position', [0, 1], [0, 10.4, 0, 0, 10.5, 0]),
      new THREE.QuaternionKeyframeTrack('Spine01.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const out = adaptClipTracksToSkeleton(clip, root);
    expect(out).toBe(clip);
  });

  it('rescales Meshy cm keys onto Tripo meter bones that share a name', () => {
    const root = makeRoot([
      { name: 'Spine01', y: 0.0669 },
      { name: 'Head', y: 0.0309 },
      { name: 'L_Foot', y: 0.218 },
    ]);
    const clip = new THREE.AnimationClip('Library/dancing', 1, [
      new THREE.VectorKeyframeTrack('Spine01.position', [0, 1], [0, 10.43, 0, 0, 10.43, 0]),
      new THREE.VectorKeyframeTrack('Head.position', [0, 1], [0, 6.81, 0, 0, 6.81, 0]),
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 98, 0, 0, 99, 0]),
      new THREE.QuaternionKeyframeTrack('Spine01.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1]),
    ]);
    const out = adaptClipTracksToSkeleton(clip, root);
    expect(out).not.toBe(clip);
    expect(out.name).toContain('__skelAdapt');

    const spine = out.tracks.find((t) => t.name === 'Spine01.position');
    expect(spine.values[1]).toBeCloseTo(0.0669, 4);
    expect(spine.values[4]).toBeCloseTo(0.0669, 4);

    const head = out.tracks.find((t) => t.name === 'Head.position');
    expect(head.values[1]).toBeCloseTo(0.0309, 4);

    // No Hips / BoneRoot on this root — unmatched Hips track is dropped.
    expect(out.tracks.find((t) => t.name === 'Hips.position')).toBeUndefined();
  });

  it('remaps Mixamo quaternion tracks onto Tripo limbs without rewriting values', () => {
    const root = makeRoot([
      { name: 'BoneRoot', y: 0.5 },
      { name: 'L_Upperarm', y: 0.07 },
      { name: 'L_Forearm', y: 0.16 },
      { name: 'L_Thigh', y: 0.04 },
      { name: 'Head', y: 0.03 },
    ]);
    const q = [0, 0, 0, 1, 0, 0.1, 0, 0.995];
    const clip = new THREE.AnimationClip('Library/dancing', 1, [
      new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 1], q),
      new THREE.QuaternionKeyframeTrack('LeftForeArm.quaternion', [0, 1], q),
      new THREE.QuaternionKeyframeTrack('LeftUpLeg.quaternion', [0, 1], q),
      new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 1], q),
      new THREE.QuaternionKeyframeTrack('head_end.quaternion', [0, 1], q),
    ]);
    const out = adaptClipTracksToSkeleton(clip, root);
    const names = out.tracks.map((t) => t.name).sort();
    expect(names).toEqual([
      'Head.quaternion',
      'L_Forearm.quaternion',
      'L_Thigh.quaternion',
      'L_Upperarm.quaternion',
    ]);
    const arm = out.tracks.find((t) => t.name === 'L_Upperarm.quaternion');
    for (let i = 0; i < q.length; i += 1) {
      expect(arm.values[i]).toBeCloseTo(q[i], 5);
    }
  });

  it('leaves quaternion tracks absolute even when rest disagrees with bind', () => {
    // Relative-quat rewrite warped Tripo Mixamo runs; do not revive it.
    const bind = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
    const clipRest = new THREE.Quaternion();
    const clipMoved = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0));
    const root = makeRoot([{ name: 'LeftArm', quat: bind }]);
    const clip = new THREE.AnimationClip('tripo', 1, [
      new THREE.QuaternionKeyframeTrack(
        'LeftArm.quaternion',
        [0, 1],
        quatVals(clipRest, clipMoved),
      ),
    ]);
    expect(adaptClipTracksToSkeleton(clip, root)).toBe(clip);
  });

  it('pins huge clip translations when the bind bone sits at the origin', () => {
    const root = makeRoot([{ name: 'Head', y: 0 }]);
    const clip = new THREE.AnimationClip('bad', 1, [
      new THREE.VectorKeyframeTrack('Head.position', [0, 0.5], [0, 6.8, 0, 1, 7, 0]),
    ]);
    const out = adaptClipTracksToSkeleton(clip, root);
    const head = out.tracks.find((t) => t.name === 'Head.position');
    expect(head.values[1]).toBe(0);
    expect(head.values[4]).toBe(0);
  });

  it('wires adapt into MeshyModelPreview and Auto-rig Mixamo warning', () => {
    const preview = fs.readFileSync(
      path.join(SRC, 'editor/meshy/MeshyModelPreview.jsx'),
      'utf8',
    );
    expect(preview).toContain("from './adaptClipToSkeleton.js'");
    expect(preview).toContain('adaptClipTracksToSkeleton(clip, root)');
    const adapt = fs.readFileSync(
      path.join(SRC, 'editor/meshy/adaptClipToSkeleton.js'),
      'utf8',
    );
    expect(adapt).not.toContain('adaptQuaternionTrack');
    expect(adapt).not.toContain('QUAT_REST_MISMATCH_DEG');
    const results = fs.readFileSync(
      path.join(SRC, 'editor/tripo/TripoResults.jsx'),
      'utf8',
    );
    expect(results).toContain('Skeleton spec is not Mixamo');
    expect(results).toContain('Skeleton spec');
    expect(results).toContain("tripoSetFormValue('rig_spec'");
    expect(results).toContain('TRIPO_RIG_SPECS');
    expect(results).toContain("helpProps('tripo.autoRig.spec')");
  });
});

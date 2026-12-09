import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  createFootPlantIk,
  findPrimarySkinnedMesh,
  resolveArmIkChains,
  resolveBoneIndexByCandidates,
  resolveLegIkChains,
  resolveLookAtChain,
  solveCcdChain,
} from '../editor/meshy/footPlantIk.js';
import { MIXAMO_CLIP_BONE_CANDIDATES } from '../editor/meshy/adaptClipToSkeleton.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

function makeLegSkeleton(names) {
  const {
    hips = 'Hips',
    leftUp = 'LeftUpLeg',
    leftLeg = 'LeftLeg',
    leftFoot = 'LeftFoot',
    rightUp = 'RightUpLeg',
    rightLeg = 'RightLeg',
    rightFoot = 'RightFoot',
  } = names;

  const hipsB = new THREE.Bone();
  hipsB.name = hips;
  const lUp = new THREE.Bone();
  lUp.name = leftUp;
  const lLeg = new THREE.Bone();
  lLeg.name = leftLeg;
  const lFoot = new THREE.Bone();
  lFoot.name = leftFoot;
  const rUp = new THREE.Bone();
  rUp.name = rightUp;
  const rLeg = new THREE.Bone();
  rLeg.name = rightLeg;
  const rFoot = new THREE.Bone();
  rFoot.name = rightFoot;

  hipsB.add(lUp);
  lUp.add(lLeg);
  lLeg.add(lFoot);
  hipsB.add(rUp);
  rUp.add(rLeg);
  rLeg.add(rFoot);

  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.add(hipsB);

  const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
  const mat = new THREE.MeshBasicMaterial();
  const mesh = new THREE.SkinnedMesh(geo, mat);
  const bones = [hipsB, lUp, lLeg, lFoot, rUp, rLeg, rFoot];
  mesh.add(armature);
  mesh.bind(new THREE.Skeleton(bones));
  return { root: armature, mesh, bones };
}

function makeFullSkeleton() {
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  const spine = new THREE.Bone();
  spine.name = 'Spine';
  const neck = new THREE.Bone();
  neck.name = 'Neck';
  const head = new THREE.Bone();
  head.name = 'Head';
  const lArm = new THREE.Bone();
  lArm.name = 'LeftArm';
  const lFore = new THREE.Bone();
  lFore.name = 'LeftForeArm';
  const lHand = new THREE.Bone();
  lHand.name = 'LeftHand';
  const rArm = new THREE.Bone();
  rArm.name = 'RightArm';
  const rFore = new THREE.Bone();
  rFore.name = 'RightForeArm';
  const rHand = new THREE.Bone();
  rHand.name = 'RightHand';
  const lUp = new THREE.Bone();
  lUp.name = 'LeftUpLeg';
  const lLeg = new THREE.Bone();
  lLeg.name = 'LeftLeg';
  const lFoot = new THREE.Bone();
  lFoot.name = 'LeftFoot';
  const rUp = new THREE.Bone();
  rUp.name = 'RightUpLeg';
  const rLeg = new THREE.Bone();
  rLeg.name = 'RightLeg';
  const rFoot = new THREE.Bone();
  rFoot.name = 'RightFoot';

  hips.add(spine);
  spine.add(neck);
  neck.add(head);
  spine.add(lArm);
  lArm.add(lFore);
  lFore.add(lHand);
  spine.add(rArm);
  rArm.add(rFore);
  rFore.add(rHand);
  hips.add(lUp);
  lUp.add(lLeg);
  lLeg.add(lFoot);
  hips.add(rUp);
  rUp.add(rLeg);
  rLeg.add(rFoot);

  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.add(hips);

  const mesh = new THREE.SkinnedMesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.1),
    new THREE.MeshBasicMaterial(),
  );
  const bones = [
    hips, spine, neck, head,
    lArm, lFore, lHand, rArm, rFore, rHand,
    lUp, lLeg, lFoot, rUp, rLeg, rFoot,
  ];
  mesh.add(armature);
  mesh.bind(new THREE.Skeleton(bones));
  return { root: armature, mesh, bones };
}

describe('footPlantIk', () => {
  it('resolves Mixamo leg chains when parents are correct', () => {
    const { mesh } = makeLegSkeleton({});
    const chains = resolveLegIkChains(mesh);
    expect(chains.left).toEqual({ upLeg: 1, leg: 2, foot: 3 });
    expect(chains.right).toEqual({ upLeg: 4, leg: 5, foot: 6 });
  });

  it('resolves Tripo-native leg names via candidates', () => {
    const { mesh, bones } = makeLegSkeleton({
      hips: 'BoneRoot',
      leftUp: 'L_Thigh',
      leftLeg: 'L_Calf',
      leftFoot: 'L_Foot',
      rightUp: 'R_Thigh',
      rightLeg: 'R_Calf',
      rightFoot: 'R_Foot',
    });
    expect(resolveBoneIndexByCandidates(bones, MIXAMO_CLIP_BONE_CANDIDATES.LeftUpLeg)).toBe(1);
    expect(resolveBoneIndexByCandidates(bones, MIXAMO_CLIP_BONE_CANDIDATES.LeftFoot)).toBe(3);
    const chains = resolveLegIkChains(mesh);
    expect(chains.left?.foot).toBe(3);
    expect(chains.right?.foot).toBe(6);
  });

  it('resolves arm and look-at chains', () => {
    const { mesh } = makeFullSkeleton();
    const arms = resolveArmIkChains(mesh);
    expect(arms.left).toEqual({ hand: 6, foreArm: 5, arm: 4 });
    expect(arms.right).toEqual({ hand: 9, foreArm: 8, arm: 7 });
    const look = resolveLookAtChain(mesh);
    expect(look?.head).toBe(3);
    expect(look?.links).toContain(2);
  });

  it('returns null sides when bones are missing', () => {
    const bone = new THREE.Bone();
    bone.name = 'Hips';
    const mesh = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial(),
    );
    mesh.bind(new THREE.Skeleton([bone]));
    expect(resolveLegIkChains(mesh)).toEqual({ left: null, right: null });
    expect(resolveArmIkChains(mesh)).toEqual({ left: null, right: null });
    expect(resolveLookAtChain(mesh)).toBeNull();
    expect(createFootPlantIk(mesh)).toBeNull();
    expect(createFootPlantIk(null)).toBeNull();
  });

  it('creates floor targets without mutating skeleton.bones (keeps skinning/clips alive)', () => {
    const { mesh, root } = makeLegSkeleton({});
    const before = mesh.skeleton.bones.length;
    const plant = createFootPlantIk(mesh);
    expect(plant).toBeTruthy();
    expect(mesh.skeleton.bones.length).toBe(before);
    expect(root.getObjectByName('bbLeftFootIkTarget')).toBeTruthy();
    plant.update({ plantFeet: true, plantLeft: true, plantRight: false, plantFeetBlend: 1 });
    plant.dispose();
    expect(mesh.skeleton.bones.length).toBe(before);
    expect(root.getObjectByName('bbLeftFootIkTarget')).toBeFalsy();
  });

  it('solveCcdChain respects blend 0 (no pose change)', () => {
    const link = new THREE.Bone();
    link.name = 'Link';
    const effector = new THREE.Bone();
    effector.name = 'Eff';
    link.add(effector);
    link.position.set(0, 0, 0);
    effector.position.set(0, 1, 0);
    const root = new THREE.Group();
    root.add(link);
    root.updateMatrixWorld(true);
    const before = link.quaternion.clone();
    solveCcdChain(effector, new THREE.Vector3(1, 0, 0), [link], 8, 0);
    expect(link.quaternion.equals(before)).toBe(true);
  });

  it('solveCcdChain mid blend moves away from the start pose', () => {
    const link = new THREE.Bone();
    link.name = 'Link';
    const effector = new THREE.Bone();
    effector.name = 'Eff';
    link.add(effector);
    link.position.set(0, 0, 0);
    effector.position.set(0, 1, 0);
    const root = new THREE.Group();
    root.add(link);
    root.updateMatrixWorld(true);
    const before = link.quaternion.clone();
    solveCcdChain(effector, new THREE.Vector3(1, 0, 0), [link], 12, 0.5);
    expect(link.quaternion.angleTo(before)).toBeGreaterThan(1e-4);
  });

  it('findPrimarySkinnedMesh picks the richest skeleton', () => {
    const { mesh: a } = makeLegSkeleton({});
    const lone = new THREE.Bone();
    lone.name = 'Only';
    const b = new THREE.SkinnedMesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial(),
    );
    b.bind(new THREE.Skeleton([lone]));
    const root = new THREE.Group();
    root.add(b);
    root.add(a);
    expect(findPrimarySkinnedMesh(root)).toBe(a);
  });

  it('wires expanded preview IK through store, preview, and inspectors', () => {
    const preview = readSrc('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('plantFeet');
    expect(preview).toContain('plantHands');
    expect(preview).toContain('lookAt');
    expect(preview).toContain('createFootPlantIk');
    expect(preview).toContain('previewIkRef');
    expect(preview).toContain('getCamera');

    const store = readSrc('editor/layout/measuringRigStore.js');
    expect(store).toContain('plantLeft');
    expect(store).toContain('plantFeetBlend');
    expect(store).toContain('plantHandsBlend');
    expect(store).toContain('lookAtBlend');
    expect(store).toContain('plantFloorOffset');
    expect(store).toContain('plantHands');
    expect(store).toContain('lookAt');
    expect(store).toContain('getPreviewIkProps');
    expect(store).toContain('previewIkStoreHandlers');

    const controls = readSrc('editor/meshy/PreviewIkControls.jsx');
    expect(controls).toContain('Plant feet');
    expect(controls).toContain('Plant hands');
    expect(controls).toContain('Look at camera');
    expect(controls).toContain('bb-preview-ik__vslider');
    expect(controls).toContain('aria-orientation="vertical"');
    expect(controls).toContain('orient="vertical"');
    expect(controls).toContain('type="range"');
    const css = readSrc('styles/editor.css');
    expect(css).toContain('.bb-preview-ik__vslider');
    expect(css).toContain('slider-vertical');

    const animPanel = readSrc('editor/animation/AnimationInspectorPanel.jsx');
    expect(animPanel).toContain('PreviewIkControls');
    expect(animPanel).toContain('title="Preview IK"');
    expect(animPanel).toContain('storageKey="animation.previewIk"');
    expect(animPanel).toContain('helpNs="animation"');

    const animWs = readSrc('editor/animation/AnimationWorkspace.jsx');
    expect(animWs).toContain('getPreviewIkProps(measuringRig)');
    expect(animWs).toContain('previewIkStoreHandlers');

    const charPanel = readSrc('editor/characters/CharactersInspectorPanel.jsx');
    expect(charPanel).toContain('PreviewIkControls');
    expect(charPanel).toContain('title="Preview IK"');
    expect(charPanel).toContain('storageKey="characters.previewIk"');
    expect(charPanel).toContain('helpNs="characters"');

    const charWs = readSrc('editor/characters/CharactersWorkspace.jsx');
    expect(charWs).toContain('getPreviewIkProps(measuringRig)');

    const bar = readSrc('editor/layout/MeasuringRigBar.jsx');
    expect(bar).not.toContain('<span>Plant feet</span>');
    expect(bar).not.toContain('setPlantFeetVisible');
  });
});

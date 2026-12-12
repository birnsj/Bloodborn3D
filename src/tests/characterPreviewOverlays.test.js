import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  captureBoneBindLocals,
  computePreviewBounds,
  createScaleMarksGroup,
  createSkeletonHelpers,
  findSkeletonHelperTarget,
  groundObjectToFloor,
  meshHasSkeleton,
  PREVIEW_SCALE_RULER_X,
  restoreBoneBindLocals,
  scaleObjectToStandingHeight,
} from '../editor/meshy/modelPreviewOverlays.js';
import {
  CHARACTER_EYE_TO_STATURE_RATIO,
  getCharacterStatureMeters,
} from '../core/characterHeightPresets.js';
import { PREVIEW_SCALE_MARKS } from '../editor/meshy/previewScaleMarks.js';
import {
  closeEncyclopedia,
  getEncyclopediaUiState,
  openEncyclopedia,
} from '../ui/hoverHelp/encyclopediaUiStore.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

describe('character preview overlays', () => {
  it('exposes Metrics height marks matching Encyclopedia', () => {
    expect(PREVIEW_SCALE_MARKS.map((m) => m.id)).toEqual(['adult', 'teenager', 'child', 'wall']);
    expect(PREVIEW_SCALE_MARKS.map((m) => m.meters)).toEqual([1.6, 1.5, 1.2, 3.0]);
    expect(PREVIEW_SCALE_MARKS.every((m) => m.label && m.color != null)).toBe(true);
  });

  it('restores bone locals without skeleton.pose() bake', () => {
    const root = new THREE.Group();
    const armature = new THREE.Group();
    armature.name = 'Armature';
    armature.scale.setScalar(0.01);
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(-1.13, 88.97, -1.2);
    hips.scale.set(1, 1, 1);
    armature.add(hips);
    root.add(armature);

    const locals = captureBoneBindLocals(root);
    expect(locals).toHaveLength(1);
    hips.position.set(0, 0.89, 0);
    hips.scale.setScalar(0.01);
    restoreBoneBindLocals(root, locals);
    expect(hips.position.y).toBeCloseTo(88.97, 5);
    expect(hips.scale.x).toBeCloseTo(1, 5);
    expect(armature.scale.x).toBeCloseTo(0.01, 5);
  });

  it('detects skinned meshes and builds SkeletonHelpers', () => {
    const root = new THREE.Group();
    expect(meshHasSkeleton(root)).toBe(false);
    expect(createSkeletonHelpers(root)).toEqual([]);

    const geo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const mat = new THREE.MeshBasicMaterial();
    const bone = new THREE.Bone();
    bone.position.y = 0.5;
    const skeleton = new THREE.Skeleton([bone]);
    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.add(bone);
    skinned.bind(skeleton);
    root.add(skinned);

    expect(meshHasSkeleton(root)).toBe(true);
    const helpers = createSkeletonHelpers(root);
    expect(helpers).toHaveLength(1);
    expect(helpers[0].isSkeletonHelper).toBe(true);
    helpers.forEach((h) => {
      h.geometry?.dispose?.();
      h.material?.dispose?.();
    });
    geo.dispose();
    mat.dispose();
  });

  it('targets Armature (bone parent) for Meshy-style sibling SkinnedMesh', () => {
    // Armature
    //   ├── SkinnedMesh (no bone children)
    //   └── Hips (Bone)
    const armature = new THREE.Group();
    armature.name = 'Armature';
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    const spine = new THREE.Bone();
    spine.name = 'Spine';
    hips.add(spine);
    const geo = new THREE.BoxGeometry(0.4, 1.7, 0.3);
    const mat = new THREE.MeshBasicMaterial();
    const skinned = new THREE.SkinnedMesh(geo, mat);
    const skeleton = new THREE.Skeleton([hips, spine]);
    skinned.bind(skeleton);
    armature.add(skinned);
    armature.add(hips);

    expect(findSkeletonHelperTarget(skinned)).toBe(armature);
    const helpers = createSkeletonHelpers(armature);
    expect(helpers).toHaveLength(1);
    // Helper must have discovered bones (empty if target were only the mesh).
    expect(helpers[0].geometry.getAttribute('position').count).toBeGreaterThan(0);

    helpers.forEach((h) => {
      h.geometry?.dispose?.();
      h.material?.dispose?.();
    });
    geo.dispose();
    mat.dispose();
  });

  it('builds scale marks from the grid floor with one segment per Metrics height', () => {
    const group = createScaleMarksGroup(0);
    expect(group.name).toBe('bbScaleMarks');
    const markLines = group.children.filter((c) => c.userData?.scaleMarkId);
    expect(markLines).toHaveLength(PREVIEW_SCALE_MARKS.length);
    const ids = markLines.map((c) => c.userData.scaleMarkId).sort();
    expect(ids).toEqual([...PREVIEW_SCALE_MARKS.map((m) => m.id)].sort());
    for (const mark of PREVIEW_SCALE_MARKS) {
      const line = markLines.find((c) => c.userData.scaleMarkId === mark.id);
      expect(line.userData.scaleMarkY).toBe(mark.meters);
    }
    expect(PREVIEW_SCALE_RULER_X % 0.5).toBe(0);
    group.traverse((child) => {
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    });
  });

  it('grounds a mesh so feet sit on the grid plane', () => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.8, 0.3),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(2, 5, -1);
    mesh.updateMatrixWorld(true);
    groundObjectToFloor(mesh, 0);
    const box = computePreviewBounds(mesh);
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(Math.abs(box.min.x + box.max.x)).toBeLessThan(1e-5);
    expect(Math.abs(box.min.z + box.max.z)).toBeLessThan(1e-5);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('preview bounds use bind-pose meters, ignoring Meshy Armature 0.01 scale', () => {
    const geo = new THREE.BoxGeometry(0.5, 1.7, 0.3);
    geo.computeBoundingBox();
    const mat = new THREE.MeshBasicMaterial();
    const bone = new THREE.Bone();
    bone.position.y = 90; // Meshy-style cm bone before armature scale
    const skeleton = new THREE.Skeleton([bone]);
    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.add(bone);
    skinned.bind(skeleton);
    const armature = new THREE.Group();
    armature.scale.setScalar(0.01);
    armature.add(skinned);
    armature.updateMatrixWorld(true);

    const preview = computePreviewBounds(armature);
    const size = new THREE.Vector3();
    preview.getSize(size);
    expect(size.y).toBeCloseTo(1.7, 2);
    expect(size.y).toBeLessThan(5);

    geo.dispose();
    mat.dispose();
  });

  it('scales standing height so Age eye mark matches human eye/stature ratio', () => {
    const geo = new THREE.BoxGeometry(0.4, 2.0, 0.3);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);
    const root = new THREE.Group();
    root.add(mesh);
    groundObjectToFloor(root, 0);
    const stature = getCharacterStatureMeters('child');
    scaleObjectToStandingHeight(root, stature);
    groundObjectToFloor(root, 0);
    const box = computePreviewBounds(root);
    expect(box.max.y - box.min.y).toBeCloseTo(stature, 2);
    // Eyes ≈ stature × ratio → Child eye mark (default 1.2 m).
    expect(stature * CHARACTER_EYE_TO_STATURE_RATIO).toBeCloseTo(1.2, 3);
    geo.dispose();
    mat.dispose();
  });
});

describe('encyclopediaUiStore', () => {
  it('opens with optional term deep-link and closes', () => {
    closeEncyclopedia();
    const opened = openEncyclopedia('building-set');
    expect(opened.open).toBe(true);
    expect(opened.termId).toBe('building-set');
    expect(getEncyclopediaUiState().session).toBe(opened.session);
    const again = openEncyclopedia();
    expect(again.session).toBeGreaterThan(opened.session);
    expect(again.termId).toBe(null);
    closeEncyclopedia();
    expect(getEncyclopediaUiState().open).toBe(false);
  });
});

describe('characters help', () => {
  it('documents Show Rig, scale marks, Metrics, and inspector panels', () => {
    expect(getHelpEntry('workspace.characters')?.body).toMatch(/Show Rig/);
    expect(getHelpEntry('workspace.characters')?.body).toMatch(/Ragdoll/);
    expect(getHelpEntry('characters.showRig')?.title).toBe('Show Rig');
    expect(getHelpEntry('characters.scaleMarks')?.body).toMatch(/eye lines/i);
    expect(getHelpEntry('characters.openMetrics')?.body).toMatch(/Building set/);
    expect(getHelpEntry('characters.inspector')?.title).toBe('Character inspector');
    expect(getHelpEntry('characters.rigCheck')?.body).toMatch(/Test\/Idle/);
    expect(getHelpEntry('characters.meshAsset')?.body).toMatch(/skinned|rigged/i);
    expect(getHelpEntry('characters.category')?.title).toBe('Category');
    expect(getHelpEntry('animation.collapseAll')?.title).toMatch(/Collapse All/);
    expect(getHelpEntry('characters.settings')?.body).toMatch(/height/);
    expect(getHelpEntry('characters.ragdoll')?.body).toMatch(/gravity|impulse|Rapier/i);
    expect(getHelpEntry('workspace.animation')?.body).toMatch(/Text-to-Motion|clip/i);
    expect(getHelpEntry('animation.textToMotion')?.body).toMatch(/retarget/);
    expect(getHelpEntry('animation.addToLibrary')?.title).toBe('Add to library');
    expect(getHelpEntry('animation.disableRootMotion')?.title).toBe('Disable root motion');
  });
});


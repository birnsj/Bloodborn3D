import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  RAGDOLL_EDITOR_SHADE_MODES,
  RAGDOLL_EDITOR_VIEW_ANGLES,
  applyRagdollEditorViewAngle,
  beginRagdollEditorShade,
} from '../editor/characters/ragdollEditorOrthoBlit.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('ragdollEditorOrthoBlit', () => {
  it('hides skybox and collision floor; Floor checkbox toggles ground/grid', () => {
    const blit = read('editor/characters/ragdollEditorOrthoBlit.js');
    expect(blit).toContain('PreviewSkyRig.Sky');
    expect(blit).toContain('bbRagdollColFloor');
    expect(blit).toContain('PreviewSkyRig.Ground');
    expect(blit).toContain('PreviewGrid');
    expect(blit).toContain('setShowFloor');
    const panel = read('editor/characters/RagdollEditorPanel.jsx');
    expect(panel).toContain('ragdollEditorFloor');
    expect(panel).toContain('Floor');
    const setup = read('editor/characters/setupRagdollEditorOrthoView.js');
    expect(setup).toContain("obj.name === 'bbRagdollColFloor'");
  });

  it('exposes Front Side Back Top presets', () => {
    expect(RAGDOLL_EDITOR_VIEW_ANGLES.map((a) => a.id)).toEqual([
      'front', 'side', 'back', 'top',
    ]);
  });

  it('exposes shade dropdown modes', () => {
    expect(RAGDOLL_EDITOR_SHADE_MODES.map((m) => m.id)).toEqual([
      'textured', 'untextured', 'wireframe', 'capsules',
    ]);
  });

  it('places the camera for each angle toward the box center', () => {
    const box = new THREE.Box3(
      new THREE.Vector3(-0.3, 0, -0.2),
      new THREE.Vector3(0.3, 1.7, 0.2),
    );
    const center = new THREE.Vector3();
    box.getCenter(center);
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 50);

    applyRagdollEditorViewAngle('front', box, cam, 1);
    expect(cam.position.z).toBeLessThan(center.z);

    applyRagdollEditorViewAngle('back', box, cam, 1);
    expect(cam.position.z).toBeGreaterThan(center.z);

    applyRagdollEditorViewAngle('side', box, cam, 1);
    expect(cam.position.x).toBeGreaterThan(center.x);

    applyRagdollEditorViewAngle('top', box, cam, 1);
    expect(cam.position.y).toBeGreaterThan(center.y);
  });

  it('capsules shade hides meshes and restore brings them back', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    root.add(mesh);
    const shade = beginRagdollEditorShade(root, 'capsules');
    expect(mesh.visible).toBe(false);
    shade.restore();
    expect(mesh.visible).toBe(true);
  });

  it('wireframe shade toggles material.wireframe then restores', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: false });
    root.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat));
    const shade = beginRagdollEditorShade(root, 'wireframe');
    expect(mat.wireframe).toBe(true);
    shade.restore();
    expect(mat.wireframe).toBe(false);
  });
});

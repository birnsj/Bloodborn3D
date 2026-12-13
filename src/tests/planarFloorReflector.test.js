import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';
import {
  pickPlanarFloorMesh,
  pickPlanarReflectiveSlabs,
  describePlanarReflectiveSlab,
  describePlanarReflectiveFace,
  planarFloorMixOpacity,
  isPlanarReflectionEditorChrome,
  PLANAR_FLOOR_MAX_ROUGHNESS,
  MAX_PLANAR_REFLECTORS,
  PlanarFloorReflectorManager,
} from '../runtime/planarFloorReflector.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeSlabMesh({
  reflective = true,
  roughness = 0.18,
  metalness = 0.35,
  size = [4, 0.1, 4],
  position = [0, 0, 0],
  rotation = [0, 0, 0],
} = {}) {
  const geo = new THREE.BoxGeometry(...size);
  const mat = new THREE.MeshStandardMaterial({ roughness, metalness, color: 0x8e8478 });
  mat.userData.bbReflective = reflective;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.updateMatrixWorld(true);
  return mesh;
}

describe('planarFloorReflector', () => {
  it('picks the largest Reflective slab (floor or wall)', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ size: [4, 0.1, 4] });
    const wall = makeSlabMesh({ size: [0.1, 3, 6], position: [2, 1.5, 0] });
    scene.add(floor, wall);
    // Wall face 3*6=18 > floor 4*4=16
    expect(pickPlanarFloorMesh(scene)).toBe(wall);
  });

  it('ignores non-Reflective slabs; Reflective walls with high roughness still qualify', () => {
    const scene = new THREE.Scene();
    scene.add(makeSlabMesh({ reflective: false, roughness: 0.1 }));
    expect(pickPlanarFloorMesh(scene)).toBeNull();
    const wall = makeSlabMesh({
      reflective: true,
      roughness: 1,
      size: [0.2, 3, 6],
      position: [2, 1.5, 0],
    });
    // Mimic PBR wall: scalar 1 + roughnessMap (test-room paneling).
    wall.material.roughnessMap = new THREE.DataTexture(new Uint8Array([255]), 1, 1);
    scene.clear();
    scene.add(wall);
    expect(pickPlanarFloorMesh(scene)).toBe(wall);
  });

  it('describes wall slabs with a sideways normal', () => {
    const wall = makeSlabMesh({ size: [0.2, 3, 5], position: [0, 1.5, 0] });
    const desc = describePlanarReflectiveSlab(wall);
    expect(desc).toBeTruthy();
    expect(Math.abs(desc.quaternion.x) + Math.abs(desc.quaternion.z)).toBeGreaterThan(0.1);
    // Plane sits on ±X face, not flat on XZ.
    expect(Math.abs(desc.position.x)).toBeGreaterThan(0.05);
  });

  it('describes rotated ramps via world matrix', () => {
    const ramp = makeSlabMesh({
      size: [4, 0.1, 2],
      position: [0, 1, 0],
      rotation: [Math.PI / 6, 0, 0],
    });
    const desc = describePlanarReflectiveSlab(ramp);
    expect(desc).toBeTruthy();
    expect(desc.area).toBeGreaterThan(1);
    // Normal is tilted off world +Y.
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(desc.quaternion);
    expect(Math.abs(n.y)).toBeLessThan(0.99);
    expect(Math.abs(n.y)).toBeGreaterThan(0.5);
  });

  it('picks multiple slabs up to the cap', () => {
    const scene = new THREE.Scene();
    scene.add(makeSlabMesh({ size: [8, 0.1, 8] }));
    scene.add(makeSlabMesh({ size: [0.1, 3, 6], position: [4, 1.5, 0] }));
    scene.add(makeSlabMesh({ size: [0.1, 3, 5], position: [-4, 1.5, 0] }));
    const slabs = pickPlanarReflectiveSlabs(scene, 0.45, 2);
    expect(slabs).toHaveLength(2);
    expect(slabs[0].area).toBeGreaterThanOrEqual(slabs[1].area);
  });

  it('mix opacity rises as roughness drops / metalness rises', () => {
    const wet = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0.5 });
    wet.userData.bbPlanarMix = 1;
    const dull = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
    dull.userData.bbPlanarMix = 1;
    expect(planarFloorMixOpacity(wet)).toBeGreaterThan(planarFloorMixOpacity(dull));
    expect(planarFloorMixOpacity(wet)).toBeLessThanOrEqual(0.72);
    expect(planarFloorMixOpacity(dull)).toBeGreaterThan(0);
  });

  it('roughnessMap + scalar 1 still gets planar mix; low Mix stays quiet on walls', () => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.roughnessMap = new THREE.DataTexture(new Uint8Array([128]), 1, 1);
    mat.userData.bbPlanarMix = 1;
    expect(planarFloorMixOpacity(mat, 1)).toBeGreaterThan(0.1);
    // Planar Mix 1 unlocks walls to the same strength as floors.
    expect(planarFloorMixOpacity(mat, 0)).toBeCloseTo(planarFloorMixOpacity(mat, 1), 5);
    mat.userData.bbPlanarMix = 0.28;
    expect(planarFloorMixOpacity(mat, 0)).toBeLessThan(planarFloorMixOpacity(mat, 1));
  });

  it('Planar Mix scales the blend; 0 kills sparkle; Mix 1 works on walls', () => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0, metalness: 1 });
    expect(planarFloorMixOpacity(mat)).toBeLessThan(0.25);
    mat.userData.bbPlanarMix = 1;
    expect(planarFloorMixOpacity(mat, 0)).toBeGreaterThan(0.45);
    expect(planarFloorMixOpacity(mat, 1)).toBeGreaterThan(0.45);
    mat.userData.bbPlanarMix = 0.2;
    expect(planarFloorMixOpacity(mat, 1)).toBeLessThan(0.2);
    mat.userData.bbPlanarMix = 0;
    expect(planarFloorMixOpacity(mat)).toBe(0);
  });

  it('planar Reflector draws above Surface face-fill', () => {
    const scene = new THREE.Scene();
    scene.add(makeSlabMesh({ size: [4, 0.1, 4] }));
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(512, 512);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer);
    expect(mgr.reflector.renderOrder).toBeGreaterThanOrEqual(12);
    mgr.dispose();
  });

  it('picks only Reflective faces on a multi-material box', () => {
    const scene = new THREE.Scene();
    const geo = new THREE.BoxGeometry(2, 3, 0.2);
    const mats = BOX_SURFACE_IDS.map(() => {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.4 });
      m.userData.bbReflective = false;
      return m;
    });
    // Only +Z face Reflective.
    mats[BOX_SURFACE_IDS.indexOf('pz')].userData.bbReflective = true;
    const mesh = new THREE.Mesh(geo, mats);
    mesh.userData.surfaceScheme = 'box';
    mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
    mesh.userData.pickable = true;
    scene.add(mesh);

    const slabs = pickPlanarReflectiveSlabs(scene);
    expect(slabs).toHaveLength(1);
    expect(slabs[0].surfaceId).toBe('pz');
    expect(slabs[0].mesh).toBe(mesh);

    const face = describePlanarReflectiveFace(
      mesh,
      'pz',
      mats[BOX_SURFACE_IDS.indexOf('pz')],
    );
    expect(face).toBeTruthy();
    expect(face.area).toBeGreaterThan(1);
  });

  it('sync creates oriented Reflectors for floor and wall without replacing materials', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ size: [4, 0.1, 4] });
    const wall = makeSlabMesh({ size: [0.15, 3, 4], position: [2, 1.5, 0] });
    scene.add(floor, wall);
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(512, 512);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer);
    expect(mgr.entries.length).toBe(2);
    expect(mgr.reflector).toBeTruthy();
    expect(mgr.reflector.material.transparent).toBe(true);
    expect(floor.userData.bbHasPlanarFloorReflector).toBe(true);
    expect(wall.userData.bbHasPlanarFloorReflector).toBe(true);
    expect(floor.material.userData.bbReflective).toBe(true);
    mgr.dispose();
    expect(mgr.entries).toHaveLength(0);
    expect(floor.userData.bbHasPlanarFloorReflector).toBeUndefined();
  });

  it('SceneView owns the manager; SSR skips planar sources', () => {
    const sceneViewSrc = readFileSync(join(root, 'runtime/SceneView.js'), 'utf8');
    const viewportSrc = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    const ppSrc = readFileSync(join(root, 'runtime/postprocessing/PostProcessingController.js'), 'utf8');
    const planarSrc = readFileSync(join(root, 'runtime/planarFloorReflector.js'), 'utf8');
    expect(sceneViewSrc).toMatch(/PlanarFloorReflectorManager/);
    expect(viewportSrc).toMatch(/planarFloorReflector\?\.sync/);
    expect(ppSrc).toMatch(/bbHasPlanarFloorReflector/);
    expect(planarSrc).toMatch(/describePlanarReflectiveSlab/);
    expect(planarSrc).toMatch(/MAX_PLANAR_REFLECTORS/);
    expect(PLANAR_FLOOR_MAX_ROUGHNESS).toBeCloseTo(0.45);
    expect(MAX_PLANAR_REFLECTORS).toBe(6);
  });

  it('hides Game View (G) editor chrome from planar reflections', () => {
    const helper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    helper.userData.editorOnly = true;
    const grid = new THREE.GridHelper(10, 10);
    const edges = new THREE.LineSegments();
    edges.userData.viewportEdgesOverlay = true;
    const preview = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    preview.userData.placementIgnore = true;
    const gizmo = new THREE.Group();
    gizmo.name = 'BrushGizmo';
    const gameplay = makeSlabMesh();
    expect(isPlanarReflectionEditorChrome(helper)).toBe(true);
    expect(isPlanarReflectionEditorChrome(grid)).toBe(true);
    expect(isPlanarReflectionEditorChrome(edges)).toBe(true);
    expect(isPlanarReflectionEditorChrome(preview)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gizmo)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gameplay)).toBe(false);
  });
});

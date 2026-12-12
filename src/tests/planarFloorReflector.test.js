import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  pickPlanarFloorMesh,
  planarFloorMixOpacity,
  isPlanarReflectionEditorChrome,
  PLANAR_FLOOR_MAX_ROUGHNESS,
  PlanarFloorReflectorManager,
} from '../runtime/planarFloorReflector.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeFloorMesh({ reflective = true, roughness = 0.18, metalness = 0.35, size = [4, 0.1, 4] } = {}) {
  const geo = new THREE.BoxGeometry(...size);
  const mat = new THREE.MeshStandardMaterial({ roughness, metalness, color: 0x8e8478 });
  mat.userData.bbReflective = reflective;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, 0);
  mesh.updateMatrixWorld(true);
  return mesh;
}

describe('planarFloorReflector', () => {
  it('picks the largest flat Reflective mesh under max roughness', () => {
    const scene = new THREE.Scene();
    const small = makeFloorMesh({ size: [2, 0.1, 2] });
    const large = makeFloorMesh({ size: [8, 0.1, 8] });
    const wall = makeFloorMesh({ size: [0.2, 4, 4], roughness: 0.1 });
    scene.add(small, large, wall);
    expect(pickPlanarFloorMesh(scene)).toBe(large);
  });

  it('ignores non-Reflective and rough floors', () => {
    const scene = new THREE.Scene();
    scene.add(makeFloorMesh({ reflective: false, roughness: 0.1 }));
    scene.add(makeFloorMesh({ reflective: true, roughness: 0.9 }));
    expect(pickPlanarFloorMesh(scene)).toBeNull();
  });

  it('mix opacity rises as roughness drops / metalness rises', () => {
    const wet = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0.5 });
    const dull = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
    expect(planarFloorMixOpacity(wet)).toBeGreaterThan(planarFloorMixOpacity(dull));
    expect(planarFloorMixOpacity(wet)).toBeLessThanOrEqual(0.65);
    expect(planarFloorMixOpacity(dull)).toBeGreaterThanOrEqual(0.22);
  });

  it('sync creates a transparent Reflector above the floor without replacing the mesh material', () => {
    const scene = new THREE.Scene();
    const floor = makeFloorMesh();
    scene.add(floor);
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(512, 512);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer);
    expect(mgr.reflector).toBeTruthy();
    expect(mgr.reflector.isReflector).toBe(true);
    expect(mgr.reflector.material.transparent).toBe(true);
    expect(mgr.reflector.material.depthWrite).toBe(false);
    expect(mgr.reflector.userData.bbPlanarFloorReflector).toBe(true);
    expect(floor.userData.bbHasPlanarFloorReflector).toBe(true);
    expect(floor.material.userData.bbReflective).toBe(true);
    expect(mgr.reflector.position.y).toBeGreaterThan(floor.position.y);
    mgr.dispose();
    expect(mgr.reflector).toBeNull();
    expect(floor.userData.bbHasPlanarFloorReflector).toBeUndefined();
  });

  it('SceneView owns the manager; SSR skips planar floor sources', () => {
    const sceneViewSrc = readFileSync(join(root, 'runtime/SceneView.js'), 'utf8');
    const viewportSrc = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    const ppSrc = readFileSync(join(root, 'runtime/postprocessing/PostProcessingController.js'), 'utf8');
    const planarSrc = readFileSync(join(root, 'runtime/planarFloorReflector.js'), 'utf8');
    expect(sceneViewSrc).toMatch(/PlanarFloorReflectorManager/);
    expect(sceneViewSrc).toMatch(/planarFloorReflector/);
    expect(viewportSrc).toMatch(/planarFloorReflector\?\.sync/);
    expect(ppSrc).toMatch(/bbHasPlanarFloorReflector/);
    expect(planarSrc).toMatch(/isPlanarReflectionEditorChrome/);
    expect(PLANAR_FLOOR_MAX_ROUGHNESS).toBeCloseTo(0.45);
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
    const gameplay = makeFloorMesh();
    expect(isPlanarReflectionEditorChrome(helper)).toBe(true);
    expect(isPlanarReflectionEditorChrome(grid)).toBe(true);
    expect(isPlanarReflectionEditorChrome(edges)).toBe(true);
    expect(isPlanarReflectionEditorChrome(preview)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gizmo)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gameplay)).toBe(false);
  });
});

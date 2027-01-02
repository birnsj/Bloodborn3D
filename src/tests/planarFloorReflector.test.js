import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

// The material-driven allocation is off by default; these tests exercise it explicitly.
const LEGACY = { legacyAllocation: true };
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
  planarReflectorScore,
  isPlanarReflectionEditorChrome,
  PLANAR_FLOOR_MAX_ROUGHNESS,
  MAX_PLANAR_REFLECTORS,
  MAX_PLANAR_REFLECTORS_PLAY,
  PLANAR_RT_MAX_PLAY,
  PLANAR_OPACITY_SKIP,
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
  it('prefers floors over larger walls when Planar Mix is at the default', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ size: [4, 0.1, 4] });
    const wall = makeSlabMesh({ size: [0.1, 3, 6], position: [2, 1.5, 0] });
    scene.add(floor, wall);
    // Wall area is larger, but floor-facing score wins the budget.
    expect(pickPlanarFloorMesh(scene)).toBe(floor);
    expect(planarReflectorScore(describePlanarReflectiveSlab(floor)))
      .toBeGreaterThan(planarReflectorScore(describePlanarReflectiveSlab(wall)));
  });

  it('ignores non-Reflective slabs; Reflective floors with roughnessMap still qualify', () => {
    const scene = new THREE.Scene();
    scene.add(makeSlabMesh({ reflective: false, roughness: 0.1 }));
    expect(pickPlanarFloorMesh(scene)).toBeNull();
    const floor = makeSlabMesh({
      reflective: true,
      roughness: 1,
      size: [6, 0.2, 6],
    });
    // Mimic PBR floor: scalar 1 + roughnessMap.
    floor.material.roughnessMap = new THREE.DataTexture(new Uint8Array([255]), 1, 1);
    scene.clear();
    scene.add(floor);
    expect(pickPlanarFloorMesh(scene)).toBe(floor);
  });

  it('skips vertical walls for planar Reflectors (avoids stretch smear)', () => {
    const scene = new THREE.Scene();
    const wall = makeSlabMesh({
      reflective: true,
      roughness: 0.05,
      metalness: 1,
      size: [0.2, 3, 6],
      position: [2, 1.5, 0],
    });
    wall.material.userData.bbPlanarMix = 1;
    scene.add(wall);
    expect(pickPlanarFloorMesh(scene)).toBeNull();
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
    scene.add(makeSlabMesh({ size: [6, 0.1, 6], position: [10, 0, 0] }));
    scene.add(makeSlabMesh({ size: [4, 0.1, 4], position: [-10, 0, 0] }));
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

  it('roughnessMap + scalar 1 still gets planar mix on floors', () => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.roughnessMap = new THREE.DataTexture(new Uint8Array([128]), 1, 1);
    mat.userData.bbPlanarMix = 1;
    expect(planarFloorMixOpacity(mat, 1)).toBeGreaterThan(0.1);
  });

  it('Planar Mix scales the blend; 0 kills sparkle; Mix 1 works on floors', () => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0, metalness: 1 });
    expect(planarFloorMixOpacity(mat)).toBeLessThan(0.25);
    mat.userData.bbPlanarMix = 1;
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
    mgr.sync(renderer, LEGACY);
    expect(mgr.reflector.renderOrder).toBeGreaterThanOrEqual(12);
    mgr.dispose();
  });

  it('picks only Reflective floor faces on a multi-material box', () => {
    const scene = new THREE.Scene();
    // Wide flat slab so +Y is a real floor and +Z is a thin vertical edge.
    const geo = new THREE.BoxGeometry(4, 0.2, 4);
    const mats = BOX_SURFACE_IDS.map(() => {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.4 });
      m.userData.bbReflective = false;
      return m;
    });
    // +Y (floor) Reflective — vertical +Z is skipped for planar.
    mats[BOX_SURFACE_IDS.indexOf('py')].userData.bbReflective = true;
    mats[BOX_SURFACE_IDS.indexOf('pz')].userData.bbReflective = true;
    const mesh = new THREE.Mesh(geo, mats);
    mesh.userData.surfaceScheme = 'box';
    mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
    mesh.userData.pickable = true;
    scene.add(mesh);

    const slabs = pickPlanarReflectiveSlabs(scene);
    expect(slabs).toHaveLength(1);
    expect(slabs[0].surfaceId).toBe('py');
    expect(slabs[0].mesh).toBe(mesh);

    const face = describePlanarReflectiveFace(
      mesh,
      'py',
      mats[BOX_SURFACE_IDS.indexOf('py')],
    );
    expect(face).toBeTruthy();
    expect(face.area).toBeGreaterThan(1);
  });

  it('sync creates a floor Reflector and skips walls', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ size: [4, 0.1, 4] });
    const wall = makeSlabMesh({ size: [0.15, 3, 4], position: [2, 1.5, 0] });
    wall.material.userData.bbPlanarMix = 1;
    scene.add(floor, wall);
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(512, 512);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, LEGACY);
    expect(mgr.entries.length).toBe(1);
    expect(mgr.reflector).toBeTruthy();
    expect(mgr.reflector.material.transparent).toBe(true);
    expect(floor.userData.bbHasPlanarFloorReflector).toBe(true);
    expect(wall.userData.bbHasPlanarFloorReflector).toBeUndefined();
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

  it('hides Game View (G) editor chrome, lensflares, and atmosphere from planar reflections', () => {
    const helper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    helper.userData.editorOnly = true;
    const grid = new THREE.GridHelper(10, 10);
    const edges = new THREE.LineSegments();
    edges.userData.viewportEdgesOverlay = true;
    const preview = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    preview.userData.placementIgnore = true;
    const gizmo = new THREE.Group();
    gizmo.name = 'BrushGizmo';
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    flare.userData.bbLensflare = true;
    const atmosphere = new THREE.Group();
    atmosphere.name = 'AtmosphereRoot';
    const gameplay = makeSlabMesh();
    const character = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.4));
    character.userData.editorOnly = true;
    character.userData.viewportDisplayContent = true;
    expect(isPlanarReflectionEditorChrome(helper)).toBe(true);
    expect(isPlanarReflectionEditorChrome(grid)).toBe(true);
    expect(isPlanarReflectionEditorChrome(edges)).toBe(true);
    expect(isPlanarReflectionEditorChrome(preview)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gizmo)).toBe(true);
    expect(isPlanarReflectionEditorChrome(flare)).toBe(true);
    expect(isPlanarReflectionEditorChrome(atmosphere)).toBe(true);
    expect(isPlanarReflectionEditorChrome(gameplay)).toBe(false);
    expect(isPlanarReflectionEditorChrome(character)).toBe(false);
  });

  it('Play mode uses a tighter Reflector count and RT size', () => {
    const scene = new THREE.Scene();
    for (let i = 0; i < 5; i += 1) {
      scene.add(makeSlabMesh({
        size: [4, 0.1, 4],
        position: [i * 5, 0, 0],
        roughness: 0.05,
        metalness: 0.8,
      }));
    }
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(1920, 1080);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, { ...LEGACY, playMode: true });
    expect(mgr.entries.length).toBeLessThanOrEqual(MAX_PLANAR_REFLECTORS_PLAY);
    expect(mgr._rtSize).toBeLessThanOrEqual(PLANAR_RT_MAX_PLAY);
    expect(MAX_PLANAR_REFLECTORS_PLAY).toBeLessThan(MAX_PLANAR_REFLECTORS);
    mgr.dispose();
  });

  it('does not redraw the reflection inside depth, normal or mask passes', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ size: [4, 0.1, 4] });
    floor.material.userData.bbPlanarMix = 1;
    scene.add(floor);
    const renderer = {
      autoClear: true,
      xr: { enabled: false },
      shadowMap: { autoUpdate: true },
      state: { buffers: { depth: { setMask() {} } }, viewport() {} },
      getDrawingBufferSize: (v) => v.set(512, 512),
      getRenderTarget: () => null,
      setRenderTarget() {},
      render: vi.fn(),
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, LEGACY);
    const { reflector } = mgr;
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 3, 3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);
    const draw = () => reflector.onBeforeRender(renderer, scene, camera);

    // Atmosphere depth and SSR normals.
    scene.overrideMaterial = new THREE.MeshDepthMaterial();
    draw();
    scene.overrideMaterial = null;
    // SSR metalness mask swaps each mesh material instead.
    const own = reflector.material;
    reflector.material = new THREE.MeshBasicMaterial();
    draw();
    reflector.material = own;
    expect(renderer.render).not.toHaveBeenCalled();

    draw();
    expect(renderer.render).toHaveBeenCalledTimes(1);
    mgr.dispose();
  });

  it('hides Reflectors when Planar Mix opacity is below the skip threshold', () => {
    const scene = new THREE.Scene();
    const floor = makeSlabMesh({ roughness: 0.05 });
    floor.material.userData.bbPlanarMix = 0;
    scene.add(floor);
    const renderer = {
      getDrawingBufferSize(v) {
        return v.set(512, 512);
      },
    };
    const mgr = new PlanarFloorReflectorManager(scene);
    mgr.sync(renderer, LEGACY);
    // Mix 0 → not picked (score skip) or no visible entry.
    expect(mgr.entries.every((e) => e.reflector.visible === false || planarFloorMixOpacity(e.source.material) < PLANAR_OPACITY_SKIP)).toBe(true);
    expect(mgr.entries.length).toBe(0);
    mgr.dispose();
  });
});

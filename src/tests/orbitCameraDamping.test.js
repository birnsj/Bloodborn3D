// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  applyOrbitDampingFromFloatiness,
  DEFAULT_EDITOR_SETTINGS,
  orbitDampingFromFloatiness,
  saveEditorSettings,
} from '../editor/editorSettingsPrefs.js';
import { createPreviewCameraRig } from '../editor/preview/previewCameraRig.js';
import { configureOrbitForPane } from '../editor/viewport/viewportRuntimeBridge.js';

function makeControls() {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: 400 });
  Object.defineProperty(canvas, 'clientHeight', { value: 400 });
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0, 0);
  controls.update();
  return { camera, canvas, controls };
}

describe('orbit camera damping', () => {
  it('turns damping off at floatiness 0 and maps a nonzero coast', () => {
    const { controls } = makeControls();
    applyOrbitDampingFromFloatiness(controls, 0);
    expect(controls.enableDamping).toBe(false);

    applyOrbitDampingFromFloatiness(controls, 68);
    const mapped = orbitDampingFromFloatiness(68);
    expect(controls.enableDamping).toBe(true);
    expect(controls.dampingFactor).toBeCloseTo(mapped.dampingFactor, 6);
    controls.dispose();
  });

  it('stops pan and orbit on the next update when damping is zero', () => {
    const { controls } = makeControls();
    applyOrbitDampingFromFloatiness(controls, 0);

    const panBefore = controls.target.clone();
    controls.pan(40, 12);
    controls.update();
    expect(controls.target.distanceTo(panBefore)).toBeGreaterThan(0.01);
    const panSettled = controls.target.clone();
    controls.update();
    expect(controls.target.distanceTo(panSettled)).toBeLessThan(1e-8);

    const orbitBefore = controls.object.position.clone();
    controls.rotateLeft(0.25);
    controls.update();
    expect(controls.object.position.distanceTo(orbitBefore)).toBeGreaterThan(0.01);
    const orbitSettled = controls.object.position.clone();
    controls.update();
    expect(controls.object.position.distanceTo(orbitSettled)).toBeLessThan(1e-8);
    controls.dispose();
  });

  it('keeps pan and orbit coasting after the first update when floatiness is nonzero', () => {
    const { controls } = makeControls();
    applyOrbitDampingFromFloatiness(controls, 80);

    controls.pan(40, 0);
    controls.update();
    const panAfterFirst = controls.target.clone();
    controls.update();
    expect(controls.target.distanceTo(panAfterFirst)).toBeGreaterThan(1e-6);

    controls.rotateLeft(0.25);
    controls.update();
    const orbitAfterFirst = controls.object.position.clone();
    controls.update();
    expect(controls.object.position.distanceTo(orbitAfterFirst)).toBeGreaterThan(1e-6);
    controls.dispose();
  });

  it('stops zoom on the next update even when damping is nonzero', () => {
    const { camera, controls } = makeControls();
    applyOrbitDampingFromFloatiness(controls, 80);
    const before = camera.position.distanceTo(controls.target);
    controls.dollyOut(1.25);
    controls.update();
    const afterZoom = camera.position.distanceTo(controls.target);
    expect(Math.abs(afterZoom - before)).toBeGreaterThan(0.01);
    controls.update();
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(afterZoom, 8);
    controls.dispose();
  });

  it('applies Camera Damping on the Level orbit binder without changing mouse bindings', () => {
    const { controls } = makeControls();
    configureOrbitForPane(controls, { cameraMode: 'perspective' }, {
      cameraOrbitFloatiness: 0,
      cameraOrbitSpeed: 1,
      cameraOrbitZoomSpeed: 1,
      cameraOrbitPanSpeed: 2,
    });
    expect(controls.enableDamping).toBe(false);
    expect(controls.mouseButtons.MIDDLE).toBe(-1);
    expect(controls.mouseButtons.RIGHT).toBe(-1);

    configureOrbitForPane(controls, { cameraMode: 'perspective' }, {
      cameraOrbitFloatiness: 50,
      cameraOrbitSpeed: 1,
      cameraOrbitZoomSpeed: 1,
      cameraOrbitPanSpeed: 2,
    });
    expect(controls.enableDamping).toBe(true);
    expect(controls.dampingFactor).toBeCloseTo(orbitDampingFromFloatiness(50).dampingFactor, 6);
    expect(controls.panSpeed).toBe(2);
    controls.dispose();
  });

  it('lets the preview rig follow Level floatiness without changing mouse bindings', () => {
    const { camera, canvas, controls } = makeControls();
    const prevGetContext = HTMLCanvasElement.prototype.getContext;
    const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, {
      get: (t, p) => (p in t ? t[p] : (typeof p === 'string' ? () => undefined : undefined)),
      set: (t, p, v) => { t[p] = v; return true; },
    });
    HTMLCanvasElement.prototype.getContext = function getContext(type) {
      return type === '2d' ? ctx2d : null;
    };
    saveEditorSettings({ ...DEFAULT_EDITOR_SETTINGS, cameraOrbitFloatiness: 0 });
    const viewportSize = new THREE.Vector4(0, 0, 400, 400);
    const renderer = {
      setSize() {},
      getScissorTest: () => false,
      setScissorTest() {},
      getViewport: (out) => out.copy(viewportSize),
      getScissor: (out) => out.copy(viewportSize),
      setViewport() {},
      setScissor() {},
      render() {},
      autoClear: true,
    };
    try {
      const rig = createPreviewCameraRig({
        canvas,
        renderer,
        controls,
        camera,
        viewport: {
          getPrefs: () => null,
          setLivePrefs() {},
          persistPrefs() {},
        },
        getClassicOrbitWanted: () => false,
      });

      rig.update(1 / 60);
      expect(controls.enableDamping).toBe(false);
      expect(controls.mouseButtons.MIDDLE).toBe(THREE.MOUSE.PAN);
      expect(controls.mouseButtons.LEFT).toBe(-1);
      expect(controls.mouseButtons.RIGHT).toBe(-1);

      saveEditorSettings({ ...DEFAULT_EDITOR_SETTINGS, cameraOrbitFloatiness: 50 });
      rig.update(1 / 60);
      expect(controls.enableDamping).toBe(true);
      expect(controls.dampingFactor).toBeCloseTo(orbitDampingFromFloatiness(50).dampingFactor, 6);
      expect(controls.mouseButtons.MIDDLE).toBe(THREE.MOUSE.PAN);

      rig.dispose();
    } finally {
      HTMLCanvasElement.prototype.getContext = prevGetContext;
      controls.dispose();
    }
  });
});

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { syncActivePaneCamera } from '../editor/viewport/viewportRuntimeBridge.js';

function makePrefs(overrides = {}) {
  return {
    layoutMode: 'single',
    activePaneId: 'pane-0',
    panes: [
      {
        id: 'pane-0',
        cameraMode: 'perspective',
        position: [0, 2, 8],
        target: [0, 1, 0],
        gameView: false,
        ...overrides,
      },
    ],
  };
}

describe('syncActivePaneCamera', () => {
  it('keeps the live orbit target when the camera object is unchanged', () => {
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(3, 4, 5);
    const sceneView = {
      setActivePaneCamera: vi.fn(() => cam),
    };
    const orbit = {
      object: cam,
      target: new THREE.Vector3(9, 8, 7),
      update: vi.fn(),
      enableRotate: true,
      enablePan: true,
      enableZoom: true,
      screenSpacePanning: true,
      enableDamping: false,
      mouseButtons: {},
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
    };

    syncActivePaneCamera(sceneView, makePrefs({ gameView: true }), orbit);

    expect(orbit.target.x).toBeCloseTo(9, 5);
    expect(orbit.target.y).toBeCloseTo(8, 5);
    expect(orbit.target.z).toBeCloseTo(7, 5);
    expect(orbit.update).not.toHaveBeenCalled();
  });

  it('applies pane.target when applyPose is requested', () => {
    const cam = new THREE.PerspectiveCamera();
    const sceneView = {
      setActivePaneCamera: vi.fn(() => cam),
    };
    const orbit = {
      object: cam,
      target: new THREE.Vector3(9, 8, 7),
      update: vi.fn(),
      enableRotate: true,
      enablePan: true,
      enableZoom: true,
      screenSpacePanning: true,
      enableDamping: false,
      mouseButtons: {},
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
    };

    syncActivePaneCamera(sceneView, makePrefs(), orbit, { applyPose: true });

    expect(orbit.target.x).toBeCloseTo(0, 5);
    expect(orbit.target.y).toBeCloseTo(1, 5);
    expect(orbit.target.z).toBeCloseTo(0, 5);
    expect(orbit.update).toHaveBeenCalled();
  });

  it('applies pane.target when binding a different camera object', () => {
    const oldCam = new THREE.PerspectiveCamera();
    const newCam = new THREE.PerspectiveCamera();
    const sceneView = {
      setActivePaneCamera: vi.fn(() => newCam),
    };
    const orbit = {
      object: oldCam,
      target: new THREE.Vector3(9, 8, 7),
      update: vi.fn(),
      enableRotate: true,
      enablePan: true,
      enableZoom: true,
      screenSpacePanning: true,
      enableDamping: false,
      mouseButtons: {},
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
    };

    syncActivePaneCamera(sceneView, makePrefs(), orbit);

    expect(orbit.object).toBe(newCam);
    expect(orbit.target.x).toBeCloseTo(0, 5);
    expect(orbit.target.y).toBeCloseTo(1, 5);
    expect(orbit.target.z).toBeCloseTo(0, 5);
  });
});

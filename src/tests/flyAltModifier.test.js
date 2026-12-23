import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFlyCameraController } from '../editor/viewport/flyCameraController.js';

function harness() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(6, 5, 8);
  const target = new THREE.Vector3(0, 1.5, 0);
  const controls = {
    target,
    enabled: true,
    mouseButtons: { RIGHT: -1 },
    update() {},
  };
  const flyKeysRef = { current: new Set() };
  const flyModeRef = { current: false };
  const api = createFlyCameraController({
    runtime: { mode: 'edit', sceneView: { camera } },
    controls,
    canvas: { clientHeight: 400 },
    shell: { clientHeight: 400 },
    flyKeysRef,
    flyModeRef,
    lookRef: { current: { yaw: 0, pitch: 0, distance: 6, active: false, pointerId: null } },
    ctrlOrbitHeldRef: { current: false },
    rmbLookHeldRef: { current: false },
    rmbGestureRef: { current: null },
    dualElevateRef: { current: { active: false } },
    dragRef: { current: null },
    viewportPrefsRef: {
      current: {
        activePaneId: 'pane-0',
        panes: [{ id: 'pane-0', cameraMode: 'perspective' }],
      },
    },
    shellSizeRef: { current: { width: 800, height: 400 } },
    editorSettingsRef: { current: { cameraFlySpeed: 450, cameraFlyBoost: 2.75 } },
    setViewportPrefsRef: { current: null },
    openViewportContextMenuRef: { current: null },
    setMarqueeScreen() {},
  });
  return { api, camera, flyModeRef };
}

describe('fly Alt modifier', () => {
  it('does not start free-fly on Alt+D', () => {
    const h = harness();
    const before = h.camera.position.clone();
    h.api.onFlyKeyDown({
      code: 'KeyD',
      key: 'd',
      altKey: true,
      target: null,
      preventDefault() {},
    });
    h.api.stepCamera(0.2);
    expect(h.flyModeRef.current).toBe(false);
    expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
  });

  it('still starts free-fly on D alone', () => {
    const h = harness();
    const before = h.camera.position.clone();
    h.api.onFlyKeyDown({
      code: 'KeyD',
      key: 'd',
      altKey: false,
      target: null,
      preventDefault() {},
    });
    expect(h.flyModeRef.current).toBe(true);
    h.api.stepCamera(0.05);
    expect(h.camera.position.distanceTo(before)).toBeGreaterThan(0);
  });
});

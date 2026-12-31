// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createFlyCameraController } from '../editor/viewport/flyCameraController.js';
import { createDualElevateState } from '../editor/viewport/dualButtonElevate.js';

function harness() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(6, 5, 8);
  const canvas = { clientHeight: 400, setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() };
  const dualElevateRef = { current: createDualElevateState() };
  const api = createFlyCameraController({
    runtime: { mode: 'edit', sceneView: { camera } },
    controls: { target: new THREE.Vector3(0, 1.5, 0), enabled: true, mouseButtons: { RIGHT: -1 }, update() {} },
    canvas,
    shell: { clientHeight: 400, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }) },
    flyKeysRef: { current: new Set() },
    flyModeRef: { current: false },
    lookRef: { current: { yaw: 0, pitch: 0, distance: 6, active: false, pointerId: null } },
    ctrlOrbitHeldRef: { current: false },
    rmbLookHeldRef: { current: false },
    rmbGestureRef: { current: null },
    dualElevateRef,
    dragRef: { current: null },
    viewportPrefsRef: { current: { activePaneId: 'pane-0', panes: [{ id: 'pane-0', cameraMode: 'perspective' }] } },
    shellSizeRef: { current: { width: 800, height: 400 } },
    editorSettingsRef: { current: { cameraFlySpeed: 450, cameraFlyBoost: 2.75 } },
    setViewportPrefsRef: { current: null },
    openViewportContextMenuRef: { current: () => {} },
    setMarqueeScreen() {},
  });
  const ev = (button, buttons, clientY = 200) => ({ pointerId: 1, button, buttons, clientX: 300, clientY });
  const drag = () => {
    api.onLookPointerMove(ev(2, 3, 200));
    api.onLookPointerMove(ev(-1, 3, 150));
  };
  return { api, camera, canvas, dualElevateRef, ev, drag };
}

describe('LMB+RMB elevate ownership', () => {
  it('ignores a drag that started outside the Level viewport', () => {
    const h = harness();
    h.drag();
    expect(h.dualElevateRef.current.active).toBe(false);
    expect(h.canvas.setPointerCapture).not.toHaveBeenCalled();
    expect(h.camera.position.y).toBe(5);
  });

  it.each([[0, 1], [2, 2]])('elevates when the drag started in the Level viewport (button %i)', (button, buttons) => {
    const h = harness();
    h.api.onLookPointerDown(h.ev(button, buttons));
    h.drag();
    expect(h.dualElevateRef.current.active).toBe(true);
    expect(h.camera.position.y).toBeGreaterThan(5);
  });

  it('releases ownership when the Level drag ends', () => {
    const h = harness();
    h.api.onLookPointerDown(h.ev(0, 1));
    h.api.onLookPointerUp(h.ev(0, 0));
    h.drag();
    expect(h.dualElevateRef.current.active).toBe(false);
    expect(h.camera.position.y).toBe(5);
  });

  it('releases ownership after a missed pointerup', () => {
    const h = harness();
    h.api.onLookPointerDown(h.ev(0, 1));
    h.api.onLookPointerMove(h.ev(-1, 0));
    h.drag();
    expect(h.dualElevateRef.current.active).toBe(false);
  });
});

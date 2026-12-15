// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera();
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
    }
    syncFromWorld() {}
    setEditMode() {}
    setSelection() {}
    setSize() {}
    dispose() {}
  }
  return { SceneView: FakeSceneView };
});

vi.mock('../runtime/PhysicsWorld.js', () => ({
  PhysicsWorld: class {
    dispose() {}
  },
}));

const { GameRuntime } = await import('../runtime/GameRuntime.js');

describe('FPS overlay via Play console (~)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  function makeRuntime() {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const runtime = new GameRuntime({ canvas });
    // dispose → stop needs a world; we never Play in these tests.
    runtime.world = { mode: 'edit' };
    runtime.sceneView.syncFromWorld = () => {};
    return runtime;
  }

  it('defaults FPS off; ~ opens console; fps toggles the overlay', () => {
    const runtime = makeRuntime();
    expect(runtime._fpsOverlay.isVisible()).toBe(false);
    expect(runtime.isPlayConsoleOpen()).toBe(false);

    runtime.mode = 'play';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', bubbles: true }));
    expect(runtime.isPlayConsoleOpen()).toBe(true);

    expect(runtime._runPlayConsoleCommand('fps')).toBe('fps on');
    expect(runtime._fpsOverlay.isVisible()).toBe(true);
    expect(runtime._runPlayConsoleCommand('FPS')).toBe('fps off');
    expect(runtime._fpsOverlay.isVisible()).toBe(false);
    expect(runtime._runPlayConsoleCommand('help')).toMatch(/fps/);
    expect(runtime._runPlayConsoleCommand('nope')).toMatch(/unknown/);

    runtime.dispose();
  });

  it('does not open the console in edit mode', () => {
    const runtime = makeRuntime();
    runtime.mode = 'edit';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Backquote', bubbles: true }));
    expect(runtime.isPlayConsoleOpen()).toBe(false);
    runtime.dispose();
  });
});

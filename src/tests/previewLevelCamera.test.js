// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  attachPreviewLevelCamera,
  configurePreviewOrbitClassic,
  configurePreviewOrbitLikeLevel,
  isPreviewTypingTarget,
} from '../editor/preview/previewLevelCamera.js';

describe('previewLevelCamera', () => {
  it('configurePreviewOrbitLikeLevel matches Level perspective mouse bindings', () => {
    const camera = new THREE.PerspectiveCamera();
    const dom = document.createElement('canvas');
    const controls = new OrbitControls(camera, dom);
    controls.enableDamping = true;
    configurePreviewOrbitLikeLevel(controls);
    expect(controls.screenSpacePanning).toBe(true);
    expect(controls.enableDamping).toBe(false);
    expect(controls.mouseButtons.LEFT).toBe(-1);
    expect(controls.mouseButtons.RIGHT).toBe(-1);
    expect(controls.mouseButtons.MIDDLE).toBe(THREE.MOUSE.PAN);
  });

  it('configurePreviewOrbitClassic restores LMB orbit / RMB pan', () => {
    const camera = new THREE.PerspectiveCamera();
    const dom = document.createElement('canvas');
    const controls = new OrbitControls(camera, dom);
    configurePreviewOrbitLikeLevel(controls);
    configurePreviewOrbitClassic(controls, { keepDamping: true });
    expect(controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE);
    expect(controls.mouseButtons.RIGHT).toBe(THREE.MOUSE.PAN);
    expect(controls.mouseButtons.MIDDLE).toBe(THREE.MOUSE.DOLLY);
  });

  it('configurePreviewOrbitLikeLevel can keep damping for floaty previews', () => {
    const camera = new THREE.PerspectiveCamera();
    const dom = document.createElement('canvas');
    const controls = new OrbitControls(camera, dom);
    controls.enableDamping = true;
    configurePreviewOrbitLikeLevel(controls, { keepDamping: true });
    expect(controls.enableDamping).toBe(true);
  });

  it('attachPreviewLevelCamera wires dispose and Level-like OrbitControls', () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(2, 1, 2);
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: 400 });
    Object.defineProperty(canvas, 'clientHeight', { value: 300 });
    // ViewHelper builds its own Canvas 2D sprites (jsdom has no real 2d context).
    const ctx2d = new Proxy(
      { canvas, measureText: () => ({ width: 8 }) },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (prop === 'canvas') return canvas;
          return typeof prop === 'string' ? () => undefined : undefined;
        },
        set(target, prop, value) {
          target[prop] = value;
          return true;
        },
      },
    );
    const prevGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type) {
      if (type === '2d') return ctx2d;
      return prevGetContext?.call(this, type) ?? null;
    };
    try {
      const controls = new OrbitControls(camera, canvas);
      controls.target.set(0, 0.5, 0);

      const viewport = new THREE.Vector4(0, 0, 400, 300);
      const scissor = new THREE.Vector4(0, 0, 400, 300);
      const renderer = {
        getScissorTest: () => false,
        autoClear: true,
        getViewport: (out) => out.copy(viewport),
        getScissor: (out) => out.copy(scissor),
        setScissorTest: vi.fn(),
        setScissor: vi.fn(),
        setViewport: vi.fn(),
        clearDepth: vi.fn(),
        render: vi.fn(),
      };

      const api = attachPreviewLevelCamera({ camera, canvas, controls, renderer });
      expect(controls.mouseButtons.LEFT).toBe(-1);
      expect(controls.mouseButtons.RIGHT).toBe(-1);
      expect(controls.mouseButtons.MIDDLE).toBe(THREE.MOUSE.PAN);
      expect(api.helper).toBeTruthy();
      expect(canvas.tabIndex).toBe(0);

      api.update(1 / 60);
      api.renderOverlay();
      expect(renderer.setScissorTest).toHaveBeenCalled();
      api.dispose();
    } finally {
      HTMLCanvasElement.prototype.getContext = prevGetContext;
    }
  });

  it('Animation / Characters / Meshy / Asset mesh previews attach Level-like camera', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(process.cwd(), 'src');
    for (const rel of [
      'editor/meshy/MeshyModelPreview.jsx',
      'editor/characters/DefaultPawnCylinderPreview.jsx',
    ]) {
      const src = readFileSync(join(root, rel), 'utf8');
      // Camera binding lives in the shared rig; hosts must go through it.
      expect(src, rel).toContain('createPreviewCameraRig');
      expect(src, rel).toContain('classicOrbit');
    }
    const rig = readFileSync(join(root, 'editor/preview/previewCameraRig.js'), 'utf8');
    expect(rig).toContain('attachPreviewLevelCamera');
    expect(rig).toContain('configurePreviewOrbitClassic');
    const meshPreview = readFileSync(join(root, 'editor/assets/MeshPreviewCanvas.jsx'), 'utf8');
    // MeshPreviewCanvas (asset mesh) uses Level camera; MaterialPreviewCanvas keeps classic orbit.
    expect(meshPreview).toContain('attachPreviewLevelCamera');
    const materialStart = meshPreview.indexOf('export const MaterialPreviewCanvas');
    expect(materialStart).toBeGreaterThan(-1);
    expect(meshPreview.slice(materialStart)).not.toContain('attachPreviewLevelCamera');
  });

  it('Skybox look + sky-scene Preview use Level-like Perspective controls', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(process.cwd(), 'src');
    for (const rel of [
      'editor/skybox/SkyboxPreviewCanvas.jsx',
      'editor/skybox/SkySceneWorkspacePreview.jsx',
    ]) {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src, rel).toContain('createPreviewCameraRig');
      expect(src, rel).toContain('getClassicOrbitWanted: () => false');
      expect(src, rel).not.toContain('controlsOnly: true');
      expect(src, rel).not.toContain('rig.update(0)');
      expect(src, rel).toMatch(/rig\.update\(dt\)/);
    }
    const skyScene = readFileSync(join(root, 'editor/skybox/SkySceneWorkspacePreview.jsx'), 'utf8');
    expect(skyScene).toContain('getFlySpeed');
    expect(skyScene).toContain('cameraFlySpeed');
  });

  describe('behaviour (real pointer / key events on a jsdom canvas)', () => {
    const harness = ({ attach = true, ...opts } = {}) => {
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.set(0, 2, 6);
      camera.lookAt(0, 2, 0);
      camera.updateMatrixWorld(true);
      const canvas = document.createElement('canvas');
      Object.defineProperty(canvas, 'clientWidth', { value: 400 });
      Object.defineProperty(canvas, 'clientHeight', { value: 300 });
      // jsdom lacks pointer capture; OrbitControls and the Level camera both call it.
      canvas.setPointerCapture = () => {};
      canvas.releasePointerCapture = () => {};
      canvas.hasPointerCapture = () => false;
      // A pointerup inside this rect keeps fly focus (outside it releases WASD).
      canvas.getBoundingClientRect = () => ({
        left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0,
      });
      document.body.appendChild(canvas);
      const prevGetContext = HTMLCanvasElement.prototype.getContext;
      // ViewHelper draws sprite labels with Canvas 2D; jsdom has none.
      const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, {
        get: (t, p) => (p in t ? t[p] : (typeof p === 'string' ? () => undefined : undefined)),
        set: (t, p, v) => { t[p] = v; return true; },
      });
      HTMLCanvasElement.prototype.getContext = function getContext(type) {
        return type === '2d' ? ctx2d : null;
      };
      const controls = new OrbitControls(camera, canvas);
      controls.target.set(0, 2, 0);
      const viewport = new THREE.Vector4(0, 0, 400, 300);
      const scissorV = new THREE.Vector4(0, 0, 400, 300);
      const renderer = {
        getScissorTest: () => false,
        autoClear: true,
        getViewport: (out) => out.copy(viewport),
        getScissor: (out) => out.copy(scissorV),
        setScissorTest: vi.fn(),
        setScissor: vi.fn(),
        setViewport: vi.fn(),
        clearDepth: vi.fn(),
        render: vi.fn(),
      };
      const api = attach ? attachPreviewLevelCamera({ camera, canvas, controls, renderer, ...opts }) : null;
      const ptr = (type, init = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
        Object.defineProperty(ev, 'pointerId', { value: 1 });
        canvas.dispatchEvent(ev);
        return ev;
      };
      const cleanup = () => {
        api?.dispose();
        canvas.remove();
        HTMLCanvasElement.prototype.getContext = prevGetContext;
      };
      return { camera, canvas, controls, renderer, api, ptr, cleanup };
    };

    it('LMB+RMB drag strafes sideways and raises the camera along world up (no turn)', () => {
      const h = harness();
      try {
        const before = h.camera.position.clone();
        const quatBefore = h.camera.quaternion.clone();
        h.ptr('pointerdown', { button: 2, buttons: 3, clientX: 100, clientY: 100 });
        // Mouse right 80px and up 40px with both buttons held.
        h.ptr('pointermove', { buttons: 3, clientX: 180, clientY: 60 });
        expect(h.camera.position.x).toBeGreaterThan(before.x);
        expect(h.camera.position.y).toBeGreaterThan(before.y);
        // Elevate is world-Y; depth does not change for a camera looking down -Z.
        expect(h.camera.position.z).toBeCloseTo(before.z, 5);
        expect(h.camera.quaternion.angleTo(quatBefore)).toBeLessThan(1e-6);
        // Mouse down lowers it again.
        const raised = h.camera.position.y;
        h.ptr('pointermove', { buttons: 3, clientX: 180, clientY: 120 });
        expect(h.camera.position.y).toBeLessThan(raised);
        h.ptr('pointerup', { buttons: 0, clientX: 180, clientY: 120 });
      } finally {
        h.cleanup();
      }
    });

    it('dragging with one button held does not elevate', () => {
      const h = harness();
      try {
        const before = h.camera.position.clone();
        h.ptr('pointerdown', { button: 0, buttons: 1, clientX: 100, clientY: 100 });
        h.ptr('pointermove', { buttons: 1, clientX: 180, clientY: 20 });
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
      } finally {
        h.cleanup();
      }
    });

    it('E alone does not elevate (Rotate gizmo hotkey) until free-fly is armed', () => {
      const h = harness();
      try {
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        const before = h.camera.position.clone();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }));
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true }));
        // After A arms free-fly, E elevates like Level (W alone is Move gizmo).
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true }));
        h.api.update(0.01);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }));
        const armed = h.camera.position.clone();
        h.api.update(1);
        expect(h.camera.position.y).toBeGreaterThan(armed.y);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true }));
      } finally {
        h.cleanup();
      }
    });

    it('WASD fly follows the look direction including pitch (W climbs when looking up)', () => {
      const h = harness();
      try {
        // Look up ~30 degrees, then arm fly with a pointerdown on the canvas.
        h.camera.rotation.set(Math.PI / 6, 0, 0);
        h.camera.updateMatrixWorld(true);
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        // A arms free-fly; W alone is Move and does not start fly.
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true }));
        h.api.update(0.01);
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', bubbles: true }));
        const before = h.camera.position.clone();
        h.api.update(1);
        const moved = h.camera.position.clone().sub(before);
        expect(moved.length()).toBeGreaterThan(0.5);
        expect(moved.y).toBeGreaterThan(0.1);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
        const stop = h.camera.position.clone();
        h.api.update(1);
        expect(h.camera.position.distanceTo(stop)).toBeLessThan(1e-9);
      } finally {
        h.cleanup();
      }
    });

    it('W alone does not start free-fly (Move gizmo hotkey)', () => {
      const h = harness();
      try {
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        const before = h.camera.position.clone();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
      } finally {
        h.cleanup();
      }
    });

    it('moves the orbit pivot with the camera while flying (target stays in front)', () => {
      const h = harness();
      try {
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        const gap = h.camera.position.distanceTo(h.controls.target);
        const startX = h.camera.position.x;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
        h.api.update(1);
        expect(h.camera.position.x).toBeGreaterThan(startX + 0.5);
        expect(h.camera.position.distanceTo(h.controls.target)).toBeCloseTo(gap, 6);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }));
      } finally {
        h.cleanup();
      }
    });

    it('does not fly from keys until the canvas is focused by a pointer / focus', () => {
      const h = harness();
      try {
        const before = h.camera.position.clone();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
        // A pointerenter alone must not arm WASD (it used to steal panel typing).
        h.canvas.dispatchEvent(new Event('pointerenter', { bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
      } finally {
        h.cleanup();
      }
    });

    it('pointerleave disarms WASD and drops held fly keys', () => {
      const h = harness();
      try {
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true }));
        h.canvas.dispatchEvent(new Event('pointerleave', { bubbles: true }));
        const before = h.camera.position.clone();
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
      } finally {
        h.cleanup();
      }
    });

    it('typing in a form field releases fly focus instead of moving the camera', () => {
      const h = harness();
      const input = document.createElement('input');
      document.body.appendChild(input);
      try {
        h.ptr('pointerdown', { button: 1, buttons: 4, clientX: 10, clientY: 10 });
        h.ptr('pointerup', { button: 1, buttons: 0, clientX: 10, clientY: 10 });
        input.focus();
        const ev = new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true, cancelable: true });
        window.dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(false);
        const before = h.camera.position.clone();
        h.api.update(1);
        expect(h.camera.position.distanceTo(before)).toBeLessThan(1e-9);
      } finally {
        input.remove();
        h.cleanup();
      }
    });

    it('ViewHelper is drawn in the active-pane corner supplied by getOverlayScissor', () => {
      const pane = { x: 200, y: 0, width: 200, height: 300 };
      const h = harness({ getOverlayScissor: () => pane });
      try {
        h.api.renderOverlay();
        const [left, bottom, w, hh] = h.renderer.setScissor.mock.calls[0];
        expect(w).toBe(128);
        expect(hh).toBe(128);
        // Bottom-right of the pane, 8px margin: x = 200 + 200 - 128 - 8, y = 8.
        expect(left).toBe(64 + 200);
        expect(bottom).toBe(8);
        // A pane far smaller than the gizmo clamps at its own left edge or 0, never negative.
        pane.x = 0; pane.width = 91;
        h.renderer.setScissor.mockClear();
        h.api.renderOverlay();
        expect(h.renderer.setScissor.mock.calls[0][0]).toBe(0);
      } finally {
        h.cleanup();
      }
    });

    it('rig in a multi-pane layout flies the ACTIVE pane camera and pins the gizmo to its pane', async () => {
      const { createPreviewCameraRig } = await import('../editor/preview/previewCameraRig.js');
      const { savePreviewViewportPrefs } = await import('../editor/preview/previewMultiViewport.js');
      const h = harness({ attach: false });
      try {
        let live = savePreviewViewportPrefs(
          { layoutMode: 'dual-h' },
          'bloodbound.editor.previewViewport.level-cam-rig.v1',
        );
        // Right-hand pane, forced to a perspective lens (other panes default to ortho views).
        live = {
          ...live,
          activePaneId: live.panes[1].id,
          panes: live.panes.map((p, i) => (i === 1 ? { ...p, cameraMode: 'perspective' } : p)),
        };
        const rig = createPreviewCameraRig({
          canvas: h.canvas,
          renderer: Object.assign(h.renderer, { setSize: vi.fn() }),
          controls: h.controls,
          camera: h.camera,
          viewport: {
            getPrefs: () => live,
            setLivePrefs: (n) => { live = n; },
            persistPrefs: (n) => { live = n; },
          },
          getClassicOrbitWanted: () => false, // Level-like nav + ViewHelper
        });
        rig.resize(400, 300);
        rig.update(1 / 60);
        // Live rigs are published for the WebGL smoke (window.__bbPreviewRigs) and removed on dispose.
        expect(window.__bbPreviewRigs.has(rig)).toBe(true);
        const paneCam = rig.camera;
        expect(paneCam).not.toBe(h.camera);
        expect(h.controls.object).toBe(paneCam);

        // WASD must drive the pane camera, not the scene-setup camera.
        h.canvas.dispatchEvent(Object.assign(new MouseEvent('pointerdown', {
          bubbles: true, cancelable: true, button: 1, buttons: 4, clientX: 300, clientY: 150,
        }), { pointerId: 1 }));
        h.canvas.dispatchEvent(Object.assign(new MouseEvent('pointerup', {
          bubbles: true, buttons: 0, clientX: 300, clientY: 150,
        }), { pointerId: 1 }));
        const setupBefore = h.camera.position.clone();
        const paneBefore = paneCam.position.clone();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
        rig.update(1);
        expect(paneCam.position.distanceTo(paneBefore)).toBeGreaterThan(0.5);
        expect(h.camera.position.distanceTo(setupBefore)).toBeLessThan(1e-9);
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }));

        // Gizmo sits in the right half of the canvas.
        h.renderer.setScissor.mockClear();
        rig.render({});
        const gizmoCalls = h.renderer.setScissor.mock.calls.filter((c) => c[2] === 128 && c[3] === 128);
        expect(gizmoCalls.length).toBeGreaterThan(0);
        expect(gizmoCalls[0][0]).toBeGreaterThanOrEqual(200);
        rig.dispose();
        expect(window.__bbPreviewRigs.has(rig)).toBe(false);
      } finally {
        h.cleanup();
      }
    });

    it('ViewHelper falls back to the canvas corner when there is no pane scissor', () => {
      const h = harness({ getOverlayScissor: () => null });
      try {
        h.api.renderOverlay();
        const [left, bottom] = h.renderer.setScissor.mock.calls[0];
        expect(left).toBe(400 - 128 - 8);
        expect(bottom).toBe(8);
      } finally {
        h.cleanup();
      }
    });
  });

  it('isPreviewTypingTarget recognizes form fields so WASD does not steal typing', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const div = document.createElement('div');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    expect(isPreviewTypingTarget(input)).toBe(true);
    expect(isPreviewTypingTarget(textarea)).toBe(true);
    expect(isPreviewTypingTarget(select)).toBe(true);
    expect(isPreviewTypingTarget(editable)).toBe(true);
    expect(isPreviewTypingTarget(div)).toBe(false);
    expect(isPreviewTypingTarget(document.body)).toBe(false);
  });

});


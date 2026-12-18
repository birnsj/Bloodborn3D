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

  it('preview Level camera includes LMB+RMB dual elevate (up/down)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(process.cwd(), 'src/editor/preview/previewLevelCamera.js'), 'utf8');
    expect(src).toContain('bothPrimaryButtonsHeld');
    expect(src).toContain('stepDualElevate');
    expect(src).toContain('worldUp');
    expect(src).toContain('delta.up');
  });

  it('WASD fly follows look direction (not flattened ground plane)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(process.cwd(), 'src/editor/preview/previewLevelCamera.js'), 'utf8');
    expect(src).not.toContain('flatForward');
    expect(src).toMatch(/if \(keys\.has\('KeyW'\)\) move\.add\(forward\);/);
    expect(src).toMatch(/if \(keys\.has\('KeyS'\)\) move\.sub\(forward\);/);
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

  it('clears fly focus on pointerleave and does not arm WASD from pointerenter alone', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const src = readFileSync(join(process.cwd(), 'src/editor/preview/previewLevelCamera.js'), 'utf8');
    expect(src).toContain("addEventListener('pointerleave'");
    expect(src).toContain('isPreviewTypingTarget');
    expect(src).toContain('releaseCanvasFlyFocus');
    // Hover-only arming used to leave WASD live over panels.
    expect(src).not.toMatch(/addEventListener\('pointerenter',\s*onCanvasFocus\)/);
  });
});


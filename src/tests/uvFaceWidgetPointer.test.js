import { describe, expect, it, vi } from 'vitest';
import { pressUvFace } from '../editor/viewport/viewportUvEdit.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function pointerEvent() {
  return {
    pointerId: 1,
    currentTarget: { setPointerCapture: vi.fn() },
  };
}

function makeSceneView(overrides = {}) {
  return {
    pickUvFaceWidget: vi.fn(() => null),
    getUvWidgetSurface: vi.fn(() => ({ actorId: 'a', surfaceId: 'pz' })),
    selectedSurface: { actorId: 'a', surfaceId: 'pz' },
    pickSurface: vi.fn(() => ({ actorId: 'a', surfaceId: 'pz', point: { x: 0.4, y: 0.4, z: 0 } })),
    getUvEditFrame: vi.fn(() => ({
      origin: [0, 0, 0], e1: [1, 0, 0], e2: [0, 1, 0], normal: [0, 0, 1],
    })),
    getRaycaster: vi.fn(() => ({
      ray: { origin: { x: 0.5, y: 0.25, z: 4 }, direction: { x: 0, y: 0, z: -1 } },
    })),
    ...overrides,
  };
}

describe('UV face widget pointer', () => {
  it('a widget handle press starts a UV drag on the current face', () => {
    const sceneView = makeSceneView({
      pickUvFaceWidget: vi.fn(() => ({ handle: 'e1' })),
    });
    const beginDrag = vi.fn(() => ({ type: 'uvEdit' }));
    const ctx = {
      uvEdit: { beginDrag },
      transformMode: 'move',
      dragRef: { current: null },
      orbitRef: { current: { enabled: true } },
      setStatus: vi.fn(),
      additive: false,
    };
    const e = pointerEvent();
    expect(pressUvFace(e, ctx, { nx: 0, ny: 0, cam: { position: { x: 0, y: 0, z: 4 } }, sceneView })).toBe(true);
    expect(sceneView.pickSurface).not.toHaveBeenCalled();
    expect(beginDrag).toHaveBeenCalledWith(expect.objectContaining({
      widgetHandle: 'e1',
      hit: expect.objectContaining({ actorId: 'a', surfaceId: 'pz' }),
    }));
    expect(ctx.dragRef.current).toEqual({ type: 'uvEdit' });
    expect(ctx.orbitRef.current.enabled).toBe(false);
  });

  it('a miss on the widget still picks the face under the cursor', () => {
    const sceneView = makeSceneView();
    const beginDrag = vi.fn(() => ({ type: 'uvEdit' }));
    const ctx = {
      uvEdit: { beginDrag },
      transformMode: 'rotate',
      dragRef: { current: null },
      orbitRef: { current: { enabled: true } },
      setStatus: vi.fn(),
      additive: false,
    };
    pressUvFace(pointerEvent(), ctx, { nx: 0, ny: 0, cam: {}, sceneView });
    expect(sceneView.pickSurface).toHaveBeenCalled();
    expect(beginDrag).toHaveBeenCalledWith(expect.objectContaining({
      widgetHandle: null,
      transformMode: 'rotate',
    }));
  });

  it('toolbar UV controls keep Face and Object and drop Scroll / Rotate / Scale', () => {
    const src = readFileSync(path.join(SRC, 'editor/layout/UvEditControls.jsx'), 'utf8');
    expect(src).toMatch(/UV target/);
    expect(src).toMatch(/toolbar\.uvFace/);
    expect(src).toMatch(/toolbar\.uvObject/);
    expect(src).not.toMatch(/Scroll/);
    expect(src).not.toMatch(/toolbar\.uvScroll/);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { handleViewportKeyDown } from '../editor/viewport/viewportKeyboard.js';
import { KEYBOARD_SHORTCUT_SECTIONS } from '../ui/hoverHelp/keyboardShortcuts.js';

function makeCtx(overrides = {}) {
  return {
    mode: 'edit',
    tool: 'geometry',
    world: {},
    selectedActorIds: [],
    runtimeRef: { current: null },
    placeSessionRef: { current: null },
    dragRef: { current: null },
    clipSession: null,
    pivotEditMode: false,
    setPivotEditMode: vi.fn(),
    setStatus: vi.fn(),
    setSelectedSurface: vi.fn(),
    setAlignReferenceSurface: vi.fn(),
    setTool: vi.fn(),
    setGeometrySelection: vi.fn(),
    setGeometryMode: vi.fn(),
    setTransformMode: vi.fn(),
    cycleScaleTransform: vi.fn(),
    deselectAllActors: vi.fn(),
    uvEdit: { nudge: vi.fn(), cancelDrag: vi.fn() },
    transformMode: 'move',
    geometryMode: 'face',
    gridSize: 25,
    gridSnap: true,
    editorSettingsRef: { current: {} },
    orbitRef: { current: { enabled: false } },
    ...overrides,
  };
}

const key = (k, extra = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  target: { tagName: 'DIV' },
  preventDefault: vi.fn(),
  ...extra,
});

describe('Geometry Face/Edge/Vertex keys', () => {
  it('W keeps Move without leaving Geometry (do not kick back to Select)', () => {
    const ctx = makeCtx({ tool: 'geometry', geometryMode: 'face' });
    handleViewportKeyDown(key('w'), ctx);
    expect(ctx.setTransformMode).toHaveBeenLastCalledWith('move');
    expect(ctx.setTool).not.toHaveBeenCalled();
    expect(ctx.setPivotEditMode).toHaveBeenCalledWith(false);
  });

  it('E and R stay on Geometry and remind that element edit is Move only', () => {
    for (const k of ['e', 'r']) {
      const ctx = makeCtx({ tool: 'geometry', geometryMode: 'edge' });
      const e = key(k);
      handleViewportKeyDown(e, ctx);
      expect(ctx.setTool).not.toHaveBeenCalled();
      expect(ctx.cycleScaleTransform).not.toHaveBeenCalled();
      expect(ctx.setTransformMode).not.toHaveBeenCalled();
      expect(e.preventDefault).toHaveBeenCalled();
      expect(ctx.setStatus).toHaveBeenCalledWith(
        expect.stringMatching(/Move only/i),
      );
    }
  });

  it('outside Geometry, W still enters Select Move', () => {
    const ctx = makeCtx({ tool: 'surface' });
    handleViewportKeyDown(key('w'), ctx);
    expect(ctx.setTransformMode).toHaveBeenLastCalledWith('move');
    expect(ctx.setTool).toHaveBeenLastCalledWith('select');
  });

  it('lists Geometry shortcuts including Tab and Esc', () => {
    const section = KEYBOARD_SHORTCUT_SECTIONS.find((s) => s.id === 'geometry');
    expect(section?.rows.some((r) => r.keys.includes('Tab'))).toBe(true);
    expect(section?.rows.some((r) => r.keys.includes('Esc'))).toBe(true);
    expect(section?.rows.some((r) => r.keys.includes('W'))).toBe(true);
  });
});

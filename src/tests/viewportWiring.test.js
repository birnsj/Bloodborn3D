// @vitest-environment jsdom
/**
 * Safety net for Viewport.jsx: the real Viewport component inside the real editor state, with only
 * WebGL replaced (a recording SceneView stand-in). It pins what Viewport owns: runtime set-up and
 * tear-down, the window events it listens to, the editor state it pushes into the scene view, the
 * keyboard shortcuts, camera bookmarks, and the pointer paths on the canvas (select, create, marquee).
 * Written before splitting Viewport.jsx so the split has something to fail against.
 * jsdom has no layout, GPU, real mouse capture or real drag-and-drop, so those are NOT covered here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useEffect } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

const io = vi.hoisted(() => ({ levels: {}, saved: [] }));
const sv = vi.hoisted(() => ({ last: null, all: [], layout: null, orbits: [] }));

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async (name) => {
    if (!(name in io.levels)) throw new Error(`Level not found: ${name}`);
    return structuredClone(io.levels[name]);
  }),
  saveLevelFile: vi.fn(async (name, data) => { io.saved.push({ name, data }); return { ok: true }; }),
  listLevels: vi.fn(async () => Object.keys(io.levels)),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    registry: { schemaVersion: 1, assets: [] },
    materialDefs: [],
    dragMime: 'application/x-bb-asset',
    getLensflareDefinition: () => null,
    selectedAsset: null,
    selectedAssetIds: [],
    selectAsset: () => {},
    getMaterialDefinition: async () => null,
    saveMaterialDefinition: async () => null,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => sv.layout,
}));

// A SceneView that records every call: unknown methods become spies, so Viewport / GameRuntime can
// call anything on it. Methods that return something Viewport reads are defined explicitly.
vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      const spies = new Map();
      const paneCameras = new Map();
      const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      camera.position.set(6, 5, 8);
      camera.lookAt(0, 1.5, 0);
      const base = {
        camera,
        selectedActorIds: [],
        scene: { add() {}, remove() {}, children: [] },
        _actorMeshes: new Map(),
        gizmo: { setVisible() {}, endDrag() {}, isDragging: () => false },
        paneCameras,
        pick: { actorId: null, construction: { x: 0, y: 0, z: 0 }, hits: [] },
        ensurePaneCamera: vi.fn((id, mode) => {
          if (!paneCameras.has(id)) {
            const cam = mode === 'perspective'
              ? new THREE.PerspectiveCamera(60, 1, 0.05, 500)
              : new THREE.OrthographicCamera(-5, 5, 5, -5, 0.05, 500);
            cam.position.set(6, 5, 8);
            paneCameras.set(id, cam);
          }
          return paneCameras.get(id);
        }),
        setActivePaneCamera: vi.fn((id, mode, pane) => {
          const cam = base.ensurePaneCamera(id, mode, pane);
          base.camera = cam;
          return cam;
        }),
        getPaneCamera: (id) => paneCameras.get(id) || base.camera,
        pickActorId: vi.fn(() => base.pick.actorId),
        pickConstructionPoint: vi.fn(() => (base.pick.construction ? { ...base.pick.construction } : null)),
        pickWorldHits: vi.fn(() => base.pick.hits),
        handleViewHelperClick: vi.fn(() => false),
        toggleGameView: vi.fn(() => true),
        getStaticMeshSlots: () => [],
      };
      const proxy = new Proxy(base, {
        get(target, key) {
          if (key in target) return target[key];
          if (typeof key === 'symbol' || key === 'then') return undefined;
          if (!spies.has(key)) spies.set(key, vi.fn());
          return spies.get(key);
        },
        set(target, key, value) { target[key] = value; return true; },
      });
      sv.last = proxy;
      sv.all.push(proxy);
      return proxy;
    }
  }
  return { SceneView: FakeSceneView };
});

// The real OrbitControls, but every instance is recorded so a test can read `enabled`.
vi.mock('three/addons/controls/OrbitControls.js', async (importOriginal) => {
  const real = await importOriginal();
  class SpyOrbitControls extends real.OrbitControls {
    constructor(...args) {
      super(...args);
      sv.orbits.push(this);
    }
  }
  return { ...real, OrbitControls: SpyOrbitControls };
});
vi.mock('../runtime/PlayerController.js', async () => {
  const THREE = await import('three');
  class FakePlayerController {
    constructor() { this.camera = new THREE.PerspectiveCamera(); }
    start() {}
    stop() {}
    update() {}
    syncCamera() {}
    setLookOptions() {}
  }
  return { PlayerController: FakePlayerController };
});

const THREE = await import('three');
const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorSettingsProvider, useEditorSettings } = await import('../editor/EditorSettingsContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { Viewport } = await import('../editor/Viewport.jsx');
const { Actor } = await import('../core/Actor.js');
const { Transform } = await import('../core/Transform.js');
const { World } = await import('../core/World.js');
const { BrushComponent } = await import('../components/BrushComponent.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');
const { clampViewportPrefs, viewportViewFromPrefs } = await import('../editor/viewport/viewportPrefs.js');
const { CREATION_CATEGORIES, CREATE_DRAG_MIME } = await import('../editor/creation/creationTools.js');

function makeActor(id, name, components) {
  return new Actor({ id, name, transform: new Transform({}), components });
}

function makeLevel() {
  const world = new World({ name: 'Viewport Level', schemaVersion: 2 });
  world.addActor(makeActor('floor', 'Main Floor', [new BrushComponent({ size: { x: 400, y: 20, z: 400 } })]));
  world.addActor(makeActor('wall', 'North Wall', [new BrushComponent({ size: { x: 400, y: 300, z: 20 } })]));
  world.addActor(makeActor('crate', 'Wooden Crate', [new BrushComponent({ size: { x: 50, y: 50, z: 50 } })]));
  return serializeLevel(world);
}

const latest = { editor: null, settings: null };
function Probe() {
  const editorValue = useEditor();
  const settingsValue = useEditorSettings();
  // Publish after commit; act() flushes effects, so tests still see the current value.
  useEffect(() => {
    latest.editor = editorValue;
    latest.settings = settingsValue;
  });
  return null;
}
const editor = () => latest.editor;
const bridge = () => window.__bloodboundViewport;
const prefs = () => bridge().getPrefs();
const actorIds = () => editor().world.actors.map((a) => a.id);
const view = () => sv.last;

/** ResizeObserver callbacks registered by the mounted viewport, so a test can fire a resize. */
const resizeCallbacks = [];

function installDomStubs() {
  resizeCallbacks.length = 0;
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb) { resizeCallbacks.push(cb); }
    observe() {}
    disconnect() {}
    unobserve() {}
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
    return { left: 0, top: 0, x: 0, y: 0, right: 800, bottom: 600, width: 800, height: 600 };
  };
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.hasPointerCapture = () => false;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  installDomStubs();
  io.levels = { 'test-room.json': makeLevel() };
  io.saved = [];
  sv.last = null;
  sv.all = [];
  sv.orbits = [];
  sv.layout = {
    layout: { viewportView: null, uiScale: 1 },
    setViewportView: vi.fn(),
    patch: vi.fn(),
  };
  localStorage.clear();
});

afterEach(async () => {
  await cleanupMounted();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mountViewport() {
  const mounted = await mount(
    h(EditorSettingsProvider, null,
      h(EditorDialogProvider, null,
        h(EditorContextMenuProvider, null,
          h(EditorProvider, null, h(Probe), h(Viewport))))),
  );
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  return mounted;
}

const canvas = () => document.querySelector('canvas.bb-viewport-canvas');

async function key(k, init = {}, target = window) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
  });
}

async function winEvent(name, detail) {
  await act(async () => { window.dispatchEvent(new CustomEvent(name, { detail })); });
}

async function pointer(type, init = {}, target = canvas()) {
  await act(async () => {
    const event = new MouseEvent(type, {
      bubbles: true, cancelable: true, clientX: 400, clientY: 300, button: 0, ...init,
    });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    target.dispatchEvent(event);
  });
}

describe('Viewport — set-up and tear-down', () => {
  it('attaches the runtime to the canvas, seeds the pane cameras and publishes the debug bridge', async () => {
    await mountViewport();
    const runtime = editor().runtimeRef.current;
    expect(runtime).toBeTruthy();
    expect(runtime.canvas).toBe(canvas());
    expect(runtime.sceneView).toBe(view());
    expect(view().ensurePaneCamera).toHaveBeenCalledWith('pane-0', 'perspective', expect.objectContaining({ id: 'pane-0' }));
    expect(typeof runtime._beforeFrame).toBe('function');
    expect(bridge().getRuntime()).toBe(runtime);
    expect(prefs().layoutMode).toBe('single');
    expect(document.querySelector('.bb-viewport-layout')).not.toBeNull();
    expect(document.querySelector('.bb-creation-toolbar')).not.toBeNull();
  });

  it('pushes the editor transform and pivot state into the scene view as soon as it mounts', async () => {
    await mountViewport();
    expect(view().setTransformMode).toHaveBeenCalledWith(editor().transformMode);
    expect(view().setPivotEditMode).toHaveBeenCalledWith(editor().pivotEditMode);
  });

  it('sizes the viewport from the shell and reports the size on the bridge', async () => {
    await mountViewport();
    expect(bridge().getShellSize()).toEqual({ width: 800, height: 600 });
  });

  it('a resize after the UI scale changed sizes the view with the new scale, not the one from mount', async () => {
    await mountViewport();
    expect(resizeCallbacks.length).toBeGreaterThan(0);
    sv.layout.layout = { ...sv.layout.layout, uiScale: 150 };
    // Any viewport state change re-renders the component so it sees the new layout.
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-h' }); });
    view().setSize.mockClear();
    await act(async () => { resizeCallbacks.forEach((cb) => cb()); });
    expect(view().setSize).toHaveBeenCalled();
    expect(view().setSize.mock.calls.at(-1)[2]).toEqual(expect.objectContaining({ uiScale: 1.5 }));
  });
  it('unmount stores the prefs, disposes the runtime and removes the bridge', async () => {
    const mounted = await mountViewport();
    const runtime = editor().runtimeRef.current;
    const disposeSpy = vi.spyOn(runtime, 'dispose');
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-v' }); });
    await mounted.unmount();
    expect(disposeSpy).toHaveBeenCalled();
    // The per-frame pane builder must not outlive the component.
    expect(runtime._beforeFrame).toBeNull();
    // The latest layout is stored on the way out, without waiting for the save delay.
    expect(JSON.parse(localStorage.getItem('bloodbound.editor.viewport.v2')).layoutMode).toBe('dual-v');
    expect(window.__bloodboundViewport).toBeUndefined();
  });

  it('builds the scissor panes before each frame and rebuilds them when the layout changes', async () => {
    await mountViewport();
    const runtime = editor().runtimeRef.current;
    await act(async () => { runtime._beforeFrame(0.016); });
    expect(runtime.viewportPanes.map((p) => p.paneId)).toEqual(['pane-0']);
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-h' }); });
    expect(runtime.viewportPanes).toHaveLength(2);
    await act(async () => { bridge().setPrefs({ layoutMode: 'single' }); });
    expect(runtime.viewportPanes).toHaveLength(1);
  });

  it('keeps the orbit controls off the right mouse button in a perspective pane', async () => {
    await mountViewport();
    await act(async () => { bridge().setPrefs({ layoutMode: 'single' }); });
    // The bridge exposes orbitCamera, which needs live controls; it reports false without them.
    expect(bridge().orbitCamera({ azimuth: 0.1 })).toBe(true);
  });
});

describe('Viewport — window events', () => {
  it('bb:set-all-display-modes applies a display mode to every pane', async () => {
    await mountViewport();
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-h' }); });
    await winEvent('bb:set-all-display-modes', 'wireframe');
    expect(prefs().panes.length).toBeGreaterThanOrEqual(2);
    expect(new Set(prefs().panes.map((p) => p.displayMode))).toEqual(new Set(['wireframe']));
    await winEvent('bb:set-all-display-modes', 'unlit');
    await winEvent('bb:set-all-display-modes', 42);
    expect(new Set(prefs().panes.map((p) => p.displayMode))).toEqual(new Set(['unlit']));
  });

  it('bb:post-processing-preview toggles the preview in prefs and on the scene view', async () => {
    await mountViewport();
    await winEvent('bb:post-processing-preview', { enabled: false });
    expect(prefs().postProcessingPreview).toBe(false);
    expect(view().setPostProcessingPreview).toHaveBeenLastCalledWith(false);
    await winEvent('bb:post-processing-preview', { enabled: true });
    expect(view().setPostProcessingPreview).toHaveBeenLastCalledWith(true);
  });

  it('a layout change notifies the layout provider and fires bb:viewport-prefs; a pose change does not', async () => {
    await mountViewport();
    const seen = [];
    const listener = (e) => seen.push(e.detail);
    window.addEventListener('bb:viewport-prefs', listener);
    await act(async () => { bridge().setPrefs({ layoutMode: 'quad' }); });
    expect(sv.layout.setViewportView).toHaveBeenCalledWith(expect.objectContaining({ layoutMode: 'quad' }));
    expect(seen).toEqual([{ layoutMode: 'quad', cameraMode: 'perspective', activePaneId: 'pane-0' }]);
    const panes = prefs().panes.map((p, i) => (i === 0 ? { ...p, position: [1, 2, 3] } : p));
    sv.layout.setViewportView.mockClear();
    await act(async () => { bridge().setPrefs({ panes }); });
    expect(sv.layout.setViewportView).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
    window.removeEventListener('bb:viewport-prefs', listener);
  });

  it('prefs are saved to storage after a short delay', async () => {
    await mountViewport();
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-v' }); });
    expect(JSON.parse(localStorage.getItem('bloodbound.editor.viewport.v2')).layoutMode).toBe('single');
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(JSON.parse(localStorage.getItem('bloodbound.editor.viewport.v2')).layoutMode).toBe('dual-v');
  });

  it('bb:apply-viewport-view applies a named layout to the live prefs', async () => {
    await mountViewport();
    const dual = viewportViewFromPrefs(clampViewportPrefs({
      layoutMode: 'dual-h',
      panes: [{ id: 'pane-0', cameraMode: 'perspective' }, { id: 'pane-1', cameraMode: 'top' }],
    }));
    await winEvent('bb:apply-viewport-view', dual);
    expect(prefs().layoutMode).toBe('dual-h');
    expect(prefs().panes.slice(0, 2).map((p) => p.cameraMode)).toEqual(['perspective', 'top']);
  });

  it('bb:toggle-pane-maximize maximizes the active pane in a multi-pane layout and restores it', async () => {
    await mountViewport();
    await winEvent('bb:toggle-pane-maximize');
    expect(prefs().maximizedPaneId).toBeFalsy();
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-h' }); });
    await winEvent('bb:toggle-pane-maximize');
    expect(prefs().maximizedPaneId).toBe('pane-0');
    await winEvent('bb:toggle-pane-maximize');
    expect(prefs().maximizedPaneId).toBeNull();
    expect(prefs().layoutMode).toBe('dual-h');
  });

  it('bb:focus-selection frames the selection and does nothing without one', async () => {
    await mountViewport();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));
    group.position.set(40, 0, -30);
    view()._actorMeshes.set('crate', { group });
    const before = JSON.stringify(prefs().panes[0]);
    await winEvent('bb:focus-selection');
    expect(JSON.stringify(prefs().panes[0])).toBe(before);
    await act(async () => { editor().selectActor('crate'); });
    await winEvent('bb:focus-selection');
    const pane = prefs().panes[0];
    expect(JSON.stringify(pane)).not.toBe(before);
    expect(pane.target[0]).toBeCloseTo(40, 3);
    expect(pane.target[2]).toBeCloseTo(-30, 3);
  });

  it('bb:reset-all-views puts every pane back to its resting pose', async () => {
    await mountViewport();
    const panes = prefs().panes.map((p) => ({ ...p, position: [90, 90, 90], target: [5, 5, 5] }));
    await act(async () => { bridge().setPrefs({ panes }); });
    expect(prefs().panes[0].position).toEqual([90, 90, 90]);
    await winEvent('bb:reset-all-views');
    expect(prefs().panes[0].position).not.toEqual([90, 90, 90]);
  });
});

describe('Viewport — editor state pushed into the scene view', () => {
  it('transform mode, pivot edit, gizmo space and scale handle style reach the scene view', async () => {
    await mountViewport();
    await act(async () => { editor().setTransformMode('rotate'); });
    expect(view().setTransformMode).toHaveBeenLastCalledWith('rotate');
    await act(async () => { editor().setPivotEditMode(true); });
    expect(view().setPivotEditMode).toHaveBeenLastCalledWith(true);
    await act(async () => { editor().setGizmoSpace('local'); });
    expect(view().setGizmoSpace).toHaveBeenLastCalledWith('local');
    // The first cycle enters Scale; the second flips the handle style.
    await act(async () => { editor().cycleScaleTransform(); });
    expect(editor().transformMode).toBe('scale');
    const style = editor().scaleHandleStyle;
    await act(async () => { editor().cycleScaleTransform(); });
    expect(editor().scaleHandleStyle).not.toBe(style);
    expect(view().setScaleHandleStyle).toHaveBeenLastCalledWith(editor().scaleHandleStyle);
  });

  it('editor settings reach the scene view (selection opacity; helper visibility stays per pane)', async () => {
    await mountViewport();
    await act(async () => { latest.settings.patchSettings({ showGrid: false, showLightHelpers: false, selectionOpacity: 0.8, lightIconSize: 40 }); });
    expect(view().setGridVisible ?? editor().runtimeRef.current.setGridVisible).toBeDefined();
    const calls = (name) => view()[name].mock.calls.map((c) => c[0]);
    // Level construction grid visibility is per pane; settings.showGrid no longer hides it.
    expect(calls('setGridVisible').at(-1)).toBe(true);
    expect(calls('setLightHelpersVisible')).toEqual([]);
    expect(calls('setLightIconSize').at(-1)).toBe(40);
    expect(calls('setSelectionHighlightOpacity').at(-1)).toBe(0.8);
  });

  it('play look sensitivity and Y inversion reach the runtime', async () => {
    await mountViewport();
    const runtime = editor().runtimeRef.current;
    const spy = vi.spyOn(runtime, 'setPlayLookOptions');
    await act(async () => { latest.settings.patchSettings({ playLookSensitivity: 1.5, cameraInvertY: true }); });
    expect(spy).toHaveBeenLastCalledWith({ sensitivityMul: 1.5, invertY: true });
  });
});

describe('Viewport — keyboard shortcuts', () => {
  it('W / E select the move and rotate gizmos and the Select tool', async () => {
    await mountViewport();
    await act(async () => { editor().setTool('box'); });
    await key('e');
    expect(editor().transformMode).toBe('rotate');
    expect(editor().tool).toBe('select');
    await key('w');
    expect(editor().transformMode).toBe('move');
  });

  it('P toggles pivot edit, R cycles the scale style, [ and ] step the grid, Shift+G toggles snap', async () => {
    await mountViewport();
    await key('p');
    expect(editor().pivotEditMode).toBe(true);
    await key('p');
    expect(editor().pivotEditMode).toBe(false);

    await key('r');
    expect(editor().transformMode).toBe('scale');
    const scale = editor().scaleHandleStyle;
    await key('r');
    expect(editor().scaleHandleStyle).not.toBe(scale);

    const grid = editor().gridSize;
    await key(']');
    expect(editor().gridSize).not.toBe(grid);
    await key('[');
    expect(editor().gridSize).toBe(grid);

    const snap = editor().gridSnap;
    await key('G', { shiftKey: true });
    expect(editor().gridSnap).toBe(!snap);
    const gridButton = document.querySelector('.bb-viewport-pane-chrome button[aria-label="Grid"]');
    expect(gridButton).toBeInstanceOf(HTMLButtonElement);
    expect(gridButton.getAttribute('aria-pressed')).toBe('true');
    await act(async () => { gridButton.click(); });
    expect(gridButton.getAttribute('aria-pressed')).toBe('false');
    await act(async () => { gridButton.click(); });
    expect(gridButton.getAttribute('aria-pressed')).toBe('true');
    const snapButton = document.querySelector('.bb-viewport-pane-chrome button[aria-label="Grid snap"]');
    expect(snapButton).toBeInstanceOf(HTMLButtonElement);
    expect(snapButton.getAttribute('aria-pressed')).toBe(String(editor().gridSnap));
    await act(async () => { snapButton.click(); });
    expect(editor().gridSnap).toBe(snap);
    const show = document.querySelector('.bb-viewport-pane-chrome button[aria-label="Show"]');
    await act(async () => { show.click(); });
    const paneSnap = [...document.querySelectorAll('[role="menuitemcheckbox"]')]
      .find((b) => b.textContent.replace('✓', '').trim() === 'Grid snap');
    expect(paneSnap).toBeInstanceOf(HTMLButtonElement);
    expect(paneSnap.getAttribute('aria-checked')).toBe(String(editor().gridSnap));
    await act(async () => { paneSnap.click(); });
    expect(editor().gridSnap).toBe(!snap);
  });

  it('leaves Game View on when the Grid row is toggled', async () => {
    await mountViewport();
    const show = document.querySelector('.bb-viewport-pane-chrome button[aria-label="Show"]');
    const showRow = (label) => [...document.querySelectorAll('[role="menuitemcheckbox"]')]
      .find((b) => b.textContent.replace('✓', '').trim() === label);
    await act(async () => { show.click(); });
    await act(async () => { showRow('Game View').click(); });
    expect(showRow('Game View').getAttribute('aria-checked')).toBe('true');
    await act(async () => { showRow('Grid').click(); });
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('false');
    await act(async () => { showRow('Grid').click(); });
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('true');
    expect(showRow('Game View').getAttribute('aria-checked')).toBe('true');
  });

  it('leaves the construction grid hidden when snap turns back on', async () => {
    await mountViewport();
    const show = document.querySelector('.bb-viewport-pane-chrome button[aria-label="Show"]');
    const showRow = (label) => [...document.querySelectorAll('[role="menuitemcheckbox"]')]
      .find((b) => b.textContent.replace('✓', '').trim() === label);
    await act(async () => { show.click(); });
    await act(async () => { showRow('Grid').click(); });
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('false');
    await act(async () => { showRow('Grid snap').click(); });
    expect(editor().gridSnap).toBe(false);
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('false');
    await act(async () => { showRow('Grid snap').click(); });
    expect(editor().gridSnap).toBe(true);
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('false');
    await act(async () => { showRow('Game View').click(); });
    expect(showRow('Game View').getAttribute('aria-checked')).toBe('true');
    await act(async () => { showRow('Grid snap').click(); });
    expect(editor().gridSnap).toBe(false);
    await act(async () => { showRow('Grid snap').click(); });
    expect(editor().gridSnap).toBe(true);
    expect(showRow('Grid').getAttribute('aria-checked')).toBe('false');
    expect(showRow('Game View').getAttribute('aria-checked')).toBe('true');
  });

  it('G toggles Game View on the active pane and reports it', async () => {
    await mountViewport();
    await key('g');
    expect(view().setGameView).toHaveBeenCalledWith(true);
    expect(editor().status).toBe('Game View on (G)');
    await key('g');
    expect(view().setGameView).toHaveBeenCalledWith(false);
    expect(editor().status).toBe('Game View off (G)');
  });

  it('U toggles UV edit mode', async () => {
    await mountViewport();
    await key('u');
    expect(editor().tool).toBe('uv');
    await key('u');
    expect(editor().tool).toBe('select');
  });

  it('F frames the selection', async () => {
    await mountViewport();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));
    group.position.set(10, 0, 10);
    view()._actorMeshes.set('wall', { group });
    await act(async () => { editor().selectActor('wall'); });
    await key('f');
    expect(prefs().panes[0].target[0]).toBeCloseTo(10, 3);
  });

  it('Delete removes the selection; Ctrl+Z restores it; Ctrl+Y removes it again', async () => {
    await mountViewport();
    await act(async () => { editor().selectActor('crate'); });
    await key('Delete');
    expect(actorIds()).not.toContain('crate');
    await key('z', { ctrlKey: true });
    expect(actorIds()).toContain('crate');
    await key('y', { ctrlKey: true });
    expect(actorIds()).not.toContain('crate');
    await key('z', { ctrlKey: true });
    await key('z', { ctrlKey: true, shiftKey: true });
    expect(actorIds()).not.toContain('crate');
  });

  it('Ctrl+A selects everything, Escape clears the selection', async () => {
    await mountViewport();
    await key('a', { ctrlKey: true });
    expect(editor().selectedActorIds.sort()).toEqual(['crate', 'floor', 'wall']);
    await key('Escape');
    expect(editor().selectedActorIds).toEqual([]);
  });

  it('Ctrl+D duplicates the selection', async () => {
    await mountViewport();
    await act(async () => { editor().selectActor('crate'); });
    const count = actorIds().length;
    await key('d', { ctrlKey: true });
    expect(actorIds()).toHaveLength(count + 1);
  });

  it('Ctrl+S saves the level', async () => {
    await mountViewport();
    await act(async () => { editor().selectActor('crate'); });
    await key('Delete');
    await key('s', { ctrlKey: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(io.saved.length).toBeGreaterThan(0);
    expect(io.saved.at(-1).data.actors.map((a) => a.id)).not.toContain('crate');
  });

  it('Space asks to maximize the active pane', async () => {
    await mountViewport();
    const seen = vi.fn();
    window.addEventListener('bb:toggle-pane-maximize', seen);
    await key(' ', { code: 'Space' });
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener('bb:toggle-pane-maximize', seen);
  });

  it('shortcuts are ignored while typing in a text field', async () => {
    await mountViewport();
    const input = document.createElement('input');
    document.body.appendChild(input);
    await act(async () => { editor().selectActor('crate'); });
    await key('Delete', {}, input);
    expect(actorIds()).toContain('crate');
    input.remove();
  });

  it('Ctrl+number stores a camera bookmark on the level (undoable); the number recalls it', async () => {
    await mountViewport();
    await key('2', { code: 'Digit2' });
    expect(editor().status).toBe('No camera bookmark 2 — Ctrl+2 to set');

    const panes = prefs().panes.map((p) => ({ ...p, position: [30, 20, 10], target: [1, 2, 3] }));
    await act(async () => { bridge().setPrefs({ panes }); });
    view().getPaneCamera('pane-0').position.set(30, 20, 10);
    await key('2', { ctrlKey: true, code: 'Digit2' });
    expect(editor().status).toBe('Camera bookmark 2 set');
    expect(editor().world.cameraBookmarks).toBeTruthy();

    const moved = prefs().panes.map((p) => ({ ...p, position: [0, 5, 0] }));
    await act(async () => { bridge().setPrefs({ panes: moved }); });
    await key('2', { code: 'Digit2' });
    expect(editor().status).toBe('Camera bookmark 2');
    expect(prefs().panes[0].position).toEqual([30, 20, 10]);

    await key('z', { ctrlKey: true });
    await key('3', { code: 'Digit3' });
    expect(editor().status).toBe('No camera bookmark 3 — Ctrl+3 to set');
    await key('2', { code: 'Digit2' });
    expect(editor().status).toBe('No camera bookmark 2 — Ctrl+2 to set');
  });
});

describe('Viewport — pointer on the canvas', () => {
  it('a click on an actor selects it; Ctrl+click adds another', async () => {
    await mountViewport();
    view().pick.actorId = 'wall';
    await pointer('pointerdown');
    expect(editor().selectedActorIds).toEqual(['wall']);
    view().pick.actorId = 'floor';
    await pointer('pointerdown', { ctrlKey: true });
    expect(editor().selectedActorIds.sort()).toEqual(['floor', 'wall']);
    expect(view().pickActorId).toHaveBeenCalled();
  });

  it('a press on empty space starts a marquee that follows the pointer and ends on release', async () => {
    await mountViewport();
    view().pick.actorId = null;
    expect(document.querySelector('.bb-viewport-marquee')).toBeNull();
    await pointer('pointerdown', { clientX: 100, clientY: 100 });
    await pointer('pointermove', { clientX: 300, clientY: 250 });
    const rect = document.querySelector('.bb-viewport-marquee');
    expect(rect).not.toBeNull();
    await pointer('pointerup', { clientX: 300, clientY: 250 });
    expect(document.querySelector('.bb-viewport-marquee')).toBeNull();
  });

  it('a create tool drags a footprint, shows a preview, and releasing creates an undoable brush', async () => {
    await mountViewport();
    await act(async () => { editor().setTool('wall'); });
    const before = actorIds();
    view().pick.construction = { x: 100, y: 0, z: 100 };
    await pointer('pointerdown', { clientX: 200, clientY: 200 });
    expect(view().setCreatePreview).toHaveBeenCalled();
    view().pick.construction = { x: 500, y: 0, z: 100 };
    await pointer('pointermove', { clientX: 500, clientY: 200 });
    const preview = view().setCreatePreview.mock.calls.at(-1)[0];
    expect(preview.kind).toBe('wall');
    expect(preview.max.x).toBeGreaterThan(preview.min.x);
    await pointer('pointerup', { clientX: 500, clientY: 200 });
    const created = actorIds().filter((id) => !before.includes(id));
    expect(created).toHaveLength(1);
    await key('z', { ctrlKey: true });
    expect(actorIds()).toEqual(before);
  });

  it('a press while the scene view has nothing under the pointer on a create tool does nothing', async () => {
    await mountViewport();
    await act(async () => { editor().setTool('box'); });
    view().pick.construction = null;
    await pointer('pointerdown');
    expect(view().setCreatePreview).not.toHaveBeenCalled();
  });

  it('pointer presses are ignored outside edit mode handling (no world pick without a runtime)', async () => {
    await mountViewport();
    view().pickActorId.mockClear();
    await pointer('pointerdown', { button: 2 });
    expect(view().pickActorId).not.toHaveBeenCalled();
    expect(editor().selectedActorIds).toEqual([]);
  });
});

const click = async (el) => {
  await act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
};
const byTitle = (selector, title) => [...document.querySelectorAll(selector)].find((b) => b.title.startsWith(title));
const hasComponent = (id, type) => Boolean(editor().world.getActor(id)?.getComponent(type));

describe('Viewport — creation toolbar, drag and drop, menus, measure', () => {
  it('a mode tool on the toolbar switches the active tool', async () => {
    await mountViewport();
    await click(byTitle('.bb-creation-toolbar__cat', 'Geometry'));
    await click(byTitle('.bb-creation-toolbar__tool', 'Wall'));
    expect(editor().tool).toBe('wall');
  });

  it('a place tool on the toolbar arms placement; the next canvas click places it (and Undo removes it)', async () => {
    await mountViewport();
    const before = actorIds();
    await click(byTitle('.bb-creation-toolbar__cat', 'Lights'));
    await click(byTitle('.bb-creation-toolbar__tool', 'Point Light'));
    expect(actorIds()).toEqual(before);
    view().pick.construction = { x: 120, y: 0, z: -80 };
    await pointer('pointerdown');
    const created = actorIds().filter((id) => !before.includes(id));
    expect(created).toHaveLength(1);
    expect(hasComponent(created[0], 'Light')).toBe(true);
    expect(editor().tool).toBe('select');
    await key('z', { ctrlKey: true });
    expect(actorIds()).toEqual(before);
  });

  it('Escape cancels an armed placement', async () => {
    await mountViewport();
    const before = actorIds();
    await click(byTitle('.bb-creation-toolbar__cat', 'Lights'));
    await click(byTitle('.bb-creation-toolbar__tool', 'Point Light'));
    await key('Escape');
    await pointer('pointerdown');
    expect(actorIds()).toEqual(before);
  });

  function createDrop(type, tool) {
    const payload = JSON.stringify({ ...tool, toolId: tool.id });
    const dataTransfer = {
      types: [CREATE_DRAG_MIME],
      dropEffect: '',
      getData: (mime) => (mime === CREATE_DRAG_MIME ? payload : ''),
    };
    return act(async () => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { dataTransfer, clientX: 400, clientY: 300 });
      canvas().dispatchEvent(event);
    });
  }

  it('dragging a toolbar tool over the canvas shows a placement ghost; dropping places it', async () => {
    await mountViewport();
    const tool = CREATION_CATEGORIES.flatMap((c) => c.tools).find((t) => t.label === 'Point Light');
    const before = actorIds();
    view().pick.construction = { x: 60, y: 0, z: 60 };
    await createDrop('dragover', tool);
    expect(view().setPlacementPreview).toHaveBeenCalled();
    expect(view().setPlacementPreview.mock.calls.at(-1)[0].position).toBeTruthy();
    await createDrop('drop', tool);
    const created = actorIds().filter((id) => !before.includes(id));
    expect(created).toHaveLength(1);
    expect(hasComponent(created[0], 'Light')).toBe(true);
    expect(view().setPlacementPreview).toHaveBeenLastCalledWith(null);
  });

  it('dragging something unrelated over the canvas is ignored', async () => {
    await mountViewport();
    await act(async () => {
      const event = new Event('dragover', { bubbles: true, cancelable: true });
      Object.assign(event, { dataTransfer: { types: ['text/uri-list'], getData: () => '' } });
      canvas().dispatchEvent(event);
    });
    expect(view().setPlacementPreview).not.toHaveBeenCalled();
  });

  it('a short right-click on an actor selects it and opens the context menu', async () => {
    await mountViewport();
    view().pick.hits = [{ actorId: 'crate', point: { x: 0, y: 0, z: 0 } }];
    await pointer('pointerdown', { button: 2 });
    await pointer('pointerup', { button: 2 }, window);
    await act(async () => {
      canvas().dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, clientX: 400, clientY: 300, button: 2,
      }));
    });
    expect(editor().selectedActorIds).toEqual(['crate']);
    const labels = [...document.querySelectorAll('.bb-ctx-menu [role="menuitem"]')].map((i) => i.textContent.trim());
    expect(labels.some((l) => l.startsWith('Delete'))).toBe(true);
    expect(labels.some((l) => l.startsWith('Duplicate'))).toBe(true);
  });

  it('the middle mouse button measures: a tape overlay follows the pointer and goes away on release', async () => {
    await mountViewport();
    view().pick.construction = { x: 0, y: 0, z: 0 };
    expect(document.querySelector('.bb-viewport-measure')).toBeNull();
    await pointer('pointerdown', { button: 1, clientX: 200, clientY: 300 });
    expect(document.querySelector('.bb-viewport-measure')).not.toBeNull();
    view().pick.construction = { x: 300, y: 0, z: 0 };
    await pointer('pointermove', { clientX: 500, clientY: 300 });
    expect(document.querySelector('.bb-viewport-measure')).not.toBeNull();
    await pointer('pointerup', { button: 1, clientX: 500, clientY: 300 });
    expect(document.querySelector('.bb-viewport-measure')).toBeNull();
  });

  it('pressing on a different pane makes it the active pane', async () => {
    await mountViewport();
    await act(async () => { bridge().setPrefs({ layoutMode: 'dual-h' }); });
    expect(prefs().activePaneId).toBe('pane-0');
    await pointer('pointerdown', { clientX: 700, clientY: 300 });
    expect(prefs().activePaneId).toBe('pane-1');
    expect(view().setActivePaneCamera).toHaveBeenLastCalledWith('pane-1', expect.any(String), expect.any(Object));
  });
});
describe('Viewport — pan, layout dropdown and camera reset', () => {
  it('Shift + middle mouse pans the camera instead of measuring', async () => {
    await mountViewport();
    const camera = () => view().getPaneCamera('pane-0');
    const before = camera().position.clone();
    await pointer('pointerdown', { button: 1, shiftKey: true, clientX: 400, clientY: 300 });
    expect(document.querySelector('.bb-viewport-measure')).toBeNull();
    await pointer('pointermove', { clientX: 460, clientY: 340 });
    expect(camera().position.distanceTo(before)).toBeGreaterThan(0);
    await pointer('pointerup', { button: 1, clientX: 460, clientY: 340 });
  });

  it('the layout dropdown image chips in the pane header change the viewport layout', async () => {
    await mountViewport();
    const chip = document.querySelector('button[aria-label="Viewport layout"]');
    expect(chip).toBeTruthy();
    const before = prefs().layoutMode;
    await click(chip);
    const idle = [...document.querySelectorAll('.bb-viewport-layout-menu .bb-viewport-layout-btn')]
      .find((b) => b.getAttribute('aria-checked') !== 'true');
    expect(idle).toBeTruthy();
    expect(idle.querySelector('.bb-viewport-layout-glyph')).toBeTruthy();
    await click(idle);
    expect(prefs().layoutMode).not.toBe(before);
  });

  it('the pane header Reset camera button snaps the camera back after an orbit', async () => {
    await mountViewport();
    const camera = () => view().getPaneCamera('pane-0');
    const home = camera().position.clone();
    await act(async () => { bridge().orbitCamera({ azimuth: 0.6 }); });
    expect(camera().position.distanceTo(home)).toBeGreaterThan(0.01);
    await click(byTitle('button', 'Reset camera home and zoom'));
    expect(camera().position.distanceTo(home)).toBeLessThan(0.001);
  });
});

describe('Viewport — Play mode', () => {
  it('the orbit controls are on in edit mode, off during Play, and on again after Stop', async () => {
    await mountViewport();
    const controls = () => sv.orbits.at(-1);
    expect(controls().enabled).toBe(true);
    await act(async () => { await editor().play(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(editor().mode).toBe('play');
    expect(controls().enabled).toBe(false);
    await act(async () => { editor().stop(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(editor().mode).toBe('edit');
    expect(controls().enabled).toBe(true);
  });

  it('a canvas press during Play is not handled as an edit-mode press', async () => {
    await mountViewport();
    view().pick.actorId = 'crate';
    await act(async () => { await editor().play(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(editor().mode).toBe('play');
    await pointer('pointerdown', { button: 0 });
    await pointer('pointerup', { button: 0 });
    expect(editor().selectedActorIds).toEqual([]);
  });
});
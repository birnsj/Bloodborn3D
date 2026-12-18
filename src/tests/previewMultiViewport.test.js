import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PREVIEW_VIEWPORT_STORAGE,
  loadPreviewViewportPrefs,
  captureActivePreviewPanePose,
  getPreviewActivePaneScissor,
  renderPreviewMultiViewport,
  savePreviewViewportPrefs,
  syncPreviewPaneCameras,
} from '../editor/preview/previewMultiViewport.js';
import { resetPaneCameraView } from '../editor/viewport/viewportCameras.js';
import { PerspectiveCamera } from 'three';
import { createPreviewMultiViewportHost } from '../editor/preview/attachPreviewMultiViewport.js';
import { createPreviewCameraRig } from '../editor/preview/previewCameraRig.js';
import {
  homePoseForCameraMode,
  paneCountForLayout,
} from '../editor/viewport/viewportPrefs.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('preview multi-viewport', () => {
  it('uses distinct storage keys from Level viewport prefs', () => {
    expect(PREVIEW_VIEWPORT_STORAGE.characters).toContain('previewViewport.characters');
    expect(PREVIEW_VIEWPORT_STORAGE.animation).toContain('previewViewport.animation');
    expect(PREVIEW_VIEWPORT_STORAGE.skybox).toContain('previewViewport.skybox');
    expect(PREVIEW_VIEWPORT_STORAGE.characters).not.toBe(PREVIEW_VIEWPORT_STORAGE.skybox);
  });

  it('clamps prefs and syncs one camera per visible pane', () => {
    const prefs = savePreviewViewportPrefs(
      { layoutMode: 'quad' },
      PREVIEW_VIEWPORT_STORAGE.characters,
    );
    expect(prefs.layoutMode).toBe('quad');
    expect(paneCountForLayout(prefs.layoutMode)).toBe(4);
    // Ortho defaults must not share the perspective ¾ eye or Top/Front/Right look identical.
    expect(prefs.panes[1].cameraMode).toBe('top');
    expect(prefs.panes[1].position).toEqual(homePoseForCameraMode('top').position);
    expect(prefs.panes[2].position).toEqual(homePoseForCameraMode('front').position);
    expect(prefs.panes[3].position).toEqual(homePoseForCameraMode('right').position);
    const map = syncPreviewPaneCameras(new Map(), prefs, 800, 600);
    expect(map.size).toBe(4);
    expect([...map.keys()].sort()).toEqual(['pane-0', 'pane-1', 'pane-2', 'pane-3']);
    const dualMap = syncPreviewPaneCameras(map, { ...prefs, layoutMode: 'dual-h' }, 800, 600);
    expect(dualMap.size).toBe(2);
    // Default load (no prior store in this worker) is single.
    expect(loadPreviewViewportPrefs('bloodbound.editor.previewViewport.missing.v1').layoutMode)
      .toBe('single');
  });

  it('heals ortho panes that still carry the factory perspective pose', () => {
    const prefs = savePreviewViewportPrefs(
      {
        layoutMode: 'quad',
        panes: [
          { id: 'pane-0', cameraMode: 'perspective', position: [6, 5, 8], target: [0, 1.5, 0] },
          { id: 'pane-1', cameraMode: 'top', position: [6, 5, 8], target: [0, 1.5, 0] },
          { id: 'pane-2', cameraMode: 'front', position: [6, 5, 8], target: [0, 1.5, 0] },
          { id: 'pane-3', cameraMode: 'right', position: [6, 5, 8], target: [0, 1.5, 0] },
        ],
      },
      'bloodbound.editor.previewViewport.heal-ortho.v1',
    );
    expect(prefs.panes[1].position).toEqual(homePoseForCameraMode('top').position);
    expect(prefs.panes[1].target).toEqual(homePoseForCameraMode('top').target);
    expect(prefs.panes[2].position).toEqual(homePoseForCameraMode('front').position);
    expect(prefs.panes[3].position).toEqual(homePoseForCameraMode('right').position);
  });

  describe('pose sync does not fight live camera input (TD2-01)', () => {
    const quad = (key) => savePreviewViewportPrefs({ layoutMode: 'quad' }, key);

    it('keeps a camera moved between frames when stored prefs are unchanged', () => {
      const prefs = quad('bloodbound.editor.previewViewport.td201-a.v1');
      const map = syncPreviewPaneCameras(new Map(), prefs, 800, 600);
      const cam = map.get('pane-0');
      const start = cam.position.toArray();
      // What Ctrl-orbit / LMB+RMB elevate do: move the camera inside a pointer handler.
      cam.position.y += 3;
      syncPreviewPaneCameras(map, prefs, 800, 600);
      expect(cam.position.toArray()).toEqual([start[0], start[1] + 3, start[2]]);
    });

    it('applies an externally changed pose (Reset / camera-mode change) exactly once', () => {
      const prefs = quad('bloodbound.editor.previewViewport.td201-b.v1');
      const map = syncPreviewPaneCameras(new Map(), prefs, 800, 600);
      const cam = map.get('pane-0');
      const applied = [];
      const moved = {
        ...prefs,
        panes: prefs.panes.map((p, i) => (i === 0 ? { ...p, position: [1, 2, 3], target: [0, 0, 0] } : p)),
      };
      syncPreviewPaneCameras(map, moved, 800, 600, (id) => applied.push(id));
      expect(cam.position.toArray()).toEqual([1, 2, 3]);
      expect(applied).toEqual(['pane-0']);
      cam.position.x += 1;
      syncPreviewPaneCameras(map, moved, 800, 600, (id) => applied.push(id));
      expect(cam.position.x).toBe(2); // not re-applied
      expect(applied).toEqual(['pane-0']);
    });

    it('capture stamps the camera, so the next sync does not revert it', () => {
      const prefs = quad('bloodbound.editor.previewViewport.td201-c.v1');
      const map = syncPreviewPaneCameras(new Map(), prefs, 800, 600);
      const cam = map.get('pane-0');
      expect(captureActivePreviewPanePose(prefs, cam, null)).toBe(prefs); // idle: same identity
      cam.position.set(9, 9, 9);
      const live = captureActivePreviewPanePose(prefs, cam, null);
      expect(live).not.toBe(prefs);
      expect(live.panes[0].position).toEqual([9, 9, 9]);
      syncPreviewPaneCameras(map, live, 800, 600);
      expect(cam.position.toArray()).toEqual([9, 9, 9]);
    });

    it('does not compound ortho zoom across capture / sync / render frames', () => {
      const prefs = { ...quad('bloodbound.editor.previewViewport.td201-d.v1'), activePaneId: 'pane-1' };
      const map = syncPreviewPaneCameras(new Map(), prefs, 800, 600);
      const cam = map.get('pane-1');
      cam.zoom = 2; // OrbitControls wheel zoom
      const effective = () => Math.abs(cam.top - cam.bottom) / cam.zoom;
      const before = effective();
      const renderer = {
        autoClear: true,
        getScissorTest: () => false,
        setScissorTest() {},
        setViewport() {},
        setScissor() {},
        render() {},
      };
      let live = prefs;
      for (let frame = 0; frame < 5; frame += 1) {
        syncPreviewPaneCameras(map, live, 800, 600);
        live = captureActivePreviewPanePose(live, cam, null);
        renderPreviewMultiViewport(renderer, {}, live, map, 800, 600);
      }
      expect(effective()).toBeCloseTo(before, 6);
    });

    it('moves the orbit pivot when a stored pose is applied to the bound camera', () => {
      let live = quad('bloodbound.editor.previewViewport.td201-e.v1');
      const target = { x: 0, y: 0, z: 0, fromArray(a) { [this.x, this.y, this.z] = a; } };
      const controls = { object: null, target, update() {} };
      const host = createPreviewMultiViewportHost({
        getPrefs: () => live,
        setLivePrefs: (n) => { live = n; },
        persistPrefs: (n) => { live = n; },
        controls,
        getPreviewCam: () => null,
        setPreviewCam: () => {},
        bindPerspectiveCam: () => {},
        getClassicOrbitOn: () => false,
        setClassicOrbitOn: () => {},
        getClassicOrbitWanted: () => false,
      });
      host.setSize(400, 300);
      host.rebind();
      expect(controls.object).toBeTruthy();
      live = {
        ...live,
        panes: live.panes.map((p, i) => (i === 0 ? { ...p, position: [4, 4, 4], target: [1, 2, 3] } : p)),
      };
      host.rebind();
      expect([target.x, target.y, target.z]).toEqual([1, 2, 3]);
      expect(controls.object.position.toArray()).toEqual([4, 4, 4]);
    });
  });

  it('home pose table matches the Reset button for every camera mode (TD2-04)', () => {
    for (const mode of ['perspective', 'isometric', 'top', 'bottom', 'front', 'back', 'left', 'right']) {
      const home = homePoseForCameraMode(mode);
      const reset = resetPaneCameraView({ cameraMode: mode });
      reset.position.forEach((v, i) => expect(v).toBeCloseTo(home.position[i], 6));
      reset.target.forEach((v, i) => expect(v).toBeCloseTo(home.target[i], 6));
    }
  });

  it('wires layoutOnly ViewportLayout on Characters, Animation, and Skybox hosts', () => {
    expect(read('editor/viewport/ViewportPaneChrome.jsx')).toContain('layoutOnly');
    expect(read('editor/viewport/ViewportLayout.jsx')).toContain('layoutOnly');
    expect(read('editor/meshy/MeshyModelPreview.jsx')).toContain('multiViewportStorageKey');
    expect(read('editor/meshy/MeshyModelPreview.jsx')).toContain('layoutOnly');
    expect(read('editor/characters/DefaultPawnCylinderPreview.jsx')).toContain('multiViewportStorageKey');
    expect(read('editor/characters/CharactersWorkspace.jsx')).toContain('PREVIEW_VIEWPORT_STORAGE.characters');
    expect(read('editor/animation/AnimationWorkspace.jsx')).toContain('PREVIEW_VIEWPORT_STORAGE.animation');
    expect(read('editor/skybox/SkyboxPreviewCanvas.jsx')).toContain('PREVIEW_VIEWPORT_STORAGE.skybox');
    expect(read('editor/skybox/SkyboxPreviewCanvas.jsx')).toContain('layoutOnly');
  });

  it('keeps Reset available in layout-only pane chrome (hides Max only)', () => {
    // Characters / Animation / Skybox use layoutOnly — Reset must still call onResetCamera.
    const chrome = read('editor/viewport/ViewportPaneChrome.jsx');
    const resetIdx = chrome.indexOf('onResetCamera');
    const maxBlock = chrome.indexOf('{!layoutOnly ? (');
    expect(resetIdx).toBeGreaterThan(-1);
    expect(maxBlock).toBeGreaterThan(-1);
    // Reset is outside the layoutOnly-gated Max block.
    expect(resetIdx).toBeLessThan(maxBlock);
    expect(chrome).toContain('viewport.reset');
    expect(chrome).toContain('bb-viewport-pane-chip--action');
  });

  it('pins ViewHelper to the active pane scissor via shared preview rig', () => {
    expect(read('editor/preview/previewMultiViewport.js')).toContain('getPreviewActivePaneScissor');
    expect(read('editor/preview/attachPreviewMultiViewport.js')).toContain('getActivePaneScissor');
    expect(read('editor/preview/previewCameraRig.js')).toContain('getOverlayScissor');
    expect(read('editor/preview/previewLevelCamera.js')).toContain('getOverlayScissor');
    expect(read('editor/preview/previewLevelCamera.js')).toContain('resolveHelperCorner');
  });

  it('getPreviewActivePaneScissor returns the active pane corner for dual layout', () => {
    const prefs = savePreviewViewportPrefs(
      { layoutMode: 'dual-h', activePaneId: null },
      PREVIEW_VIEWPORT_STORAGE.skybox,
    );
    const leftId = prefs.panes[0].id;
    const rightId = prefs.panes[1].id;
    const left = getPreviewActivePaneScissor({ ...prefs, activePaneId: leftId }, 400, 200);
    const right = getPreviewActivePaneScissor({ ...prefs, activePaneId: rightId }, 400, 200);
    expect(left).toBeTruthy();
    expect(right).toBeTruthy();
    expect(left.x).toBeLessThan(right.x);
    expect(left.width + right.width).toBeLessThanOrEqual(400);
    // Single layout fills the canvas.
    const singlePrefs = savePreviewViewportPrefs(
      { layoutMode: 'single' },
      PREVIEW_VIEWPORT_STORAGE.skybox,
    );
    const full = getPreviewActivePaneScissor(singlePrefs, 400, 200);
    expect(full.width).toBe(400);
    expect(full.height).toBe(200);
    expect(full.x).toBe(0);
    expect(full.y).toBe(0);
  });

  it('binds Level/classic preview nav to the active pane camera (controls.object)', () => {
    // Regression: multi-pane rebind used to leave attachPreviewLevelCamera on the
    // scene-setup camera while OrbitControls.object pointed at the pane camera.
    // All three hosts share one rig, so the binding rule lives in exactly one place.
    expect(read('editor/preview/previewCameraRig.js')).toContain(
      'controls.object?.isPerspectiveCamera ? controls.object : current',
    );
    for (const rel of [
      'editor/meshy/MeshyModelPreview.jsx',
      'editor/characters/DefaultPawnCylinderPreview.jsx',
      'editor/skybox/SkyboxPreviewCanvas.jsx',
    ]) {
      expect(read(rel), rel).toContain('createPreviewCameraRig');
      expect(read(rel), rel).not.toContain('createPreviewMultiViewportHost');
    }
  });

  describe('preview camera rig frame loop', () => {
    const makeRig = (storageKey) => {
      let live = savePreviewViewportPrefs({ layoutMode: 'single' }, storageKey);
      const listeners = new Map();
      const canvas = {
        addEventListener: (t, fn) => listeners.set(t, fn),
        removeEventListener: (t) => listeners.delete(t),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
        clientWidth: 400,
        clientHeight: 300,
      };
      const renderer = {
        autoClear: true,
        setSize() {},
        getScissorTest: () => false,
        setScissorTest() {},
        setViewport() {},
        setScissor() {},
        render: vi.fn(),
      };
      const target = { x: 0, y: 0, z: 0, fromArray(a) { [this.x, this.y, this.z] = a; }, set() {}, copy() {} };
      const setupCam = new PerspectiveCamera(45, 1, 0.1, 100);
      const controls = {
        object: setupCam,
        target,
        update: vi.fn(),
        enableDamping: false,
        mouseButtons: {},
        touches: {},
      };
      const rig = createPreviewCameraRig({
        canvas,
        renderer,
        controls,
        camera: setupCam,
        viewport: {
          getPrefs: () => live,
          setLivePrefs: (n) => { live = n; },
          persistPrefs: (n) => { live = n; },
        },
        getClassicOrbitWanted: () => true, // classic: no ViewHelper / DOM needed
      });
      const frame = () => {
        rig.update(1 / 60);
        rig.render({});
      };
      return { rig, frame, listeners, controls, renderer, setupCam };
    };

    it('follows the active pane camera and keeps input applied between frames', () => {
      const { rig, frame, controls, setupCam, renderer } = makeRig('bloodbound.editor.previewViewport.rig-a.v1');
      rig.resize(400, 300);
      frame();
      expect(controls.object).not.toBe(setupCam);
      expect(rig.camera).toBe(controls.object);
      expect(renderer.render).toHaveBeenCalledTimes(1);
      const y0 = rig.camera.position.y;
      for (let i = 0; i < 5; i += 1) {
        rig.camera.position.y += 1; // pointer-handler style move between frames
        frame();
      }
      expect(rig.camera.position.y).toBeCloseTo(y0 + 5, 6);
    });

    it('registers one pointerdown listener and removes it on dispose', () => {
      const { rig, listeners } = makeRig('bloodbound.editor.previewViewport.rig-b.v1');
      expect(listeners.has('pointerdown')).toBe(true);
      rig.dispose();
      expect(listeners.has('pointerdown')).toBe(false);
    });
  });

  it('rebind sets controls.object before bindPerspectiveCam', () => {
    const prefs = savePreviewViewportPrefs(
      { layoutMode: 'single' },
      'bloodbound.editor.previewViewport.nav-bind.v1',
    );
    let live = prefs;
    const setupCam = {
      isPerspectiveCamera: true,
      isOrthographicCamera: false,
      position: { set() {}, copy() {}, distanceTo: () => 1 },
      quaternion: { setFromEuler() {} },
      up: { set() {} },
      lookAt() {},
      updateMatrixWorld() {},
      updateProjectionMatrix() {},
      getWorldDirection() {},
    };
    const controls = {
      object: setupCam,
      target: { fromArray() {}, copy() {}, set() {}, x: 0, y: 0, z: 0 },
      update: vi.fn(),
      enableRotate: true,
      enablePan: true,
      enableZoom: true,
      enableDamping: false,
      screenSpacePanning: true,
      mouseButtons: {},
      minPolarAngle: 0,
      maxPolarAngle: Math.PI,
    };
    const seen = [];
    const host = createPreviewMultiViewportHost({
      getPrefs: () => live,
      setLivePrefs: (next) => { live = next; },
      persistPrefs: (next) => { live = next; },
      controls,
      getPreviewCam: () => null,
      setPreviewCam: () => {},
      bindPerspectiveCam: () => {
        seen.push(controls.object);
      },
      getClassicOrbitOn: () => false,
      setClassicOrbitOn: () => {},
      getClassicOrbitWanted: () => false,
    });
    host.setSize(400, 300);
    host.rebind();
    expect(seen.length).toBeGreaterThanOrEqual(1);
    expect(seen[0]).toBe(controls.object);
    expect(controls.object).not.toBe(setupCam);
    expect(controls.object.isPerspectiveCamera).toBe(true);
  });
});

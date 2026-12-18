import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PREVIEW_VIEWPORT_STORAGE,
  loadPreviewViewportPrefs,
  savePreviewViewportPrefs,
  syncPreviewPaneCameras,
} from '../editor/preview/previewMultiViewport.js';
import { createPreviewMultiViewportHost } from '../editor/preview/attachPreviewMultiViewport.js';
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

  it('binds Level/classic preview nav to the active pane camera (controls.object)', () => {
    // Regression: multi-pane rebind used to leave attachPreviewLevelCamera on the
    // scene-setup camera while OrbitControls.object pointed at the pane camera.
    expect(read('editor/meshy/MeshyModelPreview.jsx')).toContain(
      'controls.object?.isPerspectiveCamera ? controls.object : camera',
    );
    expect(read('editor/characters/DefaultPawnCylinderPreview.jsx')).toContain(
      'controls.object?.isPerspectiveCamera ? controls.object : camera',
    );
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

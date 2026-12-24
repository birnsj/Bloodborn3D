/**
 * Shared multi-pane host wiring for Characters / Animation / Skybox previews.
 * Keeps MeshyModelPreview / DefaultPawnCylinderPreview under the file-size budget.
 */

import {
  captureActivePreviewPanePose,
  getPreviewActiveCamera,
  getPreviewActivePaneScissor,
  renderPreviewMultiViewport,
  syncPreviewPaneCameras,
} from './previewMultiViewport.js';
import { paneIdAtPoint } from '../viewport/viewportPrefs.js';
import { configureOrbitForPane, resolvePointerInPanes } from '../viewport/viewportRuntimeBridge.js';

/**
 * @param {object} opts
 * @param {() => object|null|undefined} opts.getPrefs
 * @param {(next: object) => void} opts.setLivePrefs update pose bag without React
 * @param {(next: object) => void} opts.persistPrefs write through to React + storage
 * @param {import('three').OrbitControls} opts.controls
 * @param {() => object|null} opts.getPreviewCam
 * @param {(v: object|null) => void} opts.setPreviewCam
 * @param {(classic: boolean) => void} opts.bindPerspectiveCam
 * @param {() => boolean|null} opts.getClassicOrbitOn
 * @param {(v: boolean|null) => void} opts.setClassicOrbitOn
 * @param {() => boolean} opts.getClassicOrbitWanted
 * @param {import('three').Object3D|null} [opts.transform] TransformControls (optional)
 */
export function createPreviewMultiViewportHost(opts) {
  const cameraMap = new Map();
  let sizeW = 1;
  let sizeH = 1;
  let boundPaneKey = '';
  /** @type {import('three').Camera|null} */
  let camera = null;

  // A pose applied from prefs (Reset, camera-mode dropdown) must also move the orbit pivot,
  // otherwise the next capture would write the stale pivot straight back over it.
  const onPoseApplied = (paneId, pane, cam) => {
    if (cam === opts.controls.object && Array.isArray(pane.target)) {
      opts.controls.target.fromArray(pane.target);
    }
  };

  let syncedPrefs = null;
  let syncedW = 0;
  let syncedH = 0;

  const rebind = () => {
    const prefs = opts.getPrefs();
    if (!prefs) return camera;
    // Prefs are replaced, never mutated: same object + same size means nothing to sync.
    if (prefs !== syncedPrefs || sizeW !== syncedW || sizeH !== syncedH) {
      syncPreviewPaneCameras(cameraMap, prefs, sizeW, sizeH, onPoseApplied);
      syncedPrefs = prefs;
      syncedW = sizeW;
      syncedH = sizeH;
    }
    const pane = prefs.panes?.find((p) => p.id === prefs.activePaneId) || prefs.panes?.[0];
    const nextCam = getPreviewActiveCamera(cameraMap, prefs);
    if (!pane || !nextCam) return camera;
    const key = `${pane.id}:${pane.cameraMode}`;
    if (key === boundPaneKey && opts.controls.object === nextCam) {
      camera = nextCam;
      return camera;
    }
    if (opts.controls.object && boundPaneKey) {
      const flushed = captureActivePreviewPanePose(
        opts.getPrefs() || prefs,
        opts.controls.object,
        opts.controls.target,
      );
      opts.setLivePrefs(flushed);
    }
    boundPaneKey = key;
    camera = nextCam;
    opts.controls.object = nextCam;
    if (Array.isArray(pane.target)) opts.controls.target.fromArray(pane.target);
    if (nextCam.isPerspectiveCamera) {
      opts.bindPerspectiveCam(Boolean(opts.getClassicOrbitWanted()));
    } else {
      opts.getPreviewCam()?.dispose?.();
      opts.setPreviewCam({
        update: () => { opts.controls.update(); },
        renderOverlay: () => {},
        dispose: () => {},
      });
      opts.setClassicOrbitOn(null);
      configureOrbitForPane(opts.controls, pane);
    }
    if (opts.transform) {
      try { opts.transform.camera = nextCam; } catch { /* ignore */ }
    }
    opts.controls.update();
    return camera;
  };

  const setSize = (w, h) => {
    sizeW = Math.max(1, w);
    sizeH = Math.max(1, h);
  };

  const onPointerDown = (e, canvasEl) => {
    const prefs = opts.getPrefs();
    if (!prefs || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const id = paneIdAtPoint(prefs, sizeW, sizeH, e.clientX - rect.left, e.clientY - rect.top);
    if (!id || id === prefs.activePaneId) return;
    const flushed = captureActivePreviewPanePose(
      prefs,
      opts.controls.object,
      opts.controls.target,
    );
    const next = { ...flushed, activePaneId: id };
    opts.persistPrefs(next);
    rebind();
  };

  const render = (renderer, scene, draw = null) => {
    const prefs = opts.getPrefs();
    if (!prefs) return false;
    const live = captureActivePreviewPanePose(
      prefs,
      opts.controls.object,
      opts.controls.target,
    );
    opts.setLivePrefs(live);
    if (typeof draw === 'function') {
      draw(renderer, scene, camera);
      return true;
    }
    renderPreviewMultiViewport(
      renderer,
      scene,
      live,
      cameraMap,
      sizeW,
      sizeH,
    );
    return true;
  };

  const tickPerspectiveOrbit = () => {
    if (!opts.getPrefs()) return false;
    rebind();
    if (opts.controls.object?.isPerspectiveCamera
      && Boolean(opts.getClassicOrbitWanted()) !== opts.getClassicOrbitOn()) {
      opts.bindPerspectiveCam(Boolean(opts.getClassicOrbitWanted()));
    }
    return true;
  };

  /** Active pane scissor for ViewHelper corner placement (null when prefs are absent). */
  const getActivePaneScissor = () => {
    const prefs = opts.getPrefs();
    if (!prefs) return null;
    return getPreviewActivePaneScissor(prefs, sizeW, sizeH);
  };

  const getCamera = (paneId) => (
    (paneId && cameraMap.get(paneId)) || camera || getPreviewActiveCamera(cameraMap, opts.getPrefs())
  );

  /**
   * Pane-aware NDC + camera for Asset Viewer drops (same mapping as Level Viewport).
   * Optionally activates the pane under the cursor.
   */
  const pointerNorm = (e, canvasEl, { activate = true } = {}) => {
    const prefs = opts.getPrefs();
    if (!prefs || !canvasEl) {
      return { nx: 0, ny: 0, camera: null, paneId: null };
    }
    const rect = canvasEl.getBoundingClientRect();
    const hit = resolvePointerInPanes(prefs, sizeW, sizeH, e.clientX, e.clientY, rect);
    if (activate && hit.paneId && hit.paneId !== prefs.activePaneId) {
      const flushed = captureActivePreviewPanePose(
        prefs,
        opts.controls.object,
        opts.controls.target,
      );
      opts.persistPrefs({ ...flushed, activePaneId: hit.paneId });
      rebind();
    }
    return {
      ...hit,
      camera: getCamera(hit.paneId),
    };
  };

  return {
    get camera() { return camera; },
    getCamera,
    pointerNorm,
    setSize,
    rebind,
    onPointerDown,
    render,
    tickPerspectiveOrbit,
    getActivePaneScissor,
    get size() { return { width: sizeW, height: sizeH }; },
  };
}

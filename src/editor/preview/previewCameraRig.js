/**
 * Camera + multi-pane rig shared by the orbit previews (Meshy / Tripo Results, Characters,
 * Animation, Skybox). Before this module each host carried its own copy of:
 *   bindPreviewCam (Level-like vs classic orbit), the multi-viewport host construction,
 *   the resize/aspect branch, the pane pointer-down listener, the per-frame orbit rebind +
 *   update, and the render + ViewHelper overlay tail.
 *
 * The rig owns that wiring. Hosts keep their own scene, lights and loop; they call
 * `rig.resize(w, h)`, `rig.update(dt)`, `rig.render(scene)` and `rig.dispose()`, and read
 * `rig.camera` for whatever needs the live (active pane) camera.
 */

import { applyLiveEditorOrbitDamping } from '../editorSettingsPrefs.js';
import { createPreviewMultiViewportHost } from './attachPreviewMultiViewport.js';
import { attachPreviewLevelCamera, configurePreviewOrbitClassic } from './previewLevelCamera.js';

/**
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {import('three').WebGLRenderer} opts.renderer
 * @param {import('three/addons/controls/OrbitControls.js').OrbitControls} opts.controls
 * @param {import('three').PerspectiveCamera} opts.camera scene-setup camera (single layout)
 * @param {{ getPrefs: Function, setLivePrefs: Function, persistPrefs: Function }} opts.viewport
 *   `usePreviewMultiViewport().hostAccess`
 * @param {() => boolean} opts.getClassicOrbitWanted true = classic LMB orbit, false = Level-like
 * @param {() => boolean} [opts.isBlocked] ignore camera input while true (e.g. gizmo drag)
 * @param {() => number} [opts.getFlySpeed] WASD speed in scene units / sec (Level-like hosts)
 * @param {() => number} [opts.getFlyBoost] Shift multiplier for WASD
 * @param {object} [opts.transform] TransformControls to keep pointed at the active camera
 * @param {boolean} [opts.controlsOnly] drive OrbitControls directly (one `controls.update()` per
 *   frame) instead of through the preview-camera wrapper. Unused by current hosts; Level-like
 *   freelook/WASD need the preview-camera `update(dt)` path.
 */
export function createPreviewCameraRig({
  canvas,
  renderer,
  controls,
  camera,
  viewport,
  getClassicOrbitWanted,
  isBlocked,
  getFlySpeed,
  getFlyBoost,
  transform,
  controlsOnly = false,
}) {
  const applyHostDamping = () => {
    applyLiveEditorOrbitDamping(controls);
  };
  let current = camera;
  let previewCam = null;
  let classicOrbitOn = null;
  const classicWanted = () => Boolean(getClassicOrbitWanted());

  const bind = (classic) => {
    previewCam?.dispose?.();
    // A multi-pane rebind swaps controls.object to the active pane camera — follow that,
    // not the scene-setup camera, or Level-like freelook/WASD drive the wrong lens.
    const cam = controls.object?.isPerspectiveCamera ? controls.object : current;
    if (cam?.isPerspectiveCamera) current = cam;
    if (classic) {
      configurePreviewOrbitClassic(controls, { keepDamping: Boolean(controls.enableDamping) });
      previewCam = {
        update: () => { controls.update(); },
        renderOverlay: () => {},
        dispose: () => {},
      };
    } else {
      previewCam = attachPreviewLevelCamera({
        camera: cam,
        canvas,
        controls,
        renderer,
        isBlocked,
        getFlySpeed,
        getFlyBoost,
        // Multi-pane: pin the gizmo to the active pane; single layout falls back to full canvas.
        getOverlayScissor: () => host?.getActivePaneScissor?.() || null,
      });
    }
    classicOrbitOn = classic;
  };

  const host = createPreviewMultiViewportHost({
    getPrefs: viewport.getPrefs,
    setLivePrefs: viewport.setLivePrefs,
    persistPrefs: viewport.persistPrefs,
    controls,
    transform,
    getPreviewCam: () => previewCam,
    setPreviewCam: (v) => { previewCam = v; },
    bindPerspectiveCam: bind,
    getClassicOrbitOn: () => classicOrbitOn,
    setClassicOrbitOn: (v) => { classicOrbitOn = v; },
    getClassicOrbitWanted: classicWanted,
  });

  bind(classicWanted());
  applyHostDamping();

  const onPointerDown = (e) => host.onPointerDown(e, canvas);
  canvas.addEventListener('pointerdown', onPointerDown);

  const api = {
    /** Live camera: the active pane's in multi-pane prefs, otherwise the setup camera. */
    get camera() { return current; },

    /** Shared OrbitControls for this preview. */
    get controls() { return controls; },

    /** Multi-pane host (pointer NDC, per-pane cameras) for placement drops. */
    get host() { return host; },

    resize(width, height) {
      host.setSize(width, height);
      renderer.setSize(width, height, false);
      if (viewport.getPrefs()) {
        const next = host.rebind();
        if (next) current = next;
      } else if (current.isPerspectiveCamera) {
        current.aspect = width / Math.max(height, 1);
        current.updateProjectionMatrix();
      }
    },

    /** Per frame, before any code that reads `rig.camera`. */
    update(dt) {
      if (viewport.getPrefs()) {
        host.tickPerspectiveOrbit();
        if (host.camera) current = host.camera;
      } else if (classicWanted() !== classicOrbitOn) {
        bind(classicWanted());
      }
      if (!controlsOnly) previewCam?.update(dt);
      applyHostDamping();
      controls.update();
    },

    /**
     * Multi-pane scissor render (or single render) plus the ViewHelper overlay.
     * `draw(renderer, scene, camera)` replaces the default pass when a host needs
     * its own full-display draw, such as particle post-processing.
     */
    render(scene, draw = null) {
      if (!host.render(renderer, scene, draw)) {
        if (typeof draw === 'function') draw(renderer, scene, current);
        else renderer.render(scene, current);
      }
      previewCam?.renderOverlay();
    },

    dispose() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      LIVE_PREVIEW_RIGS.delete(api);
      previewCam?.dispose?.();
      previewCam = null;
    },
  };
  LIVE_PREVIEW_RIGS.add(api);
  return api;
}

/**
 * Live rigs, published read-only as `window.__bbPreviewRigs` (same idea as
 * `window.__bloodboundViewport`) so browser smokes can check that a preview initialised,
 * that a moved camera stays moved, and that leaving a workspace disposes its rig.
 */
const LIVE_PREVIEW_RIGS = new Set();
if (typeof window !== 'undefined') window.__bbPreviewRigs = LIVE_PREVIEW_RIGS;

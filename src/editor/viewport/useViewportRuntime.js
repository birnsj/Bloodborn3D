import { useEffect, useRef } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three';
import { saveViewportPrefs } from './viewportPrefs.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { applyEditorViewportLook, buildViewportPanes, capturePanePoses, syncActivePaneCamera } from './viewportRuntimeBridge.js';
import { createFlyCameraController } from './flyCameraController.js';
import { applyViewportShellSize } from './applyViewportShellSize.js';

// Mount-once: attaches the runtime to the canvas, binds OrbitControls, fly / look input, sizing and
// the per-frame scissor-pane build. Moved out of Viewport.jsx.
//
// exhaustive-deps is off for this file (.oxlintrc.json). Reviewed on purpose: the refs passed in are stable,
// the cleanup reads them so it saves the *latest* prefs and pose, and the editor settings are read through
// editorSettingsRef so a settings change does not tear down the runtime. The one value that was read stale
// (the UI scale, see uiScaleRef) is fixed.
export function useViewportRuntime({
  attachCanvas,
  layout,
  viewportStorageKey,
  setShellSize,
  setMarqueeScreen,
  shellRef,
  canvasRef,
  orbitRef,
  dragRef,
  viewportPrefsRef,
  shellSizeRef,
  persistTimerRef,
  flyKeysRef,
  flyModeRef,
  ctrlOrbitHeldRef,
  rmbLookHeldRef,
  rmbGestureRef,
  dualElevateRef,
  openViewportContextMenuRef,
  lookRef,
  editorSettingsRef,
  setViewportPrefsRef,
}) {
  const uiScaleRef = useRef(layout.uiScale);
  useEffect(() => {
    uiScaleRef.current = layout.uiScale;
  }, [layout.uiScale]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const shell = shellRef.current;
    if (!canvas || !shell) return undefined;

    const runtime = attachCanvas(canvas);
    // Seed pane cameras from persisted prefs, then bind OrbitControls to active pane.
    {
      const vp = viewportPrefsRef.current;
      for (const pane of vp.panes) {
        runtime.sceneView.ensurePaneCamera(pane.id, pane.cameraMode, pane);
      }
    }
    const camera = syncActivePaneCamera(runtime.sceneView, viewportPrefsRef.current)
      || runtime.sceneView.camera;
    const controls = new OrbitControls(camera, canvas);
    {
      const prefs = editorSettingsRef.current;
      // Invert vertical orbit by flipping phi deltas when the setting is on.
      const baseRotateUp = controls._rotateUp.bind(controls);
      controls._rotateUp = (angle) => {
        const invert = editorSettingsRef.current?.cameraInvertY;
        baseRotateUp(invert ? -angle : angle);
      };
      applyEditorViewportLook(runtime, prefs);
      runtime.setPlayLookOptions?.({
        sensitivityMul: prefs?.playLookSensitivity ?? 1,
        invertY: Boolean(prefs?.cameraInvertY),
      });
    }
    {
      const active = viewportPrefsRef.current.panes.find(
        (p) => p.id === viewportPrefsRef.current.activePaneId,
      );
      if (active?.target) controls.target.set(...active.target);
      else controls.target.set(0, 1.5, 0);
      syncActivePaneCamera(runtime.sceneView, viewportPrefsRef.current, controls, {
        settings: editorSettingsRef.current,
      });
    }
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.update();
    orbitRef.current = controls;
    flyModeRef.current = false;

    const fly = createFlyCameraController({
      runtime,
      controls,
      canvas,
      shell,
      flyKeysRef,
      flyModeRef,
      lookRef,
      ctrlOrbitHeldRef,
      rmbLookHeldRef,
      rmbGestureRef,
      dualElevateRef,
      dragRef,
      viewportPrefsRef,
      shellSizeRef,
      editorSettingsRef,
      setViewportPrefsRef,
      openViewportContextMenuRef,
      setMarqueeScreen,
    });
    const {
      onFlyKeyDown,
      onFlyKeyUp,
      onFlyBlur,
      onFlyVisibility,
      onLookPointerDown,
      onLookPointerMove,
      onLookPointerUp,
      onContextMenu,
    } = fly;

    const applySize = () => {
      // Layout CSS px (pre-transform). Pixel ratio is boosted by UI scale so the
      // WebGL buffer matches the on-screen size after EditorShell's CSS scale.
      // Use runtime.mode so an external Play popup does not letterbox the editor.
      const width = shell.clientWidth;
      const height = shell.clientHeight;
      // Read live: this effect runs once, so `layout` here would be the value from mount and a resize
      // after a UI-scale change would size the view with the old scale.
      const uiScale = viewScaleFactor(uiScaleRef.current);
      if (width > 0 && height > 0) {
        const sized = applyViewportShellSize({
          runtime,
          canvas,
          shellWidth: width,
          shellHeight: height,
          uiScale,
          mode: runtime.mode,
          editorSettings: editorSettingsRef.current || {},
          viewportPrefs: viewportPrefsRef.current,
        });
        shellSizeRef.current = { width: sized.width, height: sized.height };
        setShellSize({ width: sized.width, height: sized.height });
      }
    };
    applySize();
    const ro = new ResizeObserver(() => applySize());
    ro.observe(shell);
    const sizeRaf = requestAnimationFrame(applySize);

    window.addEventListener('keydown', onFlyKeyDown);
    window.addEventListener('keyup', onFlyKeyUp);
    window.addEventListener('blur', onFlyBlur);
    document.addEventListener('visibilitychange', onFlyVisibility);
    canvas.addEventListener('pointerdown', onLookPointerDown);
    window.addEventListener('pointermove', onLookPointerMove);
    window.addEventListener('pointerup', onLookPointerUp);
    window.addEventListener('pointercancel', onLookPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);

    // ~4.5 m/s feel in editor units (100 eu = 1 m); Shift boosts. Speeds come from settings.
    // Run on the runtime frame *before* render so WASD move is not one frame behind look.
    // Rebuild scissor panes only when layout size/prefs change — not every fly tick (GC hitch).
    let paneCacheKey = '';
    runtime.setBeforeFrame((dt) => {
      if (runtime.mode === 'edit' && orbitRef.current) {
        fly.stepCamera(dt);

        const { width, height } = shellSizeRef.current;
        const prefs = viewportPrefsRef.current;
        const key = `${width}x${height}:${prefs.layoutMode}:${prefs.activePaneId}:${prefs.panes.map((p) => `${p.id}:${p.cameraMode}:${p.displayMode}`).join('|')}`;
        if (key !== paneCacheKey) {
          paneCacheKey = key;
          runtime.setViewportPanes(
            buildViewportPanes(prefs, width, height, runtime.sceneView),
          );
        }
        // ViewHelper axis clicks orbit around the same focus as OrbitControls.
        if (controls?.target) {
          runtime.sceneView.setViewHelperCenter?.(controls.target);
        }
      } else {
        paneCacheKey = '';
        runtime.setViewportPanes(null);
      }
    });

    return () => {
      runtime.setBeforeFrame(null);
      cancelAnimationFrame(sizeRaf);
      ro.disconnect();
      window.removeEventListener('keydown', onFlyKeyDown);
      window.removeEventListener('keyup', onFlyKeyUp);
      window.removeEventListener('blur', onFlyBlur);
      document.removeEventListener('visibilitychange', onFlyVisibility);
      canvas.removeEventListener('pointerdown', onLookPointerDown);
      window.removeEventListener('pointermove', onLookPointerMove);
      window.removeEventListener('pointerup', onLookPointerUp);
      window.removeEventListener('pointercancel', onLookPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      saveViewportPrefs(capturePanePoses(
        viewportPrefsRef.current,
        runtime.sceneView,
        controls.target,
      ), viewportStorageKey);
      controls.dispose();
      runtime.dispose();
      orbitRef.current = null;
      flyKeysRef.current.clear();
      flyModeRef.current = false;
      lookRef.current.active = false;
    };
  }, [attachCanvas, viewportStorageKey]);
}

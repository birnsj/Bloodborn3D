/**
 * Characters Controllers camera-view blit (shared WebGLRenderer → 2D canvas).
 */

import * as THREE from 'three';
import { normalizeWorldPlay } from '../../core/worldPlay.js';
import { toMeters } from '../../core/units.js';
import { createDefaultPlayerPawnHierarchy } from '../../characters/playerPawnHierarchy.js';
import { resolvePawnPreviewCameraPose } from '../../runtime/play/pawnHierarchyPreview.js';

/**
 * @param {object} opts
 * @param {THREE.WebGLRenderer} opts.renderer
 * @param {THREE.Scene} opts.scene
 * @param {() => object|null} opts.getPreview
 * @param {() => object|null} opts.getHierarchyPawn
 * @param {() => object} opts.getPlay
 * @param {(id: string) => THREE.Object3D|null} opts.findNodeObject
 * @param {() => THREE.Object3D[]} opts.getHideWhileRender
 */
export function setupCameraViewBlit({
  renderer,
  scene,
  getPreview,
  getHierarchyPawn,
  getPlay,
  findNodeObject,
  getHideWhileRender,
}) {
  let cameraViewCanvas = null;
  let cameraViewTarget = null;
  let cameraViewPixelBuf = null;
  const viewPersp = new THREE.PerspectiveCamera(60, 16 / 10, 0.05, 200);
  const viewOrtho = new THREE.OrthographicCamera(-2, 2, 1.25, -1.25, 0.05, 200);
  const viewScale = new THREE.Vector3();
  const viewFocus = new THREE.Vector3();

  const disposeTarget = () => {
    cameraViewTarget?.dispose?.();
    cameraViewTarget = null;
    cameraViewPixelBuf = null;
  };

  const ensureTarget = (w, h) => {
    if (cameraViewTarget && cameraViewTarget.width === w && cameraViewTarget.height === h) {
      return;
    }
    disposeTarget();
    cameraViewTarget = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
    });
    cameraViewPixelBuf = new Uint8Array(w * h * 4);
  };

  const blitToCanvas = (canvas, w, h) => {
    if (!cameraViewTarget || !cameraViewPixelBuf) return;
    renderer.readRenderTargetPixels(cameraViewTarget, 0, 0, w, h, cameraViewPixelBuf);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y += 1) {
      const src = (h - 1 - y) * w * 4;
      const dst = y * w * 4;
      image.data.set(cameraViewPixelBuf.subarray(src, src + w * 4), dst);
    }
    ctx.putImageData(image, 0, 0);
  };

  return {
    setCanvas(targetCanvas) {
      cameraViewCanvas = targetCanvas || null;
      if (!cameraViewCanvas) disposeTarget();
    },
    render() {
      const preview = getPreview?.();
      if (!cameraViewCanvas || !preview?.group) return;
      const camNode = findNodeObject('camera');
      if (!camNode) return;
      const playSettings = normalizeWorldPlay(getPlay?.() || {});
      const mode = playSettings.controller || 'firstPerson';
      const w = Math.max(1, Math.round(cameraViewCanvas.clientWidth || cameraViewCanvas.width || 320));
      const h = Math.max(1, Math.round(cameraViewCanvas.clientHeight || cameraViewCanvas.height || 200));
      ensureTarget(w, h);

      let viewCam = viewPersp;
      if (mode === 'isometric' && playSettings.isometric?.orthographic !== false) {
        const half = Math.max(0.5, toMeters(playSettings.isometric.orthoSize || 800) * 0.5);
        const aspect = w / h;
        viewOrtho.left = -half * aspect;
        viewOrtho.right = half * aspect;
        viewOrtho.top = half;
        viewOrtho.bottom = -half;
        viewOrtho.updateProjectionMatrix();
        viewCam = viewOrtho;
      } else {
        const fov = mode === 'thirdPerson'
          ? (playSettings.thirdPerson?.fov || 60)
          : (playSettings.firstPerson?.fov || 60);
        viewPersp.fov = fov;
        viewPersp.aspect = w / h;
        viewPersp.updateProjectionMatrix();
        viewCam = viewPersp;
      }

      camNode.updateMatrixWorld(true);
      camNode.matrixWorld.decompose(viewCam.position, viewCam.quaternion, viewScale);
      viewCam.scale.set(1, 1, 1);
      const pose = resolvePawnPreviewCameraPose(
        getHierarchyPawn?.() || createDefaultPlayerPawnHierarchy(),
        getPlay?.(),
      );
      if (pose?.lookAtLocal) {
        viewFocus.set(pose.lookAtLocal.x, pose.lookAtLocal.y, pose.lookAtLocal.z);
        const root = findNodeObject('root') || preview.group;
        root.localToWorld(viewFocus);
        viewCam.up.set(0, 1, 0);
        viewCam.lookAt(viewFocus);
      }
      viewCam.updateMatrixWorld(true);

      const hidden = [];
      const hide = (obj) => {
        if (!obj) return;
        hidden.push({ obj, visible: obj.visible });
        obj.visible = false;
      };
      for (const obj of getHideWhileRender?.() || []) hide(obj);
      preview.group.traverse((obj) => {
        if (
          obj.name === 'CameraFrustum'
          || obj.name === 'BoomMarker'
          || obj.name === 'HierarchyLinks'
          || obj.name === 'RootAxes'
        ) {
          hide(obj);
        }
      });

      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(cameraViewTarget);
      renderer.clear();
      renderer.render(scene, viewCam);
      renderer.setRenderTarget(prevTarget);
      blitToCanvas(cameraViewCanvas, w, h);

      for (let i = 0; i < hidden.length; i += 1) {
        hidden[i].obj.visible = hidden[i].visible;
      }
    },
    dispose() {
      cameraViewCanvas = null;
      disposeTarget();
    },
  };
}

/**
 * Ragdoll Editor viewport blit: angle presets + orbit/zoom + shade modes.
 * Reuses the main WebGLRenderer (same pattern as Camera view).
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const RAGDOLL_EDITOR_VIEW_ANGLES = Object.freeze([
  Object.freeze({ id: 'front', label: 'Front' }),
  Object.freeze({ id: 'side', label: 'Side' }),
  Object.freeze({ id: 'back', label: 'Back' }),
  Object.freeze({ id: 'top', label: 'Top' }),
]);

/** Shade modes for the editor viewport (dropdown). */
export const RAGDOLL_EDITOR_SHADE_MODES = Object.freeze([
  Object.freeze({ id: 'textured', label: 'Textured' }),
  Object.freeze({ id: 'untextured', label: 'Untextured' }),
  Object.freeze({ id: 'wireframe', label: 'Wireframe' }),
  Object.freeze({ id: 'capsules', label: 'Capsules only' }),
]);

const DEFAULT_ANGLE = 'front';
const DEFAULT_SHADE = 'textured';
const EDITOR_CLEAR = new THREE.Color(0x0c1016);

/** Names hidden or toggled during the Ragdoll Editor blit. */
const SKY_NAMES = new Set(['PreviewSkyRig.Sky']);
const FLOOR_NAMES = new Set(['PreviewSkyRig.Ground', 'PreviewGrid']);
const COLLISION_FLOOR_NAME = 'bbRagdollColFloor';

/**
 * @param {string} angleId
 * @param {THREE.Box3} box
 * @param {THREE.PerspectiveCamera} camera
 * @param {number} aspect
 * @param {THREE.Vector3} [outTarget]
 */
export function applyRagdollEditorViewAngle(angleId, box, camera, aspect = 1, outTarget = null) {
  const id = RAGDOLL_EDITOR_VIEW_ANGLES.some((a) => a.id === angleId) ? angleId : DEFAULT_ANGLE;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const span = Math.max(size.x, size.y, size.z, 0.35);
  const dist = span * 2.4;
  camera.near = 0.05;
  camera.far = Math.max(40, dist * 6);
  camera.fov = 40;
  camera.aspect = Math.max(0.2, aspect);
  camera.up.set(0, 1, 0);

  if (id === 'side') {
    camera.position.set(center.x + dist, center.y, center.z);
  } else if (id === 'back') {
    camera.position.set(center.x, center.y, center.z + dist);
  } else if (id === 'top') {
    camera.position.set(center.x, center.y + dist, center.z);
    camera.up.set(0, 0, -1);
  } else {
    camera.position.set(center.x, center.y, center.z - dist);
  }
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  if (outTarget) outTarget.copy(center);
  return id;
}

/**
 * Temporarily apply shade mode to a character mesh; returns restore() .
 * @param {THREE.Object3D|null} root
 * @param {string} shadeId
 */
export function beginRagdollEditorShade(root, shadeId) {
  const mode = RAGDOLL_EDITOR_SHADE_MODES.some((m) => m.id === shadeId) ? shadeId : DEFAULT_SHADE;
  const visibility = [];
  const mats = [];
  if (!root) {
    return {
      mode,
      restore() {},
    };
  }
  if (mode === 'capsules') {
    root.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      visibility.push({ obj, visible: obj.visible });
      obj.visible = false;
    });
    return {
      mode,
      restore() {
        for (const row of visibility) row.obj.visible = row.visible;
      },
    };
  }
  root.traverse((obj) => {
    if (!obj.isMesh && !obj.isSkinnedMesh) return;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      if (!mat) continue;
      mats.push({
        mat,
        wireframe: Boolean(mat.wireframe),
        map: mat.map ?? null,
        color: mat.color ? mat.color.clone() : null,
      });
      if (mode === 'wireframe') {
        mat.wireframe = true;
      } else if (mode === 'untextured') {
        mat.wireframe = false;
        if ('map' in mat) mat.map = null;
        if (mat.color) mat.color.setHex(0xb0b8c4);
        mat.needsUpdate = true;
      } else {
        mat.wireframe = false;
      }
    }
  });
  return {
    mode,
    restore() {
      for (const row of mats) {
        row.mat.wireframe = row.wireframe;
        if ('map' in row.mat) row.mat.map = row.map;
        if (row.color && row.mat.color) row.mat.color.copy(row.color);
        row.mat.needsUpdate = true;
      }
    },
  };
}

/**
 * Create a blit controller bound to a shared WebGLRenderer.
 * @param {{ renderer: THREE.WebGLRenderer }} opts
 */
export function createRagdollEditorOrthoBlit({ renderer }) {
  let canvas = null;
  let angleId = DEFAULT_ANGLE;
  let shadeId = DEFAULT_SHADE;
  let showFloor = true;
  let angleDirty = true;
  let framed = false;
  let target = null;
  let pixelBuf = null;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
  const box = new THREE.Box3();
  const lookTarget = new THREE.Vector3();
  /** @type {OrbitControls|null} */
  let controls = null;

  const disposeTarget = () => {
    target?.dispose?.();
    target = null;
    pixelBuf = null;
  };

  const ensureTarget = (w, h) => {
    if (target && target.width === w && target.height === h) return;
    disposeTarget();
    target = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
    });
    pixelBuf = new Uint8Array(w * h * 4);
  };

  const blit = (w, h) => {
    if (!canvas || !target || !pixelBuf) return;
    renderer.readRenderTargetPixels(target, 0, 0, w, h, pixelBuf);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y += 1) {
      const src = (h - 1 - y) * w * 4;
      const dst = y * w * 4;
      image.data.set(pixelBuf.subarray(src, src + w * 4), dst);
    }
    ctx.putImageData(image, 0, 0);
  };

  const disposeControls = () => {
    controls?.dispose?.();
    controls = null;
  };

  const bindControls = () => {
    disposeControls();
    if (!canvas) return;
    controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.zoomSpeed = 1.1;
    controls.rotateSpeed = 0.85;
    controls.screenSpacePanning = true;
    controls.minDistance = 0.35;
    controls.maxDistance = 40;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    // Stop the float window from seeing drag starts on the canvas.
    const stop = (event) => { event.stopPropagation(); };
    canvas.addEventListener('pointerdown', stop);
    controls._bbStopProp = stop;
  };

  return {
    setCanvas(next) {
      if (controls?._bbStopProp && canvas) {
        canvas.removeEventListener('pointerdown', controls._bbStopProp);
      }
      canvas = next || null;
      disposeControls();
      if (!canvas) {
        disposeTarget();
        framed = false;
        angleDirty = true;
        return;
      }
      bindControls();
      angleDirty = true;
      framed = false;
    },
    setAngle(id) {
      angleId = RAGDOLL_EDITOR_VIEW_ANGLES.some((a) => a.id === id) ? id : DEFAULT_ANGLE;
      angleDirty = true;
      return angleId;
    },
    getAngle() {
      return angleId;
    },
    setShade(id) {
      shadeId = RAGDOLL_EDITOR_SHADE_MODES.some((m) => m.id === id) ? id : DEFAULT_SHADE;
      return shadeId;
    },
    getShade() {
      return shadeId;
    },
    setShowFloor(on) {
      showFloor = on !== false;
      return showFloor;
    },
    getShowFloor() {
      return showFloor;
    },
    /**
     * @param {object} opts
     * @param {THREE.Scene} opts.scene
     * @param {THREE.Object3D|null} opts.focusRoot — framing bounds (helpers or mesh)
     * @param {THREE.Object3D|null} [opts.characterMesh]
     * @param {Array<THREE.Object3D|null|undefined>} [opts.hideWhileRender]
     */
    render({ scene, focusRoot, characterMesh = null, hideWhileRender = [] }) {
      if (!canvas || !scene || !focusRoot) return false;
      const w = Math.max(1, Math.round(canvas.clientWidth || canvas.width || 280));
      const h = Math.max(1, Math.round(canvas.clientHeight || canvas.height || 200));
      ensureTarget(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();

      box.setFromObject(focusRoot);
      if (box.isEmpty() && characterMesh) box.setFromObject(characterMesh);
      if (box.isEmpty()) {
        box.setFromCenterAndSize(new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(0.6, 1.8, 0.6));
      }

      if (angleDirty || !framed) {
        applyRagdollEditorViewAngle(angleId, box, camera, w / Math.max(1, h), lookTarget);
        if (controls) {
          controls.target.copy(lookTarget);
          controls.update();
        }
        angleDirty = false;
        framed = true;
      } else if (controls) {
        controls.update();
      }

      const hidden = [];
      const hide = (obj) => {
        if (!obj) return;
        hidden.push({ obj, visible: obj.visible });
        obj.visible = false;
      };
      for (const obj of hideWhileRender) hide(obj);

      // No skybox in the editor view — solid clear + hide procedural sky mesh.
      const prevBg = scene.background;
      const prevEnv = scene.environment;
      const prevBgIntensity = scene.backgroundIntensity;
      const prevEnvIntensity = scene.environmentIntensity;
      scene.background = EDITOR_CLEAR;
      scene.environment = null;

      scene.traverse((obj) => {
        if (!obj.name) return;
        if (SKY_NAMES.has(obj.name)) {
          hide(obj);
          return;
        }
        // Never show the white/grey ragdoll collision floor slab in this view.
        if (obj.name === COLLISION_FLOOR_NAME) {
          hide(obj);
          return;
        }
        if (FLOOR_NAMES.has(obj.name) && !showFloor) {
          hide(obj);
        }
      });

      const shade = beginRagdollEditorShade(characterMesh, shadeId);

      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(prev);
      blit(w, h);

      shade.restore();
      scene.background = prevBg;
      scene.environment = prevEnv;
      scene.backgroundIntensity = prevBgIntensity;
      scene.environmentIntensity = prevEnvIntensity;
      for (const row of hidden) row.obj.visible = row.visible;
      return true;
    },
    dispose() {
      if (controls?._bbStopProp && canvas) {
        canvas.removeEventListener('pointerdown', controls._bbStopProp);
      }
      disposeControls();
      canvas = null;
      disposeTarget();
    },
  };
}

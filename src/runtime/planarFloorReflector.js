/**
 * Planar floor reflections for Reflective + low-roughness meshes.
 * Uses Three Reflector with a transparent blend so the authored floor material
 * stays visible underneath. Runs in the normal scene pass — no post-processing.
 */

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** Same gate as SSR Max Roughness default — wet / chrome floors only. */
export const PLANAR_FLOOR_MAX_ROUGHNESS = 0.45;

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

/** Nested RT guard (same idea as Environment mirrors/water). */
let planarPassDepth = 0;

/**
 * Same chrome Game View (G) hides — must not appear in floor reflections.
 * @param {THREE.Object3D} obj
 * @returns {boolean}
 */
export function isPlanarReflectionEditorChrome(obj) {
  if (!obj) return false;
  if (obj.userData?.editorOnly) return true;
  if (obj.userData?.viewportEdgesOverlay) return true;
  if (obj.userData?.placementIgnore) return true;
  if (obj.isGridHelper || obj.type === 'GridHelper') return true;
  if (obj.isBox3Helper || obj.type === 'Box3Helper') return true;
  if (obj.name === 'BrushGizmo') return true;
  return false;
}

const BlendedFloorReflectorShader = {
  name: 'BlendedFloorReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    opacity: { value: 0.5 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix;
    varying vec4 vUv;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float opacity;
    varying vec4 vUv;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>
      vec4 refl = texture2DProj( tDiffuse, vUv );
      // Premultiplied-style tint; alpha lets the floor albedo show through.
      gl_FragColor = vec4( refl.rgb * color, opacity );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/**
 * Largest flat XZ footprint among Reflective meshes under max roughness.
 * @param {THREE.Scene|THREE.Object3D|null} root
 * @param {number} [maxRoughness]
 * @returns {THREE.Mesh|null}
 */
export function pickPlanarFloorMesh(root, maxRoughness = PLANAR_FLOOR_MAX_ROUGHNESS) {
  if (!root) return null;
  let best = null;
  let bestArea = 0;
  root.traverse((obj) => {
    if (!obj?.isMesh || obj.userData?.bbPlanarFloorReflector) return;
    if (obj.userData?.editorOnly || obj.userData?.pickable === false) return;
    if (obj.visible === false) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let ok = false;
    let rough = 1;
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.userData?.bbReflective !== true) continue;
      const r = Number(mat.roughness);
      rough = Number.isFinite(r) ? r : 1;
      if (rough > maxRoughness) continue;
      ok = true;
      break;
    }
    if (!ok) return;
    _box.setFromObject(obj);
    if (_box.isEmpty()) return;
    _box.getSize(_size);
    const area = _size.x * _size.z;
    if (area <= bestArea) return;
    // Flat slab: height small vs footprint.
    if (_size.y > Math.max(_size.x, _size.z) * 0.5) return;
    best = obj;
    bestArea = area;
  });
  return best;
}

/**
 * Mix strength from roughness / metalness — wetter / more metal reads stronger.
 * @param {THREE.Material|THREE.Material[]|null} material
 * @returns {number}
 */
export function planarFloorMixOpacity(material) {
  const mat = Array.isArray(material) ? material[0] : material;
  const rough = Number.isFinite(mat?.roughness) ? mat.roughness : 0.5;
  const metal = Number.isFinite(mat?.metalness) ? mat.metalness : 0;
  return THREE.MathUtils.clamp((1 - rough) * (0.4 + metal * 0.35), 0.22, 0.65);
}

function wrapPlanarPass(reflector) {
  if (!reflector?.onBeforeRender) return;
  const prior = reflector.onBeforeRender.bind(reflector);
  reflector.onBeforeRender = function wrappedPlanarPass(renderer, scene, camera) {
    if (planarPassDepth > 0) return;
    if (camera?.isOrthographicCamera) return;
    planarPassDepth += 1;
    const hidden = [];
    scene.traverse((obj) => {
      if (obj === reflector) return;
      if (!obj.visible) return;
      const nest = obj.isReflector || obj.isRefractor || obj.isWater;
      if (nest || isPlanarReflectionEditorChrome(obj)) {
        hidden.push(obj);
        obj.visible = false;
      }
    });
    try {
      prior(renderer, scene, camera);
    } finally {
      for (const obj of hidden) obj.visible = true;
      planarPassDepth -= 1;
    }
  };
}

/**
 * Owns one blended Reflector aligned to the largest Reflective floor mesh.
 */
export class PlanarFloorReflectorManager {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.reflector = null;
    this._sourceMesh = null;
    this._rtSize = 0;
  }

  /**
   * @param {THREE.WebGLRenderer|null} renderer
   * @param {{ maxRoughness?: number }} [options]
   */
  sync(renderer, options = {}) {
    const maxRoughness = Number.isFinite(options.maxRoughness)
      ? options.maxRoughness
      : PLANAR_FLOOR_MAX_ROUGHNESS;
    const source = pickPlanarFloorMesh(this.scene, maxRoughness);
    if (!source || !renderer) {
      this.dispose();
      return;
    }

    _box.setFromObject(source);
    if (_box.isEmpty()) {
      this.dispose();
      return;
    }
    _box.getSize(_size);
    _box.getCenter(_center);
    const planeW = Math.max(0.05, _size.x);
    const planeD = Math.max(0.05, _size.z);
    const topY = _box.max.y + 0.003;

    const drawing = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = THREE.MathUtils.clamp(
      Math.floor(Math.max(drawing.x, drawing.y) * 0.5),
      256,
      1024,
    );

    const needNew = !this.reflector
      || this._sourceMesh !== source
      || this._rtSize !== rt;

    if (this._sourceMesh && this._sourceMesh !== source) {
      delete this._sourceMesh.userData.bbHasPlanarFloorReflector;
    }

    if (needNew) {
      this._disposeReflectorOnly();
      const geo = new THREE.PlaneGeometry(1, 1);
      const reflector = new Reflector(geo, {
        clipBias: 0.003,
        textureWidth: rt,
        textureHeight: rt,
        color: 0xffffff,
        multisample: 0,
        shader: BlendedFloorReflectorShader,
      });
      reflector.material.transparent = true;
      reflector.material.depthWrite = false;
      reflector.material.uniforms.opacity.value = planarFloorMixOpacity(source.material);
      reflector.rotation.x = -Math.PI / 2;
      reflector.userData.bbPlanarFloorReflector = true;
      reflector.userData.bbEnvPerspectiveMesh = reflector;
      reflector.userData.pickable = false;
      reflector.name = 'bbPlanarFloorReflector';
      wrapPlanarPass(reflector);
      this.scene.add(reflector);
      this.reflector = reflector;
      this._sourceMesh = source;
      this._rtSize = rt;
    }

    const reflector = this.reflector;
    const mat = Array.isArray(source.material) ? source.material[0] : source.material;
    if (mat?.color && reflector.material.uniforms.color.value?.isColor) {
      reflector.material.uniforms.color.value.copy(mat.color);
    }
    reflector.material.uniforms.opacity.value = planarFloorMixOpacity(source.material);
    reflector.scale.set(planeW, planeD, 1);
    reflector.position.set(_center.x, topY, _center.z);
    reflector.updateMatrixWorld(true);
    source.userData.bbHasPlanarFloorReflector = true;
    this._sourceMesh = source;
  }

  _disposeReflectorOnly() {
    const reflector = this.reflector;
    if (!reflector) return;
    if (reflector.parent) reflector.parent.remove(reflector);
    reflector.geometry?.dispose?.();
    reflector.material?.dispose?.();
    reflector.dispose?.();
    this.reflector = null;
    this._rtSize = 0;
  }

  dispose() {
    if (this._sourceMesh) {
      delete this._sourceMesh.userData.bbHasPlanarFloorReflector;
      this._sourceMesh = null;
    }
    this._disposeReflectorOnly();
  }
}

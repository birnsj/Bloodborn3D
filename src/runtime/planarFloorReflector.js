/**
 * Planar reflections for Reflective + low-roughness slab meshes at any angle
 * (floors, walls, ceilings, ramps). Transparent Reflector blend keeps albedo.
 * Runs in the normal scene pass — no post-processing.
 */

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** Same gate as SSR Max Roughness default. */
export const PLANAR_FLOOR_MAX_ROUGHNESS = 0.45;

/** Cap scene re-renders — each surface owns one Reflector RT. */
export const MAX_PLANAR_REFLECTORS = 6;

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _localCenter = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _worldNormal = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

/** Nested RT guard (same idea as Environment mirrors/water). */
let planarPassDepth = 0;

/**
 * Same chrome Game View (G) hides — must not appear in planar reflections.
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
      gl_FragColor = vec4( refl.rgb * color, opacity );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/**
 * First Reflective material on a mesh (face overrides may not be index 0).
 * @param {THREE.Mesh} mesh
 * @returns {THREE.Material|null}
 */
export function pickReflectiveMaterial(mesh) {
  const mats = Array.isArray(mesh?.material) ? mesh.material : [mesh?.material];
  for (const mat of mats) {
    if (mat?.userData?.bbReflective === true) return mat;
  }
  return null;
}

/**
 * Planar reflections key off Reflective. Roughness only scales mix strength.
 * (PBR assets often keep roughness=1 and put variation in roughnessMap — an SSR-style
 * maxRoughness gate would skip Reflective walls like the test-room paneling.)
 * @param {THREE.Mesh} mesh
 * @param {number} [maxRoughness] ignored when non-finite; kept for call-site compat
 * @returns {boolean}
 */
function meshPassesReflectiveGate(mesh, maxRoughness = Infinity) {
  const mat = pickReflectiveMaterial(mesh);
  if (!mat) return false;
  if (!Number.isFinite(maxRoughness)) return true;
  // Optional soft gate: roughnessMap means scalar is often 1.0 ("use the map").
  if (mat.roughnessMap) return true;
  const r = Number(mat.roughness);
  const rough = Number.isFinite(r) ? r : 1;
  return rough <= maxRoughness;
}

/**
 * Describe a slab mesh (thin in one local axis) for a planar Reflector.
 * Works for floors, walls, ceilings, and rotated ramps via the mesh world matrix.
 * @param {THREE.Mesh} mesh
 * @param {THREE.Camera|null} [camera]
 * @returns {{ mesh: THREE.Mesh, area: number, planeW: number, planeH: number, position: THREE.Vector3, quaternion: THREE.Quaternion }|null}
 */
export function describePlanarReflectiveSlab(mesh, camera = null) {
  if (!mesh?.isMesh || !mesh.geometry) return null;
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb || bb.isEmpty()) return null;

  bb.getSize(_size);
  const sx = _size.x;
  const sy = _size.y;
  const sz = _size.z;
  const dims = [
    { axis: 0, thin: sx, u: 1, v: 2, uSize: sy, vSize: sz },
    { axis: 1, thin: sy, u: 0, v: 2, uSize: sx, vSize: sz },
    { axis: 2, thin: sz, u: 0, v: 1, uSize: sx, vSize: sy },
  ];
  dims.sort((a, b) => a.thin - b.thin);
  const thin = dims[0];
  const major = Math.max(thin.uSize, thin.vSize);
  // Not a slab if thickness is large vs the face.
  if (thin.thin > major * 0.5) return null;
  const area = thin.uSize * thin.vSize;
  if (area < 1e-4) return null;

  mesh.updateMatrixWorld(true);

  // Local thin-axis normal + one in-plane axis → world (rotated brushes / ramps).
  _worldNormal.set(0, 0, 0).setComponent(thin.axis, 1).transformDirection(mesh.matrixWorld).normalize();
  _u.set(0, 0, 0).setComponent(thin.u, 1).transformDirection(mesh.matrixWorld).normalize();

  // Default to the +thin local face; flip toward the camera when available.
  bb.getCenter(_localCenter);
  _localCenter.setComponent(thin.axis, bb.max.getComponent(thin.axis));
  _worldPos.copy(_localCenter).applyMatrix4(mesh.matrixWorld);

  if (camera) {
    camera.getWorldPosition(_camPos);
    _toCam.subVectors(_camPos, _worldPos);
    if (_toCam.dot(_worldNormal) < 0) {
      _worldNormal.multiplyScalar(-1);
      bb.getCenter(_localCenter);
      _localCenter.setComponent(thin.axis, bb.min.getComponent(thin.axis));
      _worldPos.copy(_localCenter).applyMatrix4(mesh.matrixWorld);
    }
  }

  // Right-handed Reflector basis: local X=u, Y=v, Z=normal (PlaneGeometry +Z).
  _v.crossVectors(_worldNormal, _u).normalize();
  _u.crossVectors(_v, _worldNormal).normalize();

  // Nudge off the surface to avoid z-fight.
  _worldPos.addScaledVector(_worldNormal, 0.003);

  _basis.makeBasis(_u, _v, _worldNormal);
  _quat.setFromRotationMatrix(_basis);

  return {
    mesh,
    area,
    planeW: Math.max(0.05, thin.uSize),
    planeH: Math.max(0.05, thin.vSize),
    position: _worldPos.clone(),
    quaternion: _quat.clone(),
  };
}

/**
 * Reflective slab meshes sorted by face area (largest first), capped.
 * @param {THREE.Scene|THREE.Object3D|null} root
 * @param {number} [maxRoughness]
 * @param {number} [maxCount]
 * @param {THREE.Camera|null} [camera]
 * @returns {ReturnType<typeof describePlanarReflectiveSlab>[]}
 */
export function pickPlanarReflectiveSlabs(
  root,
  maxRoughness = Infinity,
  maxCount = MAX_PLANAR_REFLECTORS,
  camera = null,
) {
  if (!root) return [];
  const found = [];
  root.traverse((obj) => {
    if (!obj?.isMesh || obj.userData?.bbPlanarFloorReflector) return;
    if (obj.userData?.editorOnly || obj.userData?.pickable === false) return;
    if (obj.visible === false) return;
    if (!meshPassesReflectiveGate(obj, maxRoughness)) return;
    const desc = describePlanarReflectiveSlab(obj, camera);
    if (!desc) return;
    found.push(desc);
  });
  found.sort((a, b) => b.area - a.area);
  return found.slice(0, Math.max(0, maxCount));
}

/**
 * Largest Reflective slab mesh (any orientation). Kept for older tests.
 * @param {THREE.Scene|THREE.Object3D|null} root
 * @param {number} [maxRoughness]
 * @returns {THREE.Mesh|null}
 */
export function pickPlanarFloorMesh(root, maxRoughness = Infinity) {
  return pickPlanarReflectiveSlabs(root, maxRoughness, 1)[0]?.mesh || null;
}

/**
 * Mix strength from roughness / metalness — wetter / more metal reads stronger.
 * When a roughnessMap is authored with scalar ≈ 1, treat as mid polish so Reflective
 * walls still show characters (map variation remains in the lit albedo pass).
 * @param {THREE.Material|THREE.Material[]|null} material
 * @returns {number}
 */
export function planarFloorMixOpacity(material) {
  const mat = Array.isArray(material) ? material[0] : material;
  let rough = Number.isFinite(mat?.roughness) ? mat.roughness : 0.5;
  if (mat?.roughnessMap && rough > 0.85) rough = 0.28;
  const metal = Number.isFinite(mat?.metalness) ? mat.metalness : 0;
  return THREE.MathUtils.clamp((1 - rough) * (0.5 + metal * 0.35), 0.3, 0.72);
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

function createBlendedReflector(rt) {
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
  reflector.userData.bbPlanarFloorReflector = true;
  reflector.userData.bbEnvPerspectiveMesh = reflector;
  reflector.userData.pickable = false;
  reflector.name = 'bbPlanarFloorReflector';
  wrapPlanarPass(reflector);
  return reflector;
}

function disposeReflector(reflector) {
  if (!reflector) return;
  if (reflector.parent) reflector.parent.remove(reflector);
  reflector.geometry?.dispose?.();
  reflector.material?.dispose?.();
  reflector.dispose?.();
}

/**
 * Owns blended Reflectors for up to {@link MAX_PLANAR_REFLECTORS} Reflective slabs.
 */
export class PlanarFloorReflectorManager {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    /** @type {Array<{ source: THREE.Mesh, reflector: THREE.Mesh, rtSize: number }>} */
    this.entries = [];
    /** @deprecated single-entry compat */
    this.reflector = null;
    this._sourceMesh = null;
    this._rtSize = 0;
  }

  /**
   * @param {THREE.WebGLRenderer|null} renderer
   * @param {{ maxRoughness?: number, camera?: THREE.Camera|null, maxCount?: number }} [options]
   */
  sync(renderer, options = {}) {
    // Default: Reflective only (Infinity). Callers may pass a finite maxRoughness.
    const maxRoughness = Number.isFinite(options.maxRoughness)
      ? options.maxRoughness
      : Infinity;
    const maxCount = Number.isFinite(options.maxCount)
      ? options.maxCount
      : MAX_PLANAR_REFLECTORS;
    const camera = options.camera || null;

    if (!renderer) {
      this.dispose();
      return;
    }

    const slabs = pickPlanarReflectiveSlabs(this.scene, maxRoughness, maxCount, camera);
    const drawing = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = THREE.MathUtils.clamp(
      Math.floor(Math.max(drawing.x, drawing.y) * 0.5),
      256,
      1024,
    );

    const prevSources = new Set(this.entries.map((e) => e.source));
    const nextSources = new Set(slabs.map((s) => s.mesh));
    for (const src of prevSources) {
      if (!nextSources.has(src)) delete src.userData.bbHasPlanarFloorReflector;
    }

    // Drop entries whose source is gone or RT size changed.
    const kept = [];
    for (const entry of this.entries) {
      if (!nextSources.has(entry.source) || entry.rtSize !== rt) {
        disposeReflector(entry.reflector);
        continue;
      }
      kept.push(entry);
    }
    this.entries = kept;

    const bySource = new Map(this.entries.map((e) => [e.source, e]));

    for (const slab of slabs) {
      let entry = bySource.get(slab.mesh);
      if (!entry) {
        const reflector = createBlendedReflector(rt);
        this.scene.add(reflector);
        entry = { source: slab.mesh, reflector, rtSize: rt };
        this.entries.push(entry);
        bySource.set(slab.mesh, entry);
      }

      const { reflector } = entry;
      const mat = pickReflectiveMaterial(slab.mesh)
        || (Array.isArray(slab.mesh.material) ? slab.mesh.material[0] : slab.mesh.material);
      if (mat?.color && reflector.material.uniforms.color.value?.isColor) {
        reflector.material.uniforms.color.value.copy(mat.color);
      }
      reflector.material.uniforms.opacity.value = planarFloorMixOpacity(mat);
      reflector.position.copy(slab.position);
      reflector.quaternion.copy(slab.quaternion);
      reflector.scale.set(slab.planeW, slab.planeH, 1);
      reflector.updateMatrixWorld(true);
      slab.mesh.userData.bbHasPlanarFloorReflector = true;
    }

    // Compat fields for older tests.
    this.reflector = this.entries[0]?.reflector || null;
    this._sourceMesh = this.entries[0]?.source || null;
    this._rtSize = this.entries.length ? rt : 0;
  }

  dispose() {
    for (const entry of this.entries) {
      delete entry.source.userData.bbHasPlanarFloorReflector;
      disposeReflector(entry.reflector);
    }
    this.entries = [];
    this.reflector = null;
    this._sourceMesh = null;
    this._rtSize = 0;
  }
}

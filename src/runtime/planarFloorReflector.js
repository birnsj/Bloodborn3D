/**
 * Planar reflections for Reflective faces / slabs at any angle
 * (floors, walls, ceilings, ramps). Transparent Reflector blend keeps albedo.
 * Runs in the normal scene pass — no post-processing.
 *
 * Prefer per-surfaceId Reflectors when a mesh has face groups; otherwise one
 * Reflector for a single-material slab mesh.
 */

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { surfaceTriangleRanges } from './uvFrame.js';

/** Same gate as SSR Max Roughness default. */
export const PLANAR_FLOOR_MAX_ROUGHNESS = 0.45;

/** Cap scene re-renders — each Reflective face owns one Reflector RT. */
export const MAX_PLANAR_REFLECTORS = 6;

/** Tighter cap in Play / player — each Reflector re-renders the whole scene. */
export const MAX_PLANAR_REFLECTORS_PLAY = 3;

/** RT edge clamp (edit / Play). */
export const PLANAR_RT_MAX_EDIT = 1024;
export const PLANAR_RT_MAX_PLAY = 512;

/** Skip Reflectors below this opacity (no RT pass). */
export const PLANAR_OPACITY_SKIP = 0.02;

/**
 * Minimum |worldNormal·up| for a planar Reflector.
 * Walls (≈0) produce stretched vertical smear strips — floors / ceilings / ramps only.
 */
export const PLANAR_MIN_FACING_UP = 0.4;

/** Default Planar Mix when a material never stored the field. */
export const DEFAULT_PLANAR_MIX = 0.28;

/**
 * Rollback switch for the legacy material-driven allocation (Reflective + Planar Mix picks
 * floors automatically). Off: only Planar Reflector actors reflect. The editor converts
 * legacy faces to actors on level load (see legacyPlanarConversion). `sync` can still pass
 * `legacyAllocation: true` (tests and the conversion survey do).
 */
export const LEGACY_MATERIAL_PLANAR_ALLOCATION = false;

/** Hard ceiling for explicit Planar Reflector actors; the per-mode budget applies below it. */
export const MAX_EXPLICIT_PLANAR_REFLECTORS = 8;

const _size = new THREE.Vector3();
const _localCenter = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _worldNormal = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pa = new THREE.Vector3();
const _pb = new THREE.Vector3();
const _pc = new THREE.Vector3();
const _edge1 = new THREE.Vector3();
const _edge2 = new THREE.Vector3();
const _nAcc = new THREE.Vector3();
const _cAcc = new THREE.Vector3();

/** Nested RT guard (same idea as Environment mirrors/water). */
let planarPassDepth = 0;

/**
 * Same chrome Game View (G) hides — must not appear in planar reflections.
 * Also drops lensflares and atmosphere: flares in every Reflector pass tank FPS
 * and paint sparkle into walls; mist sheets are expensive particle draws.
 * NpcCharacter edit previews stay `editorOnly` so Game View hides them, and they
 * stamp `viewportDisplayContent` so the floor reflection still draws the characters.
 * @param {THREE.Object3D} obj
 * @returns {boolean}
 */
export function isPlanarReflectionEditorChrome(obj) {
  if (!obj) return false;
  if (obj.userData?.viewportDisplayContent) return false;
  if (obj.userData?.editorOnly) return true;
  if (obj.userData?.bbLensflare || obj.isLensflare) return true;
  if (obj.userData?.viewportEdgesOverlay) return true;
  if (obj.userData?.placementIgnore) return true;
  if (obj.isGridHelper || obj.type === 'GridHelper') return true;
  if (obj.isBox3Helper || obj.type === 'Box3Helper') return true;
  if (obj.name === 'BrushGizmo' || obj.name === 'AtmosphereRoot') return true;
  return false;
}

/**
 * Prefer floors / high Planar Mix when the Reflector budget is tight.
 * @param {{ area: number, quaternion: THREE.Quaternion, material: import('three').Material|null }} desc
 * @returns {number}
 */
export function planarReflectorScore(desc) {
  if (!desc) return -1;
  const facing = planarFacingUp(desc.quaternion);
  // Vertical faces: no planar Reflector (IBL / SSR still apply via Reflective).
  if (facing < PLANAR_MIN_FACING_UP) return -1;
  const opacity = planarFloorMixOpacity(desc.material, facing);
  if (opacity <= 0) return -1;
  return desc.area * (0.25 + 0.75 * facing) * (0.35 + 0.65 * Math.max(opacity, 0.05));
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
 * @param {import('three').Mesh} mesh
 * @returns {import('three').Material|null}
 */
export function pickReflectiveMaterial(mesh) {
  const mats = Array.isArray(mesh?.material) ? mesh.material : [mesh?.material];
  for (const mat of mats) {
    if (mat?.userData?.bbReflective === true) return mat;
  }
  return null;
}

/**
 * @param {import('three').Material|null|undefined} mat
 * @param {number} [maxRoughness]
 * @returns {boolean}
 */
function materialPassesReflectiveGate(mat, maxRoughness = Infinity) {
  if (!mat?.userData?.bbReflective) return false;
  if (!Number.isFinite(maxRoughness)) return true;
  if (mat.roughnessMap) return true;
  const r = Number(mat.roughness);
  const rough = Number.isFinite(r) ? r : 1;
  return rough <= maxRoughness;
}

/**
 * Planar reflections key off Reflective. Roughness only scales mix strength.
 * @param {import('three').Mesh} mesh
 * @param {number} [maxRoughness]
 * @returns {boolean}
 */
function meshPassesReflectiveGate(mesh, maxRoughness = Infinity) {
  const mat = pickReflectiveMaterial(mesh);
  return materialPassesReflectiveGate(mat, maxRoughness);
}

/**
 * Describe a slab mesh (thin in one local axis) for a planar Reflector.
 * @param {import('three').Mesh} mesh
 * @param {import('three').Camera|null} [camera]
 * @returns {{ mesh: import('three').Mesh, surfaceId: string|null, material: import('three').Material|null, area: number, planeW: number, planeH: number, position: THREE.Vector3, quaternion: THREE.Quaternion, key: string }|null}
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
  if (thin.thin > major * 0.5) return null;
  const area = thin.uSize * thin.vSize;
  if (area < 1e-4) return null;

  mesh.updateMatrixWorld(true);

  _worldNormal.set(0, 0, 0).setComponent(thin.axis, 1).transformDirection(mesh.matrixWorld).normalize();
  _u.set(0, 0, 0).setComponent(thin.u, 1).transformDirection(mesh.matrixWorld).normalize();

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

  _v.crossVectors(_worldNormal, _u).normalize();
  _u.crossVectors(_v, _worldNormal).normalize();
  _worldPos.addScaledVector(_worldNormal, 0.003);

  _basis.makeBasis(_u, _v, _worldNormal);
  _quat.setFromRotationMatrix(_basis);

  const mat = pickReflectiveMaterial(mesh)
    || (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
  return {
    mesh,
    surfaceId: null,
    material: mat || null,
    area,
    planeW: Math.max(0.05, thin.uSize),
    planeH: Math.max(0.05, thin.vSize),
    position: _worldPos.clone(),
    quaternion: _quat.clone(),
    key: `${mesh.uuid}:slab`,
  };
}

/**
 * Planar Reflector for one semantic face (surfaceId) on a multi-material mesh.
 * @param {import('three').Mesh} mesh
 * @param {string} surfaceId
 * @param {import('three').Material} material
 * @param {import('three').Camera|null} [camera]
 * @returns {ReturnType<typeof describePlanarReflectiveSlab>|null}
 */
export function describePlanarReflectiveFace(mesh, surfaceId, material, camera = null) {
  if (!mesh?.isMesh || !mesh.geometry || !surfaceId || !material) return null;
  const ranges = surfaceTriangleRanges(mesh, surfaceId);
  if (!ranges?.length) return null;

  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  if (!pos) return null;
  const index = geo.index;

  mesh.updateMatrixWorld(true);
  _nAcc.set(0, 0, 0);
  _cAcc.set(0, 0, 0);
  let triCount = 0;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  /** @type {THREE.Vector3[]} */
  const worldVerts = [];

  for (const range of ranges) {
    const startTri = range[0] | 0;
    const endTri = range[1] | 0;
    for (let tri = startTri; tri < endTri; tri += 1) {
      let ia;
      let ib;
      let ic;
      if (index) {
        ia = index.getX(tri * 3);
        ib = index.getX(tri * 3 + 1);
        ic = index.getX(tri * 3 + 2);
      } else {
        ia = tri * 3;
        ib = tri * 3 + 1;
        ic = tri * 3 + 2;
      }
      _pa.fromBufferAttribute(pos, ia).applyMatrix4(mesh.matrixWorld);
      _pb.fromBufferAttribute(pos, ib).applyMatrix4(mesh.matrixWorld);
      _pc.fromBufferAttribute(pos, ic).applyMatrix4(mesh.matrixWorld);
      _edge1.subVectors(_pb, _pa);
      _edge2.subVectors(_pc, _pa);
      _worldNormal.copy(_edge1).cross(_edge2);
      if (_worldNormal.lengthSq() < 1e-12) continue;
      _nAcc.add(_worldNormal);
      _cAcc.add(_pa).add(_pb).add(_pc);
      worldVerts.push(_pa.clone(), _pb.clone(), _pc.clone());
      triCount += 1;
    }
  }
  if (triCount < 1 || _nAcc.lengthSq() < 1e-12) return null;

  _worldNormal.copy(_nAcc).normalize();
  _worldPos.copy(_cAcc).multiplyScalar(1 / (triCount * 3));

  if (camera) {
    camera.getWorldPosition(_camPos);
    _toCam.subVectors(_camPos, _worldPos);
    if (_toCam.dot(_worldNormal) < 0) _worldNormal.multiplyScalar(-1);
  }

  // Prefer a horizontal-ish U when the face is not a floor/ceiling.
  _u.set(0, 1, 0).cross(_worldNormal);
  if (_u.lengthSq() < 0.01) _u.set(1, 0, 0).cross(_worldNormal);
  _u.normalize();
  _v.crossVectors(_worldNormal, _u).normalize();
  _u.crossVectors(_v, _worldNormal).normalize();

  for (const w of worldVerts) {
    const du = w.dot(_u) - _worldPos.dot(_u);
    const dv = w.dot(_v) - _worldPos.dot(_v);
    if (du < minU) minU = du;
    if (du > maxU) maxU = du;
    if (dv < minV) minV = dv;
    if (dv > maxV) maxV = dv;
  }
  const planeW = Math.max(0.05, maxU - minU);
  const planeH = Math.max(0.05, maxV - minV);
  const area = planeW * planeH;
  if (area < 1e-4) return null;

  // Center the plane on the face extents.
  _worldPos.addScaledVector(_u, (minU + maxU) * 0.5);
  _worldPos.addScaledVector(_v, (minV + maxV) * 0.5);
  _worldPos.addScaledVector(_worldNormal, 0.003);

  _basis.makeBasis(_u, _v, _worldNormal);
  _quat.setFromRotationMatrix(_basis);

  return {
    mesh,
    surfaceId,
    material,
    area,
    planeW,
    planeH,
    position: _worldPos.clone(),
    quaternion: _quat.clone(),
    key: `${mesh.uuid}:${surfaceId}`,
  };
}

/**
 * Slab for one explicit Planar Reflector actor: the bound surface of the target actor's mesh.
 * No material flag is read. With no `surfaceId` (or an unknown one) the largest face that
 * points up is used so a freshly bound reflector still lands on the floor.
 * @param {{ surfaceId?: string|null }} def
 * @param {import('three').Mesh[]} meshes meshes of the target actor
 * @param {import('three').Camera|null} [camera]
 * @returns {ReturnType<typeof describePlanarReflectiveSlab>|null}
 */
export function describeActorReflectorSlab(def, meshes, camera = null) {
  let best = null;
  let bestScore = -Infinity;
  const consider = (desc) => {
    if (!desc) return;
    const score = desc.area * (0.25 + 0.75 * planarFacingUp(desc.quaternion));
    if (score > bestScore) {
      best = desc;
      bestScore = score;
    }
  };
  for (const mesh of meshes || []) {
    if (!mesh?.isMesh || mesh.userData?.bbPlanarFloorReflector) continue;
    const surfaceIds = mesh.userData?.surfaceIds;
    const mats = Array.isArray(mesh.material) ? mesh.material : null;
    if (Array.isArray(surfaceIds) && surfaceIds.length && mats?.length) {
      const wanted = def?.surfaceId ? surfaceIds.indexOf(def.surfaceId) : -1;
      if (wanted >= 0) {
        // Exact bound face wins outright. No camera: the reflector belongs to the face, so its
        // side must not change with whichever camera or pane synced last.
        return describePlanarReflectiveFace(
          mesh, surfaceIds[wanted], mats[wanted] || mats[0], null,
        );
      }
      for (let i = 0; i < surfaceIds.length; i += 1) {
        const desc = describePlanarReflectiveFace(mesh, surfaceIds[i], mats[i] || mats[0], null);
        if (desc && planarFacingUp(desc.quaternion) >= PLANAR_MIN_FACING_UP) consider(desc);
      }
    } else if (!def?.surfaceId) {
      consider(describePlanarReflectiveSlab(mesh, camera));
    }
  }
  return best;
}

/**
 * Reflective faces / slabs sorted by area (largest first), capped.
 * @param {import('three').Scene|import('three').Object3D|null} root
 * @param {number} [maxRoughness]
 * @param {number} [maxCount]
 * @param {import('three').Camera|null} [camera]
 * @returns {NonNullable<ReturnType<typeof describePlanarReflectiveSlab>>[]}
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

    const surfaceIds = obj.userData?.surfaceIds;
    const mats = Array.isArray(obj.material) ? obj.material : null;
    if (Array.isArray(surfaceIds) && surfaceIds.length && mats?.length) {
      for (let i = 0; i < surfaceIds.length; i += 1) {
        const sid = surfaceIds[i];
        const mat = mats[i] || mats[0];
        if (!materialPassesReflectiveGate(mat, maxRoughness)) continue;
        // Planar Mix 0 → no Reflector work for this face.
        if (planarFloorMixOpacity(mat, 1) <= 0) continue;
        const desc = describePlanarReflectiveFace(obj, sid, mat, camera);
        if (desc && planarReflectorScore(desc) >= 0) found.push(desc);
      }
      return;
    }

    if (!meshPassesReflectiveGate(obj, maxRoughness)) return;
    const mat = pickReflectiveMaterial(obj);
    if (planarFloorMixOpacity(mat, 1) <= 0) return;
    const desc = describePlanarReflectiveSlab(obj, camera);
    if (desc && planarReflectorScore(desc) >= 0) found.push(desc);
  });
  // Floors / strong Mix first so walls do not burn the cap on sparkle.
  found.sort((a, b) => planarReflectorScore(b) - planarReflectorScore(a));
  return found.slice(0, Math.max(0, maxCount));
}

/**
 * Largest Reflective slab mesh (any orientation). Kept for older tests.
 * @param {import('three').Scene|import('three').Object3D|null} root
 * @param {number} [maxRoughness]
 * @returns {import('three').Mesh|null}
 */
export function pickPlanarFloorMesh(root, maxRoughness = Infinity) {
  return pickPlanarReflectiveSlabs(root, maxRoughness, 1)[0]?.mesh || null;
}

/**
 * Mix strength from Planar Mix × softened roughness / metalness curve.
 * Roughness 0 is no longer a full wet mirror by default.
 * Planar Mix 0 fully disables the blend (no forced minimum sparkle).
 * Vertical walls stay quiet at low Mix; dialing Mix up restores full strength
 * (max(facingUp, planarMix)) so Planar Mix 1 works on walls.
 * @param {import('three').Material|import('three').Material[]|null} material
 * @param {number} [facingUp=1] 0 = vertical wall, 1 = floor/ceiling (from |normal.y|)
 * @returns {number}
 */
export function planarFloorMixOpacity(material, facingUp = 1) {
  const mat = Array.isArray(material) ? material[0] : material;
  let rough = Number.isFinite(mat?.roughness) ? mat.roughness : 0.5;
  // PBR assets often keep scalar roughness=1 and put gloss in the map. Remap
  // mildly so wet floors still get character reflections — not disco walls.
  if (mat?.roughnessMap && rough > 0.85) rough = 0.62;
  const metal = Number.isFinite(mat?.metalness) ? mat.metalness : 0;
  const mixRaw = mat?.userData?.bbPlanarMix;
  const planarMix = Number.isFinite(mixRaw) ? THREE.MathUtils.clamp(mixRaw, 0, 1) : DEFAULT_PLANAR_MIX;
  if (planarMix <= 0) return 0;
  // Softer base: Roughness 0 → ~0.4 before planarMix (+ metal).
  const base = (1 - rough) * (0.35 + metal * 0.25);
  const face = THREE.MathUtils.clamp(facingUp, 0, 1);
  // Walls quiet at default Mix; Planar Mix 1 → full strength on any orientation.
  const orientation = Math.max(face, planarMix);
  return THREE.MathUtils.clamp(base * planarMix * orientation, 0, 0.72);
}

/**
 * |world normal · up| from a planar slab quaternion (plane local +Z = normal).
 * @param {THREE.Quaternion|null|undefined} quaternion
 * @returns {number}
 */
export function planarFacingUp(quaternion) {
  if (!quaternion) return 1;
  _worldNormal.set(0, 0, 1).applyQuaternion(quaternion);
  return Math.abs(_worldNormal.y);
}

/**
 * @param {import('three').Mesh} reflector
 * @param {() => import('three').Object3D[]} getHideList
 */
function wrapPlanarPass(reflector, getHideList) {
  if (!reflector?.onBeforeRender) return;
  const prior = reflector.onBeforeRender.bind(reflector);
  const ownMaterial = reflector.material;
  reflector.onBeforeRender = function wrappedPlanarPass(renderer, scene, camera) {
    if (planarPassDepth > 0) return;
    // Atmosphere depth and SSR normal/mask passes redraw the scene with substitute materials.
    // Redrawing here would leave that pass in the RT for the frames an update interval skips.
    if (scene?.overrideMaterial || reflector.material !== ownMaterial) return;
    if (camera?.isOrthographicCamera) return;
    // Near-invisible mix: skip the full-scene re-render.
    const opacity = reflector.material?.uniforms?.opacity?.value;
    if (Number.isFinite(opacity) && opacity < PLANAR_OPACITY_SKIP) return;
    // Explicit actors: distance cull and update interval (the RT keeps its last frame).
    const cullM = reflector.userData.bbPlanarCullM;
    if (cullM > 0 && camera?.position && camera.position.distanceTo(reflector.position) > cullM) return;
    // Interval counts frames (one per sync), not panes, so every pane redraws on the same
    // frames. The first render is never skipped: an empty RT would blend as a black panel.
    const every = reflector.userData.bbPlanarUpdateEvery | 0;
    if (every > 1 && reflector.userData.bbPlanarRendered) {
      if ((reflector.userData.bbPlanarFrame | 0) % every !== 0) return;
    }
    reflector.userData.bbPlanarRendered = true;
    planarPassDepth += 1;
    const hideList = typeof getHideList === 'function' ? getHideList() : [];
    const hidden = [];
    for (const obj of hideList) {
      if (!obj || obj === reflector || !obj.visible) continue;
      hidden.push(obj);
      obj.visible = false;
    }
    try {
      prior(renderer, scene, camera);
    } finally {
      for (const o of hidden) o.visible = true;
      planarPassDepth -= 1;
    }
  };
}

/**
 * @param {number} rt
 * @param {() => import('three').Object3D[]} getHideList
 */
function createBlendedReflector(rt, getHideList) {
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
  // Above Surface face-fill (renderOrder 9) so selection tint does not hide reflections.
  reflector.renderOrder = 12;
  reflector.userData.bbPlanarFloorReflector = true;
  reflector.userData.bbEnvPerspectiveMesh = reflector;
  reflector.userData.pickable = false;
  reflector.name = 'bbPlanarFloorReflector';
  wrapPlanarPass(reflector, getHideList);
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
 * Owns blended Reflectors for up to {@link MAX_PLANAR_REFLECTORS} Reflective faces.
 */
export class PlanarFloorReflectorManager {
  /**
   * @param {import('three').Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    /** @type {Array<{ key: string, source: import('three').Mesh, surfaceId: string|null, reflector: import('three').Mesh, rtSize: number }>} */
    this.entries = [];
    /** Frame counter, advanced once per sync; drives per-actor update intervals. */
    this._frame = 0;
    /** Last sync: explicit actor counts and unresolved targets (read by the editor UI). */
    this.diagnostics = {
      explicitActors: 0,
      explicitActive: 0,
      droppedByBudget: 0,
      unresolvedActorIds: [],
    };
    /** @deprecated single-entry compat */
    this.reflector = null;
    this._sourceMesh = null;
    this._rtSize = 0;
    /** @type {import('three').Object3D[]} */
    this._hideList = [];
    this._getHideList = () => this._hideList;
  }

  /**
   * Rebuild the list of objects hidden during each Reflector pass (once per sync,
   * not once per Reflector × full scene.traverse).
   */
  _refreshHideList() {
    const list = [];
    const defs = [];
    this.scene?.traverse((obj) => {
      if (!obj || obj.userData?.bbPlanarFloorReflector) return;
      // Planar Reflector actors publish their bound-surface definition on their marker root.
      const def = obj.userData?.bbPlanarReflectorDef;
      if (def) defs.push({ ...def, actorId: obj.parent?.userData?.actorId ?? null });
      const nest = obj.isReflector || obj.isRefractor || obj.isWater;
      if (nest || isPlanarReflectionEditorChrome(obj)) list.push(obj);
    });
    this._hideList = list;
    return defs;
  }

  /**
   * Resolve Planar Reflector actors to slabs. Inactive actors (disabled, mix 0, unresolved
   * target) still reserve their surface key so the legacy material path cannot re-add it.
   * @param {Array<object>} defs
   * @param {(actorId: string) => import('three').Mesh[]} resolveActorMeshes
   * @param {import('three').Camera|null} camera
   */
  _resolveExplicitSlabs(defs, resolveActorMeshes, camera, maxCount = MAX_EXPLICIT_PLANAR_REFLECTORS) {
    const active = [];
    const reservedKeys = new Set();
    const unresolved = [];
    for (const def of defs) {
      const meshes = def.targetActorId && typeof resolveActorMeshes === 'function'
        ? resolveActorMeshes(def.targetActorId)
        : [];
      const slab = describeActorReflectorSlab(def, meshes, camera);
      if (!slab) {
        unresolved.push(def.actorId);
        continue;
      }
      reservedKeys.add(slab.key);
      if (def.enabled === false || !(def.mix >= PLANAR_OPACITY_SKIP)) continue;
      // Distance culling happens per pass (wrapPlanarPass) so the RT is not rebuilt on approach.
      slab.explicit = def;
      active.push(slab);
    }
    // Largest surfaces win when the budget is tight (quality presets replace this cap later).
    active.sort((a, b) => b.area - a.area);
    const cap = Math.min(MAX_EXPLICIT_PLANAR_REFLECTORS, Math.max(0, maxCount));
    return {
      active: active.slice(0, cap),
      droppedByBudget: Math.max(0, active.length - cap),
      reservedKeys,
      unresolved,
    };
  }

  /**
   * @param {import('three').WebGLRenderer|null} renderer
   * @param {{
   *   maxRoughness?: number,
   *   camera?: import('three').Camera|null,
   *   maxCount?: number,
   *   playMode?: boolean,
   *   maxRtSize?: number,
   *   qualityScale?: number,
   *   minUpdateInterval?: number,
   *   resolveActorMeshes?: (actorId: string) => import('three').Mesh[],
   *   legacyAllocation?: boolean,
   * }} [options]
   */
  sync(renderer, options = {}) {
    const playMode = options.playMode === true;
    const maxRoughness = Number.isFinite(options.maxRoughness)
      ? options.maxRoughness
      : Infinity;
    const maxCount = Number.isFinite(options.maxCount)
      ? options.maxCount
      : (playMode ? MAX_PLANAR_REFLECTORS_PLAY : MAX_PLANAR_REFLECTORS);
    const camera = options.camera || null;
    const rtMax = Number.isFinite(options.maxRtSize)
      ? options.maxRtSize
      : (playMode ? PLANAR_RT_MAX_PLAY : PLANAR_RT_MAX_EDIT);
    const minUpdateInterval = Number.isFinite(options.minUpdateInterval)
      ? Math.max(1, Math.round(options.minUpdateInterval))
      : 1;
    const qualityScale = Number.isFinite(options.qualityScale)
      ? options.qualityScale
      : (playMode ? 0.25 : 0.5);

    if (!renderer) {
      this.dispose();
      return;
    }

    this._frame = (this._frame + 1) | 0;
    const defs = this._refreshHideList();

    const explicitCap = Number.isFinite(options.maxExplicitCount) ? options.maxExplicitCount : maxCount;
    const explicit = this._resolveExplicitSlabs(
      defs,
      options.resolveActorMeshes,
      camera,
      explicitCap,
    );
    this.diagnostics = {
      explicitActors: defs.length,
      explicitActive: explicit.active.length,
      droppedByBudget: explicit.droppedByBudget,
      unresolvedActorIds: explicit.unresolved,
    };
    const legacyEnabled = options.legacyAllocation ?? LEGACY_MATERIAL_PLANAR_ALLOCATION;
    const legacyRoom = Math.max(0, maxCount - explicit.active.length);
    const legacy = legacyEnabled && legacyRoom > 0
      ? pickPlanarReflectiveSlabs(this.scene, maxRoughness, legacyRoom, camera)
        .filter((s) => !explicit.reservedKeys.has(s.key))
      : [];
    const slabs = [...explicit.active, ...legacy];
    const drawing = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rtFor = (slab) => THREE.MathUtils.clamp(
      Math.floor(
        Math.max(drawing.x, drawing.y) * qualityScale * (slab.explicit?.resolutionScale ?? 1),
      ),
      256,
      Math.max(256, rtMax),
    );
    const rt = rtFor({});

    const rtByKey = new Map(slabs.map((s) => [s.key, rtFor(s)]));
    const prevMeshes = new Set(this.entries.map((e) => e.source));

    const kept = [];
    for (const entry of this.entries) {
      if (!rtByKey.has(entry.key) || entry.rtSize !== rtByKey.get(entry.key)) {
        disposeReflector(entry.reflector);
        continue;
      }
      kept.push(entry);
    }
    this.entries = kept;

    const byKey = new Map(this.entries.map((e) => [e.key, e]));
    const stampedMeshes = new Set();

    for (const slab of slabs) {
      let entry = byKey.get(slab.key);
      const slabRt = rtByKey.get(slab.key);
      if (!entry) {
        const reflector = createBlendedReflector(slabRt, this._getHideList);
        this.scene.add(reflector);
        entry = {
          key: slab.key,
          source: slab.mesh,
          surfaceId: slab.surfaceId,
          reflector,
          rtSize: slabRt,
        };
        this.entries.push(entry);
        byKey.set(slab.key, entry);
      }

      const { reflector } = entry;
      const mat = slab.material
        || pickReflectiveMaterial(slab.mesh)
        || (Array.isArray(slab.mesh.material) ? slab.mesh.material[0] : slab.mesh.material);
      if (mat?.color && reflector.material.uniforms.color.value?.isColor) {
        reflector.material.uniforms.color.value.copy(mat.color);
      }
      // Explicit actors: Mix is the blend strength (no roughness / metalness / material flag).
      const opacity = slab.explicit
        ? THREE.MathUtils.clamp(slab.explicit.mix, 0, 1)
        : planarFloorMixOpacity(mat, planarFacingUp(slab.quaternion));
      reflector.userData.bbPlanarExplicit = Boolean(slab.explicit);
      reflector.userData.bbPlanarActorId = slab.explicit?.actorId ?? null;
      // The quality preset can only slow a reflector down, never speed it past its actor's setting.
      reflector.userData.bbPlanarUpdateEvery = Math.max(
        slab.explicit?.updateInterval ?? 1,
        minUpdateInterval,
      );
      reflector.userData.bbPlanarCullM = slab.explicit?.cullDistanceM ?? 0;
      reflector.userData.bbPlanarFrame = this._frame;
      reflector.material.uniforms.opacity.value = opacity;
      // Invisible mixes must not schedule a Reflector scene pass.
      reflector.visible = opacity >= PLANAR_OPACITY_SKIP;
      reflector.position.copy(slab.position);
      reflector.quaternion.copy(slab.quaternion);
      reflector.scale.set(slab.planeW, slab.planeH, 1);
      reflector.updateMatrixWorld(true);
      slab.mesh.userData.bbHasPlanarFloorReflector = true;
      stampedMeshes.add(slab.mesh);
    }

    for (const mesh of prevMeshes) {
      if (!stampedMeshes.has(mesh)) delete mesh.userData.bbHasPlanarFloorReflector;
    }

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
    this._hideList = [];
    this.reflector = null;
    this._sourceMesh = null;
    this._rtSize = 0;
  }
}

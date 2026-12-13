import * as THREE from 'three';
import { Water as Water2 } from 'three/addons/objects/Water2.js';
import { Water } from 'three/addons/objects/Water.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Refractor } from 'three/addons/objects/Refractor.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { applySkyLookUniforms, createProceduralSky } from './proceduralSky.js';
import { toMeters } from '../core/units.js';
import { normalizeEnvironmentFields } from '../components/EnvironmentComponent.js';
import { loadTexture, assetUrl } from './materialFactory.js';
import { markOwnedGpuResource, isSharedGpuResource } from './gpuResources.js';

/** Nested reflection/refraction guard — prevent RT recursion across mirrors/water. */
let envPassDepth = 0;

/** Realtime reflection probes re-capture at most this often (render ticks). */
export const REALTIME_PROBE_THROTTLE_FRAMES = 3;
/**
 * Hard cap on realtime probe captures per tick, shared by all probes. Each capture is six
 * scene renders, so N realtime probes would otherwise cost 6N renders on the same frame.
 * Phase 3 quality presets will clamp this further.
 */
export const MAX_REALTIME_PROBE_CAPTURES_PER_TICK = 1;
/** Ticks a Once probe waits before its single capture (async meshes and textures). */
export const ONCE_PROBE_WARMUP_TICKS = 12;

function disposeOwnedTexture(tex) {
  if (!tex?.dispose || isSharedGpuResource(tex)) return;
  tex.dispose();
}

function qualityToResolution(quality, authored) {
  const base = authored || 512;
  if (quality === 'low') return Math.min(base, 256);
  if (quality === 'high') return Math.max(base, 512);
  return base;
}

function wrapEnvPass(object) {
  if (!object?.onBeforeRender) return;
  const prior = object.onBeforeRender.bind(object);
  object.onBeforeRender = function wrappedEnvPass(renderer, scene, camera) {
    if (envPassDepth > 0) return;
    // Ortho panes use flat proxies; skip reflector/refractor RT passes.
    if (camera?.isOrthographicCamera) return;
    envPassDepth += 1;
    const hidden = [];
    scene.traverse((obj) => {
      if (obj === object) return;
      if (obj.isReflector || obj.isRefractor || obj.isWater) {
        if (obj.visible) {
          hidden.push(obj);
          obj.visible = false;
        }
      }
    });
    try {
      prior(renderer, scene, camera);
    } finally {
      for (const obj of hidden) obj.visible = true;
      envPassDepth -= 1;
    }
  };
}

function makePlane(widthEu, heightEu) {
  const geo = new THREE.PlaneGeometry(toMeters(widthEu), toMeters(heightEu));
  markOwnedGpuResource(geo);
  return geo;
}

function makeOrthoProxy(widthEu, heightEu, color, opacity = 1) {
  const geo = makePlane(widthEu, heightEu);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color || '#4a90a4'),
    transparent: opacity < 0.999,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: opacity >= 0.999,
  });
  markOwnedGpuResource(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.bbEnvOrthoProxy = true;
  return mesh;
}

/**
 * Build a Three.js environmental object from EnvironmentComponent.
 * @returns {Promise<{ root: THREE.Object3D, dispose: Function, kind: string, syncSky?: Function }>}
 */
export async function createThreeEnvironmentFromComponent(comp, options = {}) {
  const def = normalizeEnvironmentFields(comp);
  const resolveUrl = options.resolveTextureUrl
    || ((id) => (id ? assetUrl(`textures/${id}.png`) : null));
  const maxAniso = options.maxAnisotropy || 8;
  const rt = qualityToResolution(def.quality, def.textureResolution);

  if (def.envType === 'sky') {
    return createSky(def);
  }
  if (def.envType === 'skybox') {
    return createSkyboxActorMarker();
  }
  if (def.envType === 'sprite') {
    return createSprite(def, resolveUrl, maxAniso);
  }
  if (def.envType === 'decal') {
    return createDecal(def, options, resolveUrl, maxAniso);
  }
  if (def.envType === 'reflector') {
    return createReflector(def, rt);
  }
  if (def.envType === 'refractor') {
    return createRefractor(def, rt);
  }
  if (def.envType === 'water') {
    return createWaterSimple(def, rt, resolveUrl, maxAniso);
  }
  if (def.envType === 'reflectionProbe') {
    return createReflectionProbe(def, rt);
  }
  if (def.envType === 'planarReflector') {
    return createPlanarReflectorMarker(def, comp);
  }
  return createWater2(def, rt, resolveUrl, maxAniso);
}

async function loadOptionalMap(id, resolveUrl, maxAniso, colorSpace = THREE.LinearSRGBColorSpace) {
  if (!id) return null;
  try {
    const url = resolveUrl(id);
    if (!url) return null;
    const tex = await loadTexture(url, { colorSpace, maxAnisotropy: maxAniso });
    if (!tex) return null;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  } catch {
    return null;
  }
}

async function createWater2(def, rt, resolveUrl, maxAniso) {
  const geo = makePlane(def.width, def.height);
  const normal0 = await loadOptionalMap(def.normalMap0Id, resolveUrl, maxAniso);
  const normal1 = await loadOptionalMap(def.normalMap1Id, resolveUrl, maxAniso);
  const n0 = normal0 || makeFlatNormalTexture();
  const n1 = normal1 || n0;
  if (!normal0) markOwnedGpuResource(n0);
  if (!normal1 && n1 !== n0) markOwnedGpuResource(n1);

  n0.wrapS = n0.wrapT = THREE.RepeatWrapping;
  n1.wrapS = n1.wrapT = THREE.RepeatWrapping;

  // Compose official Water2 pieces with owned Reflector/Refractor for RT dispose.
  const reflector = new Reflector(geo, {
    textureWidth: rt,
    textureHeight: rt,
    clipBias: def.clipBias,
  });
  const refractor = new Refractor(geo, {
    textureWidth: rt,
    textureHeight: rt,
    clipBias: def.clipBias,
  });
  reflector.matrixAutoUpdate = false;
  refractor.matrixAutoUpdate = false;

  const shader = Water2.WaterShader;
  const cycle = 0.15;
  const halfCycle = cycle * 0.5;
  const textureMatrix = new THREE.Matrix4();
  const flowDirection = new THREE.Vector2(def.flowDirection.x, def.flowDirection.y);
  const flowSpeed = def.flowSpeed;

  const material = new THREE.ShaderMaterial({
    name: shader.name,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      shader.uniforms,
    ]),
    vertexShader: shader.vertexShader,
    fragmentShader: shader.fragmentShader,
    transparent: true,
    fog: true,
  });
  markOwnedGpuResource(material);
  material.uniforms.tReflectionMap.value = reflector.getRenderTarget().texture;
  material.uniforms.tRefractionMap.value = refractor.getRenderTarget().texture;
  material.uniforms.tNormalMap0.value = n0;
  material.uniforms.tNormalMap1.value = n1;
  material.uniforms.color.value = new THREE.Color(def.color);
  material.uniforms.reflectivity.value = def.reflectivity;
  material.uniforms.textureMatrix.value = textureMatrix;
  material.uniforms.flowDirection = { value: flowDirection };
  material.uniforms.config.value.set(0, halfCycle, halfCycle, def.waterScale);

  const water = new THREE.Mesh(geo, material);
  water.isWater = true;
  water.userData.bbWater2 = true;

  let lastFlowTime = performance.now();
  water.onBeforeRender = function (renderer, scene, camera) {
    if (envPassDepth > 0) return;
    // Ortho construction panes use the flat proxy mesh — skip reflection/refraction RTs.
    if (camera?.isOrthographicCamera) return;
    envPassDepth += 1;
    const hidden = [];
    scene.traverse((obj) => {
      if (obj === water) return;
      if (obj.isReflector || obj.isRefractor || obj.isWater) {
        if (obj.visible) {
          hidden.push(obj);
          obj.visible = false;
        }
      }
    });
    try {
      const now = performance.now();
      const delta = Math.min(0.1, (now - lastFlowTime) / 1000);
      lastFlowTime = now;
      const config = material.uniforms.config;
      config.value.x += flowSpeed * delta;
      config.value.y = config.value.x + halfCycle;
      if (config.value.x >= cycle) {
        config.value.x = 0;
        config.value.y = halfCycle;
      } else if (config.value.y >= cycle) {
        config.value.y = config.value.y - cycle;
      }

      textureMatrix.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0,
      );
      textureMatrix.multiply(camera.projectionMatrix);
      textureMatrix.multiply(camera.matrixWorldInverse);
      textureMatrix.multiply(water.matrixWorld);

      water.visible = false;
      reflector.matrixWorld.copy(water.matrixWorld);
      refractor.matrixWorld.copy(water.matrixWorld);
      reflector.onBeforeRender(renderer, scene, camera);
      refractor.onBeforeRender(renderer, scene, camera);
      water.visible = true;
    } finally {
      for (const obj of hidden) obj.visible = true;
      envPassDepth -= 1;
    }
  };

  const ortho = makeOrthoProxy(def.width, def.height, def.color, 0.7);
  ortho.visible = false;

  const root = new THREE.Group();
  root.add(water);
  root.add(ortho);
  root.userData.bbEnvKind = 'water2';
  root.userData.bbEnvPerspectiveMesh = water;
  root.userData.bbEnvOrthoMesh = ortho;

  return {
    root,
    kind: 'water2',
    dispose: () => {
      reflector.dispose?.();
      refractor.dispose?.();
      // geo shared with reflector/refractor — dispose once
      geo.dispose?.();
      material.dispose?.();
      if (normal0) disposeOwnedTexture(normal0);
      if (normal1 && normal1 !== normal0) disposeOwnedTexture(normal1);
      if (!normal0) disposeOwnedTexture(n0);
      ortho.geometry?.dispose?.();
      ortho.material?.dispose?.();
    },
  };
}

async function createWaterSimple(def, rt, resolveUrl, maxAniso) {
  const geo = makePlane(def.width, def.height);
  const normals = await loadOptionalMap(def.normalMap0Id, resolveUrl, maxAniso);
  const waterNormals = normals || makeFlatNormalTexture();
  if (!normals) markOwnedGpuResource(waterNormals);

  const water = new Water(geo, {
    textureWidth: rt,
    textureHeight: rt,
    waterNormals,
    sunDirection: new THREE.Vector3(def.sunDirection.x, def.sunDirection.y, def.sunDirection.z),
    sunColor: def.sunColor,
    waterColor: def.color,
    distortionScale: def.distortionScale,
    alpha: def.opacity,
    fog: true,
    clipBias: def.clipBias,
  });

  // Three Water.js keeps its WebGLRenderTarget in a constructor closure and has no
  // .dispose(). Capture the RT on first draw so teardown can free it (C5 / F8).
  let mirrorRt = null;
  const rawObr = water.onBeforeRender?.bind(water);
  if (rawObr) {
    water.onBeforeRender = function captureMirrorRt(renderer, scene, camera) {
      if (!mirrorRt && renderer?.setRenderTarget) {
        const setRT = renderer.setRenderTarget.bind(renderer);
        renderer.setRenderTarget = (target, ...args) => {
          if (target?.isWebGLRenderTarget && target.texture) mirrorRt = target;
          return setRT(target, ...args);
        };
        try {
          return rawObr(renderer, scene, camera);
        } finally {
          renderer.setRenderTarget = setRT;
        }
      }
      return rawObr(renderer, scene, camera);
    };
  }
  wrapEnvPass(water);
  const ortho = makeOrthoProxy(def.width, def.height, def.color, 0.7);
  ortho.visible = false;

  const root = new THREE.Group();
  root.add(water);
  root.add(ortho);
  root.userData.bbEnvKind = 'water';
  root.userData.bbEnvPerspectiveMesh = water;
  root.userData.bbEnvOrthoMesh = ortho;

  // Drive Water.js time uniform for animation.
  let t0 = performance.now();
  root.userData.bbEnvTick = () => {
    const u = water.material?.uniforms;
    if (!u?.time) return;
    u.time.value = (performance.now() - t0) * 0.001 * Math.max(0.1, def.flowSpeed * 30);
  };

  let disposed = false;
  return {
    root,
    kind: 'water',
    dispose: () => {
      // Exactly-once — holder bbEnvDispose may be invoked once; abandon paths
      // also call dispose explicitly (C5 acceptance).
      if (disposed) return;
      disposed = true;
      try { mirrorRt?.dispose?.(); } catch { /* ignore */ }
      mirrorRt = null;
      water.geometry?.dispose?.();
      water.material?.dispose?.();
      if (normals) disposeOwnedTexture(normals);
      else disposeOwnedTexture(waterNormals);
      ortho.geometry?.dispose?.();
      ortho.material?.dispose?.();
    },
  };
}

function createReflector(def, rt) {
  const geo = makePlane(def.width, def.height);
  const reflector = new Reflector(geo, {
    color: def.color,
    textureWidth: rt,
    textureHeight: rt,
    clipBias: def.clipBias,
    multisample: def.multisample,
  });
  wrapEnvPass(reflector);
  const ortho = makeOrthoProxy(def.width, def.height, def.color, 1);
  ortho.visible = false;

  const root = new THREE.Group();
  root.add(reflector);
  root.add(ortho);
  root.userData.bbEnvKind = 'reflector';
  root.userData.bbEnvPerspectiveMesh = reflector;
  root.userData.bbEnvOrthoMesh = ortho;

  return {
    root,
    kind: 'reflector',
    dispose: () => {
      reflector.geometry?.dispose?.();
      reflector.material?.dispose?.();
      reflector.dispose?.();
      ortho.geometry?.dispose?.();
      ortho.material?.dispose?.();
    },
  };
}

function createRefractor(def, rt) {
  const geo = makePlane(def.width, def.height);
  const refractor = new Refractor(geo, {
    color: def.color,
    textureWidth: rt,
    textureHeight: rt,
    clipBias: def.clipBias,
    multisample: def.multisample,
  });
  wrapEnvPass(refractor);
  const ortho = makeOrthoProxy(def.width, def.height, def.color, 0.85);
  ortho.visible = false;

  const root = new THREE.Group();
  root.add(refractor);
  root.add(ortho);
  root.userData.bbEnvKind = 'refractor';
  root.userData.bbEnvPerspectiveMesh = refractor;
  root.userData.bbEnvOrthoMesh = ortho;

  return {
    root,
    kind: 'refractor',
    dispose: () => {
      refractor.geometry?.dispose?.();
      refractor.material?.dispose?.();
      refractor.dispose?.();
      ortho.geometry?.dispose?.();
      ortho.material?.dispose?.();
    },
  };
}

async function createSprite(def, resolveUrl, maxAniso) {
  const map = await loadOptionalMap(def.mapId, resolveUrl, maxAniso, THREE.SRGBColorSpace);
  const mat = new THREE.SpriteMaterial({
    map: map || null,
    color: new THREE.Color(def.color),
    opacity: def.opacity,
    transparent: def.opacity < 0.999 || Boolean(map),
    sizeAttenuation: def.sizeAttenuation,
    rotation: THREE.MathUtils.degToRad(def.spriteRotation),
    fog: def.fog,
    depthTest: def.depthTest,
    depthWrite: def.depthWrite,
  });
  markOwnedGpuResource(mat);
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(def.center.x, def.center.y);
  sprite.scale.set(toMeters(def.width), toMeters(def.height), 1);
  sprite.userData.bbEnvKind = 'sprite';
  // Authoring billboard — not an editor-only helper icon.
  sprite.userData.bbAuthoredBillboard = true;

  return {
    root: sprite,
    kind: 'sprite',
    dispose: () => {
      mat.dispose?.();
      if (map) disposeOwnedTexture(map);
    },
  };
}

function createSky(def) {
  const sky = createProceduralSky();
  sky.scale.setScalar(def.skyScale);
  const uniforms = sky.material.uniforms;
  const syncSky = (next = def) => {
    uniforms.turbidity.value = next.turbidity;
    uniforms.rayleigh.value = next.rayleigh;
    uniforms.mieCoefficient.value = next.mieCoefficient;
    uniforms.mieDirectionalG.value = next.mieDirectionalG;
    const phi = THREE.MathUtils.degToRad(90 - next.elevation);
    const theta = THREE.MathUtils.degToRad(next.azimuth);
    const sun = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    uniforms.sunPosition.value.copy(sun);
    applySkyLookUniforms(uniforms, next);
  };
  syncSky(def);
  sky.userData.bbEnvKind = 'sky';
  sky.userData.bbPlaceableSky = true;
  sky.name = 'PlaceableSky';

  return {
    root: sky,
    kind: 'sky',
    syncSky,
    dispose: () => {
      sky.geometry?.dispose?.();
      sky.material?.dispose?.();
    },
  };
}

/**
 * Local reflection probe: chrome sphere proxy (Skybox-preview style) + CubeCamera capture.
 * Nearby materials receive this cube map via assignReflectionProbeEnvMaps.
 *
 * Pivot is the sphere centre (gizmo in the middle). Upright placement lifts the actor by
 * the sphere radius so the ball sits on the floor instead of burying the CubeCamera.
 */
function createReflectionProbe(def, rt) {
  const influenceRadiusM = toMeters(def.influenceRadius);
  // Visible chrome ball — width is diameter in editor units (factory default 100 eu = 1 m).
  const proxyRadiusM = toMeters(Math.max(20, def.width || 100) / 2);

  const cubeRT = new THREE.WebGLCubeRenderTarget(rt, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  markOwnedGpuResource(cubeRT);

  const near = Math.max(0.08, proxyRadiusM * 0.25);
  const far = Math.max(50, influenceRadiusM * 8);
  const cubeCamera = new THREE.CubeCamera(near, far, cubeRT);

  // Chrome look like Skybox preview. Always sample scene.environment for the proxy —
  // never the local cube RT (local captures can be dark indoors and read as a black ball).
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(def.color || '#ffffff'),
    metalness: 1,
    roughness: 0.04,
    envMap: null,
    envMapIntensity: 1,
  });
  markOwnedGpuResource(mat);
  const geo = new THREE.SphereGeometry(proxyRadiusM, 48, 32);
  markOwnedGpuResource(geo);
  const sphere = new THREE.Mesh(geo, mat);
  sphere.userData.pickable = true;
  sphere.userData.bbProbeProxy = true;

  const root = new THREE.Group();
  root.add(sphere);
  root.add(cubeCamera);
  root.userData.bbEnvKind = 'reflectionProbe';
  root.userData.bbReflectionProbe = true;
  root.userData.bbProbeRadiusM = influenceRadiusM;
  // Assignment only after a successful CubeCamera update (see bbProbeReady).
  root.userData.bbProbeCubeTexture = null;
  root.userData.bbProbeReady = false;
  root.userData.bbProbeUpdateMode = def.updateMode === 'once' ? 'once' : 'realtime';
  root.userData.bbProbeProxyMesh = sphere;

  let capturedOnce = false;
  let warmupTicks = 0;
  // Frames since the last capture. Realtime probes capture every `throttleFrames`, subject to
  // the shared per-tick budget (see tickEnvironmentVisuals); the starvation value lets the
  // budget go to the probe that has waited longest.
  let sinceCapture = 0;
  const throttleFrames = REALTIME_PROBE_THROTTLE_FRAMES;
  const isOnce = root.userData.bbProbeUpdateMode === 'once';

  /** Capture again on the next tick (Recapture button, or after the room changed). */
  root.userData.bbProbeRecapture = () => {
    capturedOnce = false;
    warmupTicks = ONCE_PROBE_WARMUP_TICKS;
    sinceCapture = throttleFrames;
  };
  root.userData.bbProbeStarvation = 0;

  root.userData.bbEnvTick = (_dt, ctx = {}) => {
    const renderer = ctx.renderer;
    const scene = ctx.scene;
    if (!renderer || !scene) return;

    // A zero realtime budget (Low quality) turns realtime probes into Once probes: one capture, then still.
    if (isOnce || ctx.staticProbes) {
      if (capturedOnce) {
        // Keep showing the last capture on the chrome ball.
        if (mat.envMap !== cubeRT.texture) {
          mat.envMap = cubeRT.texture;
          mat.needsUpdate = true;
        }
        return;
      }
      // Let async meshes and textures arrive before the single capture, otherwise a probe
      // placed during level load photographs an empty room.
      warmupTicks += 1;
      if (warmupTicks < ONCE_PROBE_WARMUP_TICKS) return;
    } else {
      sinceCapture += 1;
      root.userData.bbProbeStarvation = sinceCapture;
      if (sinceCapture < throttleFrames) return;
      const budget = ctx.probeBudget;
      if (budget) {
        if (budget.remaining <= 0) return;
        budget.remaining -= 1;
      }
    }
    sinceCapture = 0;
    root.userData.bbProbeStarvation = 0;

    const hidden = [];
    scene.traverse((obj) => {
      if (!obj.visible) return;
      if (
        obj.userData?.bbProbeProxy
        || obj.userData?.bbReflectionProbe
        || obj.isReflector
        || obj.isRefractor
        || obj.isWater
      ) {
        hidden.push(obj);
        obj.visible = false;
      }
    });
    // Keep this probe's CubeCamera path active; only the proxy sphere stays hidden.
    root.visible = true;
    if (sphere) sphere.visible = false;

    // CubeCamera does not sample scene.environment; use it as background so empty
    // directions are not cleared to black when the level has no sky mesh.
    const prevBackground = scene.background;
    if (!scene.background && scene.environment) {
      scene.background = scene.environment;
    }

    envPassDepth += 1;
    try {
      cubeCamera.update(renderer, scene);
      capturedOnce = true;
      root.userData.bbProbeCubeTexture = cubeRT.texture;
      root.userData.bbProbeReady = true;
      // Chrome ball shows the local room capture (Skybox-preview mirror-ball look).
      if (mat.envMap !== cubeRT.texture) {
        mat.envMap = cubeRT.texture;
        mat.needsUpdate = true;
      }
    } finally {
      scene.background = prevBackground;
      envPassDepth -= 1;
      for (const obj of hidden) obj.visible = true;
      if (sphere) sphere.visible = true;
    }
  };

  let disposed = false;
  return {
    root,
    kind: 'reflectionProbe',
    dispose: () => {
      if (disposed) return;
      disposed = true;
      root.userData.bbEnvTick = null;
      root.userData.bbProbeCubeTexture = null;
      root.userData.bbProbeReady = false;
      try { cubeRT.dispose?.(); } catch { /* ignore */ }
      geo.dispose?.();
      mat.dispose?.();
    },
  };
}

/**
 * A Skybox actor draws nothing itself: its asset is applied by WorldEnvironmentController
 * through the scene override in skyboxActorRule.js. The empty group only keeps the actor in the scene graph.
 */
/**
 * Planar Reflector actor: no geometry. It carries its bound-surface definition so the
 * PlanarFloorReflectorManager (which scans the scene each sync) can build the Reflector on
 * the target surface. Disabled actors keep the marker but are skipped by the manager.
 */
function createPlanarReflectorMarker(def, comp) {
  const root = new THREE.Group();
  root.name = 'PlanarReflectorActor';
  root.userData.bbEnvKind = 'planarReflector';
  root.userData.bbPlanarReflectorDef = {
    targetActorId: def.targetActorId,
    surfaceId: def.surfaceId,
    mix: def.planarMix,
    resolutionScale: def.planarResolutionScale,
    updateInterval: def.planarUpdateInterval,
    cullDistanceM: def.planarCullDistance > 0 ? toMeters(def.planarCullDistance) : 0,
    enabled: def.planarEnabled && comp?.enabled !== false,
    migrated: def.migrated,
  };
  return {
    root,
    kind: 'planarReflector',
    dispose: () => {},
  };
}

function createSkyboxActorMarker() {
  const root = new THREE.Group();
  root.name = 'SkyboxActor';
  root.userData.bbEnvKind = 'skybox';
  return {
    root,
    kind: 'skybox',
    dispose: () => {},
  };
}

async function createDecal(def, options, resolveUrl, maxAniso) {
  const root = new THREE.Group();
  root.userData.bbEnvKind = 'decal';

  const map = await loadOptionalMap(def.mapId, resolveUrl, maxAniso, THREE.SRGBColorSpace);
  const mat = new THREE.MeshStandardMaterial({
    map: map || null,
    color: new THREE.Color(def.color),
    transparent: true,
    opacity: def.opacity,
    depthTest: def.depthTest,
    depthWrite: def.depthWrite,
    polygonOffset: def.polygonOffset,
    polygonOffsetFactor: def.polygonOffsetFactor,
    polygonOffsetUnits: def.polygonOffsetUnits,
    side: THREE.DoubleSide,
  });
  markOwnedGpuResource(mat);

  // Placeholder plane until target mesh is resolved in SceneView.
  const placeholder = new THREE.Mesh(
    makePlane(def.decalSize.x, def.decalSize.y),
    mat,
  );
  placeholder.userData.bbDecalPlaceholder = true;
  root.add(placeholder);
  root.userData.bbDecalMaterial = mat;
  root.userData.bbDecalDef = def;

  return {
    root,
    kind: 'decal',
    material: mat,
    dispose: () => {
      mat.dispose?.();
      if (map) disposeOwnedTexture(map);
      root.traverse((o) => {
        if (o.geometry && o.userData?.bbOwnedDecalGeo) o.geometry.dispose?.();
      });
    },
  };
}

/**
 * Project / rebuild DecalGeometry onto a target mesh (world-space projector).
 * @param {THREE.Object3D} decalRoot
 * @param {THREE.Mesh} targetMesh
 * @param {THREE.Vector3} worldPos
 * @param {THREE.Euler} worldOrient
 * @param {{ x:number,y:number,z:number }} sizeEu
 */
export function rebuildDecalGeometry(decalRoot, targetMesh, worldPos, worldOrient, sizeEu) {
  if (!decalRoot || !targetMesh?.isMesh) return false;
  const mat = decalRoot.userData.bbDecalMaterial;
  if (!mat) return false;

  // Remove previous projected mesh / placeholder.
  const stale = [...decalRoot.children];
  for (const child of stale) {
    decalRoot.remove(child);
    if (child.geometry && (child.userData.bbOwnedDecalGeo || child.userData.bbDecalPlaceholder)) {
      child.geometry.dispose?.();
    }
  }

  const size = new THREE.Vector3(
    toMeters(sizeEu.x),
    toMeters(sizeEu.y),
    toMeters(sizeEu.z),
  );
  let geo;
  try {
    geo = new DecalGeometry(targetMesh, worldPos, worldOrient, size);
  } catch {
    return false;
  }
  markOwnedGpuResource(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.bbOwnedDecalGeo = true;
  mesh.userData.pickable = true;
  // Decal vertices are in target mesh local space — parent under target? 
  // DecalGeometry returns geometry in mesh local space. Attach to target's parent
  // with same matrix as target, OR add to target.
  // Official examples parent decal in scene with identity and use mesh-local verts
  // when mesh is at origin. Safer: add as child of target mesh.
  targetMesh.add(mesh);
  mesh.userData.bbDecalDetached = true;
  decalRoot.userData.bbDecalMesh = mesh;
  decalRoot.userData.bbDecalHost = targetMesh;
  return true;
}

function makeFlatNormalTexture() {
  const data = new Uint8Array([128, 128, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  return tex;
}

/** Toggle perspective RT meshes vs ortho proxies for one env root. */
export function setEnvironmentPerspectiveVisible(root, perspective) {
  if (!root) return;
  const persp = root.userData.bbEnvPerspectiveMesh;
  const ortho = root.userData.bbEnvOrthoMesh;
  if (persp) persp.visible = perspective;
  if (ortho) ortho.visible = !perspective;
  if (root.userData.bbPlaceableSky) {
    root.visible = perspective;
  }
}

const _tickers = [];
const _probeTickers = [];
const _probeObjects = [];
const _meshCandidates = [];
/** scene -> how many materials currently carry a probe envMap (lets us skip idle work). */
const _assignedProbeMaterials = new WeakMap();

/**
 * One traversal for everything the environment tick needs: tick callbacks, reflection probe
 * roots and mesh candidates for probe assignment. (Previously three traversals per tick.)
 * Results land in module scratch arrays, valid until the next call.
 */
function collectEnvironmentTargets(scene, { wantMeshes }) {
  _tickers.length = 0;
  _probeTickers.length = 0;
  _probeObjects.length = 0;
  _meshCandidates.length = 0;
  scene.traverse((obj) => {
    const ud = obj.userData;
    if (typeof ud?.bbEnvTick === 'function') {
      if (ud.bbReflectionProbe) _probeTickers.push(obj);
      else _tickers.push(obj);
    }
    if (ud?.bbReflectionProbe) {
      _probeObjects.push(obj);
    } else if (wantMeshes && obj.isMesh && !ud?.bbProbeProxy && !ud?.editorOnly) {
      _meshCandidates.push(obj);
    }
  });
}

/**
 * Tick env animations and (when renderer is provided) refresh reflection probes
 * then assign nearest probe cube maps to materials.
 *
 * Realtime probes share a per-tick capture budget (MAX_REALTIME_PROBE_CAPTURES_PER_TICK) and
 * the probe that has waited longest goes first, so N probes cost N/budget captures per tick
 * rather than N.
 * @param {THREE.Scene} scene
 * @param {number} [dt]
 * maxRealtimeProbeCaptures: 0 makes realtime probes capture once and then hold, like Once probes.
 * @param {{ renderer?: THREE.WebGLRenderer, maxRealtimeProbeCaptures?: number }} [options]
 */
export function tickEnvironmentVisuals(scene, dt, options = {}) {
  if (!scene) return;
  const renderer = options.renderer || null;
  const budgetCap = Number.isFinite(options.maxRealtimeProbeCaptures)
    ? Math.max(0, Math.floor(options.maxRealtimeProbeCaptures))
    : MAX_REALTIME_PROBE_CAPTURES_PER_TICK;
  const ctx = {
    renderer,
    scene,
    dt,
    probeBudget: { remaining: budgetCap },
    staticProbes: budgetCap === 0,
  };
  const assigned = _assignedProbeMaterials.get(scene) || 0;
  collectEnvironmentTargets(scene, { wantMeshes: Boolean(renderer) });

  for (const obj of _tickers) obj.userData.bbEnvTick(dt, ctx);
  if (_probeTickers.length > 1) {
    _probeTickers.sort(
      (a, b) => (b.userData.bbProbeStarvation || 0) - (a.userData.bbProbeStarvation || 0),
    );
  }
  for (const obj of _probeTickers) obj.userData.bbEnvTick(dt, ctx);

  if (renderer) {
    assignProbesToMeshes(scene, _probeObjects, _meshCandidates, assigned);
  }
}

/** Ask Once probes to capture again (all probes, or only those under `actorId`). */
export function recaptureReflectionProbes(scene, actorId = null) {
  if (!scene) return 0;
  let count = 0;
  scene.traverse((obj) => {
    if (!obj.userData?.bbReflectionProbe) return;
    if (actorId) {
      let cur = obj;
      let owned = false;
      while (cur) {
        if (cur.userData?.actorId === actorId) {
          owned = true;
          break;
        }
        cur = cur.parent;
      }
      if (!owned) return;
    }
    if (typeof obj.userData.bbProbeRecapture === 'function') {
      obj.userData.bbProbeRecapture();
      count += 1;
    }
  });
  return count;
}

const _probePos = new THREE.Vector3();
const _meshPos = new THREE.Vector3();

/**
 * For each MeshStandard/Physical material, assign the nearest
 * probe cube map whose influence sphere contains the mesh. Outside all probes,
 * clear a previously assigned probe envMap so scene.environment applies again.
 */
export function assignReflectionProbeEnvMaps(scene) {
  if (!scene) return;
  const assigned = _assignedProbeMaterials.get(scene) || 0;
  collectEnvironmentTargets(scene, { wantMeshes: true });
  assignProbesToMeshes(scene, _probeObjects, _meshCandidates, assigned);
}

function assignProbesToMeshes(scene, probeObjects, meshes, previouslyAssigned) {
  const probes = [];
  for (const obj of probeObjects) {
    // Skip until CubeCamera has filled the RT — empty cubes are black and
    // turn glossy floors into black panels inside the influence radius.
    if (!obj.userData.bbProbeReady) continue;
    const tex = obj.userData.bbProbeCubeTexture;
    if (!tex) continue;
    obj.getWorldPosition(_probePos);
    probes.push({
      x: _probePos.x,
      y: _probePos.y,
      z: _probePos.z,
      radiusM: obj.userData.bbProbeRadiusM || 2,
      tex,
    });
  }
  // Nothing to assign and nothing left to clear: skip the per-mesh world-position pass.
  if (!probes.length && !previouslyAssigned) return;

  let assignedNow = 0;
  for (const obj of meshes) {
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let worldPosReady = false;
    for (const mat of mats) {
      if (!mat || !('envMap' in mat)) continue;
      // Materials that opt out of environment lighting have envMapIntensity 0, so an
      // assigned probe is invisible for them. Skip helper mats without standard lighting.
      if (!mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial) continue;

      if (!worldPosReady) {
        obj.getWorldPosition(_meshPos);
        worldPosReady = true;
      }

      let bestTex = null;
      let bestDist = Infinity;
      for (const p of probes) {
        const dx = _meshPos.x - p.x;
        const dy = _meshPos.y - p.y;
        const dz = _meshPos.z - p.z;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d <= p.radiusM && d < bestDist) {
          bestDist = d;
          bestTex = p.tex;
        }
      }

      if (bestTex) {
        if (mat.envMap !== bestTex) {
          mat.envMap = bestTex;
          mat.needsUpdate = true;
        }
        mat.userData.bbProbeEnvAssigned = true;
        assignedNow += 1;
      } else if (mat.userData?.bbProbeEnvAssigned) {
        mat.envMap = null;
        mat.needsUpdate = true;
        mat.userData.bbProbeEnvAssigned = false;
      }
    }
  }
  _assignedProbeMaterials.set(scene, assignedNow);
}
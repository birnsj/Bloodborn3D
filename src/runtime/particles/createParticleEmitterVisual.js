import * as THREE from 'three';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { createParticleSim } from '../../particles/particleSim.js';
import { resolveRenderQuality } from '../../core/renderQuality.js';
import { flipbookSitsOnCellBottom, flipbookVisibleBottomGap } from '../../particles/particleFlipbookAnchor.js';

function createSoftDiscTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function blendingFor(blending) {
  if (blending === 'multiply') return THREE.MultiplyBlending;
  if (blending === 'normal') return THREE.NormalBlending;
  return THREE.AdditiveBlending;
}

/**
 * True when the picture is fully opaque and its corners are black.
 * Those maps carry the effect on a black matte, so Normal blending draws a square.
 */
export function textureHasOpaqueBlackMatte(rgba, width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!rgba || w < 1 || h < 1 || rgba.length < w * h * 4) return false;
  const last = (w * h - 1) * 4;
  for (let i = 3; i <= last; i += 4) {
    if (rgba[i] < 250) return false;
  }
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, last];
  return corners.every((i) => rgba[i] <= 8 && rgba[i + 1] <= 8 && rgba[i + 2] <= 8);
}

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute float size;
attribute float angle;
attribute vec4 particleColor;
attribute vec4 uvRect;
varying vec4 vColor;
varying vec4 vUvRect;
varying float vAngle;
uniform float uPixelRatio;
uniform float uSizeAttenuation;
uniform float uSizeScale;
uniform float uBottomAnchor;
uniform float uBottomGap;
uniform float uViewportHeight;
uniform float uPointSizeMax;
uniform float uCellAspect;
uniform float uWorldSize;
void main() {
  vColor = particleColor;
  vUvRect = uvRect;
  vAngle = angle;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float viewDist = max(0.0001, -mvPosition.z);
  float atten = uSizeAttenuation > 0.5
    ? (uSizeScale / max(0.35, viewDist))
    : uSizeScale;
  float px = size * atten * uPixelRatio;
  // Held effects sit close to the eye, so size is a true width in meters.
  if (uWorldSize > 0.5) px = size * projectionMatrix[1][1] * 0.5 * uViewportHeight / viewDist;
  float pointMax = max(uPointSizeMax, 1.5);
  // The GPU clamps point size. Lift with the drawn size, or a close camera
  // keeps raising the sprite after the sprite itself has stopped growing.
  gl_PointSize = size > 0.0001 ? min(max(px, 1.5), pointMax) : 0.0;
  gl_Position = projectionMatrix * mvPosition;
  // Ground flipbooks keep the solid base on the particle. The point is
  // screen-aligned, so the lift is a screen-space shift of the cell centre.
  if (uBottomAnchor > 0.5 && size > 0.0001 && uViewportHeight > 0.0) {
    float aspect = max(uCellAspect, 0.0001);
    float cellPx = aspect > 1.0 ? gl_PointSize / aspect : gl_PointSize;
    float gap = clamp(uBottomGap, 0.0, 0.45);
    gl_Position.y += cellPx * (1.0 - 2.0 * gap) * gl_Position.w / uViewportHeight;
  }
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D map;
uniform float uCellAspect;
varying vec4 vColor;
varying vec4 vUvRect;
varying float vAngle;
void main() {
  // Match Three.js points: PointCoord y runs top to bottom, flipY textures expect the opposite.
  vec2 pc = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - vec2(0.5);
  float aspect = max(uCellAspect, 0.0001);
  // Points are square. Keep a tall or wide cell from stretching to fill that square.
  if (aspect < 1.0) pc.x /= aspect;
  else if (aspect > 1.0) pc.y *= aspect;
  if (abs(pc.x) > 0.5 || abs(pc.y) > 0.5) discard;
  float s = sin(vAngle);
  float c = cos(vAngle);
  vec2 rp = vec2(c * pc.x - s * pc.y, s * pc.x + c * pc.y) + vec2(0.5);
  if (rp.x < 0.0 || rp.x > 1.0 || rp.y < 0.0 || rp.y > 1.0) discard;
  vec2 uv = mix(vUvRect.xy, vUvRect.zw, rp);
  vec4 tex = texture2D(map, uv);
  vec4 outColor = tex * vColor;
  if (outColor.a < 0.02) discard;
  gl_FragColor = outColor;
  #include <fog_fragment>
}
`;

function readTextureRgba(mapTex) {
  const image = mapTex?.image;
  const width = Number(image?.width) || 0;
  const height = Number(image?.height) || 0;
  if (!(width > 0 && height > 0) || typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0);
    return { width, height, rgba: ctx.getImageData(0, 0, width, height).data };
  } catch {
    return null;
  }
}

/** Cell width / height for the texture a particle draws. Square cells stay 1. */
export function particleCellAspect(mapTex, flipbook) {
  const width = Number(mapTex?.image?.width) || 0;
  const height = Number(mapTex?.image?.height) || 0;
  if (!(width > 0 && height > 0)) return 1;
  const columns = Math.max(1, Number(flipbook?.columns) || 1);
  const rows = Math.max(1, Number(flipbook?.rows) || 1);
  return (width / columns) / (height / rows);
}

async function loadMapTexture(texId, resolveTextureUrl, softTex) {
  if (!texId || !resolveTextureUrl) return { mapTex: softTex, ownedMap: false };
  const url = resolveTextureUrl(texId);
  if (!url) return { mapTex: softTex, ownedMap: false };
  try {
    const tex = await new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, resolve, undefined, reject);
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    return { mapTex: tex, ownedMap: true };
  } catch {
    return { mapTex: softTex, ownedMap: false };
  }
}

function buildEmitterPoints(em, effectSeed, quality, resolveTextureUrl, softTex, getWorldMatrix, editMode, held) {
  const single = normalizeParticleSystemDefinition({
    seed: effectSeed,
    emitters: [em],
  });
  // Editor preview: keep authored timing, but ensure burst-only layers still seed visible
  // particles (AI one-shots often ship emissionRate 0).
  const previewDef = {
    ...single,
    emitters: single.emitters.map((e) => ({
      ...e,
      // World-space in a parentless preview group is identity — prefer local so Points
      // stay attached if the inverse-parent path races the first frames.
      simulationSpace: editMode || held ? 'local' : e.simulationSpace,
      burstCount: held ? e.burstCount : Math.max(
        e.burstCount,
        Math.min(24, Math.round(e.emissionRate * 0.35) || 12),
      ),
    })),
  };
  const previewEm = previewDef.emitters[0];
  const sim = createParticleSim(previewDef, {
    particleMax: quality.particleMax,
    emitterMax: 1,
    getWorldMatrix: previewEm?.simulationSpace === 'world' ? getWorldMatrix : null,
    restartOneShots: editMode === true,
    varyOnReset: held,
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(sim.positions, 3));
  geometry.setAttribute('particleColor', new THREE.BufferAttribute(sim.colors, 4));
  geometry.setAttribute('size', new THREE.BufferAttribute(sim.sizes, 1));
  geometry.setAttribute('angle', new THREE.BufferAttribute(sim.angles, 1));
  geometry.setAttribute('uvRect', new THREE.BufferAttribute(sim.uvRects, 4));

  // Default full-quad UV until first tick
  for (let i = 0; i < sim.maxParticles; i += 1) {
    sim.uvRects[i * 4] = 0;
    sim.uvRects[i * 4 + 1] = 0;
    sim.uvRects[i * 4 + 2] = 1;
    sim.uvRects[i * 4 + 3] = 1;
  }

  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        map: { value: softTex },
        uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
        uSizeAttenuation: { value: em.sizeAttenuation !== false ? 1 : 0 },
        uSizeScale: { value: 280 },
        uCellAspect: { value: 1 },
        uBottomAnchor: { value: 0 },
        uBottomGap: { value: 0 },
        uViewportHeight: { value: 1 },
        uPointSizeMax: { value: 1024 },
        uWorldSize: { value: held && em.sizeAttenuation !== false ? 1 : 0 },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: em.depthWrite === true,
    depthTest: true,
    blending: blendingFor(em.blending),
    toneMapped: false,
    // Match Level / World fog (THREE injects fog uniforms when scene.fog is set).
    fog: true,
  });

  const points = new THREE.Points(geometry, material);
  if (held) {
    material.fog = false;
    const viewport = new THREE.Vector4();
    points.onBeforeRender = (renderer) => {
      material.uniforms.uViewportHeight.value = renderer.getCurrentViewport(viewport).w;
    };
  }
  points.frustumCulled = false;
  points.userData.pickable = false;
  // World-space emitters: detach from actor transform by inverse-parent each frame.
  points.userData.bbParticleSim = sim;
  points.userData.bbParticleWorld = previewEm?.simulationSpace === 'world';

  return {
    points, geometry, material, sim, texId: em.textureAssetId, flipbook: em.flipbook, blending: em.blending,
  };
}

/**
 * Build a live Points visual for a ParticleEmitterComponent (V2 multi-emitter).
 * @param {object} def normalized ParticleSystemDefinition
 * @param {{
 *   resolveTextureUrl?: (id: string) => string|null,
 *   qualityId?: string,
 *   editMode?: boolean,
 *   held?: boolean, first-person effect: authored bursts, local space, meter sizes, manual `advance`
 * }} [opts]
 * @returns {Promise<{ root: THREE.Object3D, kind: string, dispose: () => void }>}
 */
export async function createParticleEmitterVisual(def, opts = {}) {
  const nextDef = normalizeParticleSystemDefinition(def || {});
  const quality = resolveRenderQuality(opts.qualityId, { editMode: opts.editMode === true });
  const softTex = createSoftDiscTexture();

  const root = new THREE.Group();
  root.userData.bbParticleEmitter = true;

  const getWorldMatrix = () => root.matrixWorld;

  const layers = [];
  const emitters = nextDef.emitters.filter((e) => e.enabled).slice(0, quality.particleEmitterMax);
  for (const em of emitters) {
    layers.push(buildEmitterPoints(
      em,
      nextDef.seed,
      quality,
      opts.resolveTextureUrl,
      softTex,
      getWorldMatrix,
      opts.editMode === true,
      opts.held === true,
    ));
  }

  await Promise.all(layers.map(async (layer) => {
    const { mapTex, ownedMap } = await loadMapTexture(
      layer.texId,
      opts.resolveTextureUrl,
      softTex,
    );
    layer.material.uniforms.map.value = mapTex;
    layer.material.uniforms.uCellAspect.value = particleCellAspect(mapTex, layer.flipbook);
    const pixels = readTextureRgba(mapTex);
    // An authored Normal still draws these sheets. Once the map proves it is an
    // opaque black matte, composite it additively so the square does not cover the scene.
    if (
      pixels
      && layer.blending !== 'additive'
      && textureHasOpaqueBlackMatte(pixels.rgba, pixels.width, pixels.height)
    ) {
      layer.material.blending = THREE.AdditiveBlending;
      layer.material.needsUpdate = true;
    }
    const bottom = pixels
      ? flipbookSitsOnCellBottom(pixels.rgba, pixels.width, pixels.height, layer.flipbook)
      : false;
    layer.material.uniforms.uBottomAnchor.value = bottom ? 1 : 0;
    layer.material.uniforms.uBottomGap.value = bottom && pixels
      ? flipbookVisibleBottomGap(pixels.rgba, pixels.width, pixels.height, layer.flipbook)
      : 0;
    layer.ownedMap = ownedMap;
    layer.mapTex = mapTex;
    root.add(layer.points);
  }));

  // World-space: keep points in world by countering parent each tick.
  const _inv = new THREE.Matrix4();
  let lastT = performance.now();
  if (!opts.held) root.userData.bbEnvTick = (_dt, ctx = {}) => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastT) * 0.001));
    lastT = now;
    const bufferH = Number(ctx.renderer?.domElement?.height) || 0;
    const gl = ctx.renderer?.getContext?.();
    const pointMax = gl ? Number(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1]) || 0 : 0;
    root.updateWorldMatrix(true, false);
    for (const layer of layers) {
      if (bufferH > 0) layer.material.uniforms.uViewportHeight.value = bufferH;
      if (pointMax > 0) layer.material.uniforms.uPointSizeMax.value = pointMax;
      layer.sim.update(dt);
      if (layer.points.userData.bbParticleWorld) {
        _inv.copy(root.matrixWorld).invert();
        layer.points.matrix.copy(_inv);
        layer.points.matrixAutoUpdate = false;
        layer.points.matrixWorldNeedsUpdate = true;
      }
    }
    writeLayerBuffers();
  };

  function writeLayerBuffers() {
    for (const layer of layers) {
      layer.geometry.attributes.position.needsUpdate = true;
      layer.geometry.attributes.particleColor.needsUpdate = true;
      layer.geometry.attributes.size.needsUpdate = true;
      layer.geometry.attributes.angle.needsUpdate = true;
      layer.geometry.attributes.uvRect.needsUpdate = true;
    }
  }

  function applyWorldSpaceMatrices() {
    root.updateWorldMatrix(true, false);
    for (const layer of layers) {
      if (!layer.points.userData.bbParticleWorld) continue;
      _inv.copy(root.matrixWorld).invert();
      layer.points.matrix.copy(_inv);
      layer.points.matrixAutoUpdate = false;
      layer.points.matrixWorldNeedsUpdate = true;
    }
  }

  function seedBurst() {
    // World-space emitters bake spawn positions through root.matrixWorld.
    // Callers that move the root after create must seed again at the final pose.
    root.updateWorldMatrix(true, false);
    for (const layer of layers) {
      layer.sim.reset();
      layer.sim.update(1 / 60);
    }
    writeLayerBuffers();
    applyWorldSpaceMatrices();
    lastT = performance.now();
  }

  seedBurst();

  let disposed = false;
  return {
    root,
    kind: 'particleEmitter',
    restart: () => {
      if (disposed) return;
      seedBurst();
    },
    /** Step a `held` effect. Returns the live particle count. */
    advance: (dt) => {
      if (disposed) return 0;
      let alive = 0;
      for (const layer of layers) alive += layer.sim.update(dt).activeCount;
      writeLayerBuffers();
      return alive;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      root.userData.bbEnvTick = null;
      for (const layer of layers) {
        layer.geometry.dispose();
        layer.material.dispose();
        if (layer.ownedMap && layer.mapTex && layer.mapTex !== softTex) layer.mapTex.dispose();
      }
      softTex.dispose();
    },
  };
}

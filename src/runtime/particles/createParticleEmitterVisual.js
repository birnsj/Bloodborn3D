import * as THREE from 'three';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { createParticleSim } from '../../particles/particleSim.js';
import { resolveRenderQuality } from '../../core/renderQuality.js';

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
void main() {
  vColor = particleColor;
  vUvRect = uvRect;
  vAngle = angle;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float atten = uSizeAttenuation > 0.5
    ? (uSizeScale / max(0.35, -mvPosition.z))
    : uSizeScale;
  float px = size * atten * uPixelRatio;
  gl_PointSize = size > 0.0001 ? max(px, 1.5) : 0.0;
  gl_Position = projectionMatrix * mvPosition;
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

function buildEmitterPoints(em, effectSeed, quality, resolveTextureUrl, softTex, getWorldMatrix, editMode) {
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
      simulationSpace: editMode ? 'local' : e.simulationSpace,
      burstCount: Math.max(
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
    uniforms: {
      map: { value: softTex },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      uSizeAttenuation: { value: em.sizeAttenuation !== false ? 1 : 0 },
      uSizeScale: { value: 280 },
      uCellAspect: { value: 1 },
    },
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
  points.frustumCulled = false;
  points.userData.pickable = false;
  // World-space emitters: detach from actor transform by inverse-parent each frame.
  points.userData.bbParticleSim = sim;
  points.userData.bbParticleWorld = previewEm?.simulationSpace === 'world';

  return { points, geometry, material, sim, texId: em.textureAssetId, flipbook: em.flipbook };
}

/**
 * Build a live Points visual for a ParticleEmitterComponent (V2 multi-emitter).
 * @param {object} def normalized ParticleSystemDefinition
 * @param {{
 *   resolveTextureUrl?: (id: string) => string|null,
 *   qualityId?: string,
 *   editMode?: boolean,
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
    layer.ownedMap = ownedMap;
    layer.mapTex = mapTex;
    root.add(layer.points);
  }));

  // World-space: keep points in world by countering parent each tick.
  const _inv = new THREE.Matrix4();
  let lastT = performance.now();
  root.userData.bbEnvTick = () => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastT) * 0.001));
    lastT = now;
    root.updateWorldMatrix(true, false);
    for (const layer of layers) {
      layer.sim.update(dt);
      layer.geometry.attributes.position.needsUpdate = true;
      layer.geometry.attributes.particleColor.needsUpdate = true;
      layer.geometry.attributes.size.needsUpdate = true;
      layer.geometry.attributes.angle.needsUpdate = true;
      layer.geometry.attributes.uvRect.needsUpdate = true;
      if (layer.points.userData.bbParticleWorld) {
        _inv.copy(root.matrixWorld).invert();
        layer.points.matrix.copy(_inv);
        layer.points.matrixAutoUpdate = false;
        layer.points.matrixWorldNeedsUpdate = true;
      }
    }
  };

  for (const layer of layers) layer.sim.update(1 / 60);

  let disposed = false;
  return {
    root,
    kind: 'particleEmitter',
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

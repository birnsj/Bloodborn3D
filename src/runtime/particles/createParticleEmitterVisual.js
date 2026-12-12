import * as THREE from 'three';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { createParticleSim } from '../../particles/particleSim.js';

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
attribute float size;
attribute vec4 particleColor;
varying vec4 vColor;
uniform float uPixelRatio;
uniform float uSizeAttenuation;
uniform float uSizeScale;
void main() {
  vColor = particleColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float atten = uSizeAttenuation > 0.5
    ? (uSizeScale / max(0.35, -mvPosition.z))
    : uSizeScale;
  float px = size * atten * uPixelRatio;
  gl_PointSize = size > 0.0001 ? max(px, 1.5) : 0.0;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D map;
varying vec4 vColor;
void main() {
  vec4 tex = texture2D(map, gl_PointCoord);
  vec4 outColor = tex * vColor;
  if (outColor.a < 0.02) discard;
  gl_FragColor = outColor;
}
`;

/**
 * Build a live Points visual for a ParticleEmitterComponent.
 * @param {object} def normalized ParticleSystemDefinition
 * @param {{ resolveTextureUrl?: (id: string) => string|null }} [opts]
 * @returns {Promise<{ root: THREE.Object3D, kind: string, dispose: () => void }>}
 */
export async function createParticleEmitterVisual(def, opts = {}) {
  const nextDef = normalizeParticleSystemDefinition(def || {});
  const previewDef = {
    ...nextDef,
    burstCount: Math.max(
      nextDef.burstCount,
      Math.min(24, Math.round(nextDef.emissionRate * 0.35) || 12),
    ),
  };
  const sim = createParticleSim(previewDef);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(sim.positions, 3));
  geometry.setAttribute('particleColor', new THREE.BufferAttribute(sim.colors, 4));
  geometry.setAttribute('size', new THREE.BufferAttribute(sim.sizes, 1));

  const softTex = createSoftDiscTexture();
  let mapTex = softTex;
  let ownedMap = false;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: mapTex },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      uSizeAttenuation: { value: nextDef.sizeAttenuation !== false ? 1 : 0 },
      uSizeScale: { value: 280 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: nextDef.depthWrite === true,
    depthTest: true,
    blending: blendingFor(nextDef.blending),
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.pickable = false;

  const root = new THREE.Group();
  root.add(points);
  root.userData.bbParticleEmitter = true;

  const texId = nextDef.textureAssetId;
  if (texId && opts.resolveTextureUrl) {
    const url = opts.resolveTextureUrl(texId);
    if (url) {
      try {
        const tex = await new Promise((resolve, reject) => {
          new THREE.TextureLoader().load(url, resolve, undefined, reject);
        });
        tex.colorSpace = THREE.SRGBColorSpace;
        mapTex = tex;
        ownedMap = true;
        material.uniforms.map.value = mapTex;
      } catch {
        /* soft disc */
      }
    }
  }

  let lastT = performance.now();
  root.userData.bbEnvTick = () => {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastT) * 0.001));
    lastT = now;
    sim.update(dt);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.particleColor.needsUpdate = true;
    geometry.attributes.size.needsUpdate = true;
  };

  sim.update(1 / 60);

  let disposed = false;
  return {
    root,
    kind: 'particleEmitter',
    dispose: () => {
      if (disposed) return;
      disposed = true;
      root.userData.bbEnvTick = null;
      geometry.dispose();
      material.dispose();
      softTex.dispose();
      if (ownedMap && mapTex && mapTex !== softTex) mapTex.dispose();
    },
  };
}

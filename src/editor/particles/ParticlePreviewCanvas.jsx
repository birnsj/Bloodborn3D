import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { createParticleSim } from './particlePreviewSim.js';
import { blendingModeFromDefinition, createSoftParticleTexture } from './particleSoftTexture.js';

/** Screen-pixel scale so authored sizes (~0.05–0.2) read clearly in the preview. */
const SIZE_PX = 220;

const VERT = /* glsl */ `
attribute float size;
attribute vec4 particleColor;
varying vec4 vColor;
uniform float uPixelRatio;
uniform float uSizeAttenuation;
uniform float uSizePx;
void main() {
  vColor = particleColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  float atten = uSizeAttenuation > 0.5
    ? (uSizePx / max(0.5, -mvPosition.z))
    : uSizePx;
  float px = size * atten * uPixelRatio;
  gl_PointSize = size > 0.0001 ? max(px, 2.0) : 0.0;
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
 * Live WebGL Points preview of a particle system definition.
 */
export function ParticlePreviewCanvas({ definition = null }) {
  const hostRef = useRef(null);
  const { assetResolver } = useAssetBrowser();
  const def = normalizeParticleSystemDefinition(definition || {});
  const defKey = JSON.stringify({
    maxParticles: def.maxParticles,
    emissionRate: def.emissionRate,
    duration: def.duration,
    burstCount: def.burstCount,
    lifetime: def.lifetime,
    lifetimeRandom: def.lifetimeRandom,
    startSize: def.startSize,
    endSize: def.endSize,
    startColor: def.startColor,
    endColor: def.endColor,
    startOpacity: def.startOpacity,
    endOpacity: def.endOpacity,
    speed: def.speed,
    speedRandom: def.speedRandom,
    spread: def.spread,
    gravity: def.gravity,
    drag: def.drag,
    blending: def.blending,
    textureAssetId: def.textureAssetId,
    sizeAttenuation: def.sizeAttenuation,
    depthWrite: def.depthWrite,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1016');

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(1.8, 1.2, 2.6);
    camera.lookAt(0, 0.45, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x445566, 0.4);
    scene.add(ambient);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshStandardMaterial({ color: '#141c28', roughness: 0.95, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);

    const grid = new THREE.GridHelper(6, 12, 0x2a3548, 0x1a2230);
    grid.position.y = 0.001;
    scene.add(grid);

    const nextDef = normalizeParticleSystemDefinition(JSON.parse(defKey));
    // Seed a small burst so the first frames are never empty while rate accumulates.
    const previewDef = {
      ...nextDef,
      burstCount: Math.max(nextDef.burstCount, Math.min(24, Math.round(nextDef.emissionRate * 0.35) || 12)),
    };
    const sim = createParticleSim(previewDef);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(sim.positions, 3));
    geometry.setAttribute('particleColor', new THREE.BufferAttribute(sim.colors, 4));
    geometry.setAttribute('size', new THREE.BufferAttribute(sim.sizes, 1));

    let softTex = createSoftParticleTexture();
    let mapTex = softTex;
    let ownedMap = false;

    const material = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: mapTex },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uSizeAttenuation: { value: nextDef.sizeAttenuation !== false ? 1 : 0 },
        uSizePx: { value: SIZE_PX },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: nextDef.depthWrite === true,
      depthTest: true,
      blending: blendingModeFromDefinition(nextDef.blending),
      toneMapped: false,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    let disposed = false;
    let raf = 0;
    const clock = new THREE.Clock();

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      material.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const applyTexture = async () => {
      const id = nextDef.textureAssetId;
      if (!id) {
        mapTex = softTex;
        material.uniforms.map.value = mapTex;
        return;
      }
      const url = assetResolver?.getTextureUrl?.(id);
      if (!url) return;
      const loader = new THREE.TextureLoader();
      try {
        const tex = await new Promise((resolve, reject) => {
          loader.load(url, resolve, undefined, reject);
        });
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        if (ownedMap && mapTex && mapTex !== softTex) mapTex.dispose();
        mapTex = tex;
        ownedMap = true;
        material.uniforms.map.value = mapTex;
      } catch {
        /* keep soft disc */
      }
    };
    void applyTexture();

    // Kick one sim step so the seeded burst is in the buffers before first paint.
    sim.update(1 / 60);

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = clock.getDelta();
      sim.update(dt);
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.particleColor.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
      const t = clock.elapsedTime;
      camera.position.x = Math.sin(t * 0.25) * 2.4;
      camera.position.z = Math.cos(t * 0.25) * 2.4;
      camera.position.y = 1.15 + Math.sin(t * 0.4) * 0.12;
      camera.lookAt(0, 0.4, 0);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      contextGuard.dispose();
      scene.remove(points);
      geometry.dispose();
      material.dispose();
      softTex.dispose();
      if (ownedMap && mapTex && mapTex !== softTex) mapTex.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      grid.geometry.dispose();
      grid.material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [assetResolver, defKey]);

  return (
    <div
      ref={hostRef}
      className="bb-particle-preview"
      aria-label="Particle system preview"
    />
  );
}

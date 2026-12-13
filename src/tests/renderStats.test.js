import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  collectMaterialStats,
  collectRenderStats,
  collectShadowStats,
  createGpuTimer,
  estimateRenderTargetBytes,
  summarizeRenderTargets,
  summarizeRuns,
  summarizeSamples,
} from '../runtime/renderStats.js';

describe('renderStats frame-time summaries', () => {
  it('reports median and p95, not just the average', () => {
    const times = [...Array(95).fill(16), ...Array(5).fill(50)];
    const s = summarizeSamples(times);
    expect(s.samples).toBe(100);
    expect(s.medianMs).toBe(16);
    expect(s.p95Ms).toBe(50);
    expect(s.avgMs).toBeGreaterThan(s.medianMs);
    expect(s.medianFps).toBeCloseTo(62.5, 1);
  });

  it('ignores invalid samples and handles empty input', () => {
    expect(summarizeSamples([]).samples).toBe(0);
    expect(summarizeSamples([NaN, -1, 10, 20]).samples).toBe(2);
  });

  it('takes the median of runs and the worst p95', () => {
    const runs = [
      summarizeSamples([10, 10, 10]),
      summarizeSamples([12, 12, 40]),
      summarizeSamples([11, 11, 11]),
    ];
    const r = summarizeRuns(runs);
    expect(r.runs).toBe(3);
    expect(r.medianMs).toBe(11);
    expect(r.worstP95Ms).toBe(40);
  });
});

describe('renderStats render target memory', () => {
  it('estimates colour bytes by type, format and size', () => {
    const rt = new THREE.WebGLRenderTarget(100, 100, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
    });
    expect(estimateRenderTargetBytes(rt)).toBe(100 * 100 * 2 * 4);
  });

  it('multiplies cube targets by six faces and adds mip overhead', () => {
    const cube = new THREE.WebGLCubeRenderTarget(64, {
      type: THREE.UnsignedByteType,
      generateMipmaps: true,
    });
    cube.depthBuffer = false;
    const flat = 64 * 64 * 4 * 6;
    expect(estimateRenderTargetBytes(cube)).toBe(Math.round(flat * (4 / 3)));
  });

  it('counts a shared target once', () => {
    const rt = new THREE.WebGLRenderTarget(32, 32, { depthBuffer: false });
    const s = summarizeRenderTargets([
      { label: 'a', target: rt },
      { label: 'b', target: rt },
      { label: 'none', target: null },
    ]);
    expect(s.count).toBe(1);
    expect(s.totalBytes).toBe(estimateRenderTargetBytes(rt));
  });
});

describe('renderStats scene inventories', () => {
  it('counts lights, shadow casters and allocated shadow maps', () => {
    const scene = new THREE.Scene();
    const spot = new THREE.SpotLight();
    spot.castShadow = true;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.map = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false });
    const point = new THREE.PointLight();
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true; // no map allocated yet
    scene.add(spot, point, sun);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    mesh.castShadow = true;
    scene.add(mesh);

    const s = collectShadowStats(scene);
    expect(s.lights.total).toBe(3);
    expect(s.lights.spot).toBe(1);
    expect(s.shadowLights).toBe(2);
    expect(s.shadowMapsAllocated).toBe(1);
    expect(s.shadowMapBytes).toBeGreaterThan(0);
    expect(s.shadowCasters).toBe(1);
  });

  it('separates distinct material objects from distinct look-alikes', () => {
    const scene = new THREE.Scene();
    const geo = new THREE.BoxGeometry();
    for (let i = 0; i < 4; i += 1) {
      scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.5 })));
    }
    scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xff0000 })));
    const s = collectMaterialStats(scene);
    expect(s.distinctMaterials).toBe(5);
    expect(s.distinctSignatures).toBe(2);
    expect(s.duplicateMaterials).toBe(3);
  });

  it('collectRenderStats reads renderer.info without needing a GL context', () => {
    const scene = new THREE.Scene();
    const renderer = {
      info: { render: { calls: 12, triangles: 345 }, memory: { geometries: 3, textures: 4 }, programs: [{}, {}] },
      getPixelRatio: () => 1,
    };
    const stats = collectRenderStats({ renderer, scene });
    expect(stats.drawCalls).toBe(12);
    expect(stats.triangles).toBe(345);
    expect(stats.programs).toBe(2);
    expect(stats.pixelRatio).toBe(1);
    expect(stats.renderTargets.count).toBe(0);
  });
});

describe('renderStats GPU timer', () => {
  it('reports unavailable when the extension is missing', () => {
    const timer = createGpuTimer({ getContext: () => ({ getExtension: () => null }) });
    expect(timer.available).toBe(false);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.results()).toEqual([]);
  });

  it('collects resolved queries and drops disjoint ones', () => {
    let disjoint = false;
    let available = false;
    const gl = {
      QUERY_RESULT_AVAILABLE: 'avail',
      QUERY_RESULT: 'result',
      createQuery: () => ({}),
      deleteQuery: () => {},
      beginQuery: () => {},
      endQuery: () => {},
      getParameter: () => disjoint,
      getQueryParameter: (_q, what) => (what === 'avail' ? available : 2_000_000),
      getExtension: () => ({ TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 }),
    };
    const timer = createGpuTimer({ getContext: () => gl });
    expect(timer.available).toBe(true);
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.results()).toEqual([]); // not resolved yet
    available = true;
    timer.poll();
    expect(timer.results()).toEqual([2]);
    disjoint = true;
    timer.begin();
    timer.end();
    timer.poll();
    expect(timer.results()).toEqual([2]); // disjoint sample dropped
  });
});

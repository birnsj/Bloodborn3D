import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createThreeEnvironmentFromComponent,
  tickEnvironmentVisuals,
  recaptureReflectionProbes,
  MAX_REALTIME_PROBE_CAPTURES_PER_TICK,
  ONCE_PROBE_WARMUP_TICKS,
} from '../runtime/createThreeEnvironment.js';
import { createEnvironmentActor } from '../editor/environmentFactory.js';

async function buildProbe(updateMode, x = 0) {
  const built = await createThreeEnvironmentFromComponent({
    envType: 'reflectionProbe',
    width: 100,
    influenceRadius: 200,
    textureResolution: 128,
    updateMode,
    color: '#ffffff',
  });
  const cam = built.root.children.find((c) => c.type === 'CubeCamera');
  // Real captures need a GPU; count them instead.
  cam.update = vi.fn();
  built.root.position.set(x, 0, 0);
  return { built, captures: cam.update };
}

const RENDERER = {};

describe('Reflection probe update policy', () => {
  it('a new probe actor captures once by default', () => {
    const actor = createEnvironmentActor({ envType: 'reflectionProbe' });
    expect(actor.getComponent('Environment').updateMode).toBe('once');
  });

  it('a Once probe waits for assets to settle, captures exactly once, then recaptures on request', async () => {
    const { built, captures } = await buildProbe('once');
    const scene = new THREE.Scene();
    scene.add(built.root);

    for (let i = 0; i < ONCE_PROBE_WARMUP_TICKS - 1; i += 1) {
      tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    }
    expect(captures).not.toHaveBeenCalled();
    expect(built.root.userData.bbProbeReady).toBe(false);

    for (let i = 0; i < 30; i += 1) tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(captures).toHaveBeenCalledTimes(1);
    expect(built.root.userData.bbProbeReady).toBe(true);

    expect(recaptureReflectionProbes(scene)).toBe(1);
    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(captures).toHaveBeenCalledTimes(2);
    built.dispose();
  });

  it('recapture can target one actor and ignores probes it does not own', async () => {
    const a = await buildProbe('once');
    const b = await buildProbe('once');
    const holderA = new THREE.Group();
    holderA.userData.actorId = 'actor_a';
    holderA.add(a.built.root);
    const holderB = new THREE.Group();
    holderB.userData.actorId = 'actor_b';
    holderB.add(b.built.root);
    const scene = new THREE.Scene();
    scene.add(holderA, holderB);

    expect(recaptureReflectionProbes(scene, 'actor_a')).toBe(1);
    expect(recaptureReflectionProbes(scene, 'missing')).toBe(0);
    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(a.captures).toHaveBeenCalledTimes(1);
    expect(b.captures).not.toHaveBeenCalled();
    a.built.dispose();
    b.built.dispose();
  });

  it('realtime probes share a per-tick capture cap and each still gets served', async () => {
    const probes = [];
    for (let i = 0; i < 4; i += 1) probes.push(await buildProbe('realtime', i));
    const scene = new THREE.Scene();
    for (const p of probes) scene.add(p.built.root);

    let previous = 0;
    for (let tick = 0; tick < 40; tick += 1) {
      tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
      const total = probes.reduce((n, p) => n + p.captures.mock.calls.length, 0);
      expect(total - previous).toBeLessThanOrEqual(MAX_REALTIME_PROBE_CAPTURES_PER_TICK);
      previous = total;
    }
    // The cap is not allowed to starve a probe: the longest-waiting one goes first.
    for (const p of probes) expect(p.captures.mock.calls.length).toBeGreaterThanOrEqual(5);
    for (const p of probes) p.built.dispose();
  });

  it('the cap is overridable per tick (quality presets will use this)', async () => {
    const probes = [await buildProbe('realtime'), await buildProbe('realtime', 1)];
    const scene = new THREE.Scene();
    for (const p of probes) scene.add(p.built.root);
    for (let tick = 0; tick < 3; tick += 1) {
      tickEnvironmentVisuals(scene, 0, { renderer: RENDERER, maxRealtimeProbeCaptures: 0 });
    }
    for (const p of probes) expect(p.captures).not.toHaveBeenCalled();
    for (const p of probes) p.built.dispose();
  });
});

describe('Probe assignment work', () => {
  it('does no per-mesh world-position work when no probe is ready and nothing is assigned', () => {
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial(),
    );
    const spy = vi.spyOn(mesh, 'getWorldPosition');
    scene.add(mesh);
    for (let i = 0; i < 5; i += 1) tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(spy).not.toHaveBeenCalled();
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('still clears a probe envMap after the probe goes away, then goes idle again', () => {
    const scene = new THREE.Scene();
    const probe = new THREE.Group();
    probe.userData.bbReflectionProbe = true;
    probe.userData.bbProbeReady = true;
    probe.userData.bbProbeCubeTexture = { uuid: 'tex' };
    probe.userData.bbProbeRadiusM = 5;
    scene.add(probe);
    const mat = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat);
    scene.add(mesh);
    scene.updateMatrixWorld(true);

    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(mat.envMap).not.toBeNull();

    scene.remove(probe);
    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(mat.envMap).toBeNull();

    const spy = vi.spyOn(mesh, 'getWorldPosition');
    tickEnvironmentVisuals(scene, 0, { renderer: RENDERER });
    expect(spy).not.toHaveBeenCalled();
    mat.dispose();
    mesh.geometry.dispose();
  });
});

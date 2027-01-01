import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  getShadowFrameGate,
  installShadowFrameGate,
  runInShadowFrame,
} from '../runtime/sceneView/shadowFrameGate.js';

function fakeRenderer({ autoUpdate = true } = {}) {
  const shadowMap = {
    enabled: true,
    autoUpdate,
    needsUpdate: false,
    calls: 0,
    render(lights) {
      this.calls += 1;
      this.needsUpdate = false;
      for (const light of lights || []) {
        if (light?.castShadow && light.shadow && !light.shadow.map) {
          light.shadow.map = { stub: true };
        }
      }
    },
  };
  return { shadowMap };
}

describe('shadow frame gate', () => {
  it('lets only the first shadow update in a frame run', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    runInShadowFrame(r, () => {
      for (let i = 0; i < 16; i += 1) r.shadowMap.render([{ castShadow: false }]);
    });
    expect(r.shadowMap.calls).toBe(1);
    expect(getShadowFrameGate(r).stats).toEqual({ executed: 1, skipped: 15, cached: 0 });
  });

  it('refreshes again on the next frame', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    for (let f = 0; f < 3; f += 1) {
      runInShadowFrame(r, () => { r.shadowMap.render([{ castShadow: false }]); r.shadowMap.render([{ castShadow: false }]); });
    }
    expect(r.shadowMap.calls).toBe(3);
  });

  it('does not gate renders outside a frame', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    r.shadowMap.render([{ castShadow: false }]);
    r.shadowMap.render([{ castShadow: false }]);
    expect(r.shadowMap.calls).toBe(2);
  });

  it('treats a nested frame as part of the outer one', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    runInShadowFrame(r, () => {
      r.shadowMap.render([{ castShadow: false }]);
      runInShadowFrame(r, () => r.shadowMap.render([{ castShadow: false }]));
    });
    expect(r.shadowMap.calls).toBe(1);
  });

  it('does not count a pass that was switched off as the frame update', () => {
    const r = fakeRenderer({ autoUpdate: false });
    installShadowFrameGate(r);
    runInShadowFrame(r, () => {
      r.shadowMap.render([{ castShadow: false }]); // autoUpdate off, nothing requested: not a refresh
      r.shadowMap.needsUpdate = true;
      r.shadowMap.render([{ castShadow: false }]); // the requested refresh still runs
      r.shadowMap.needsUpdate = true;
      r.shadowMap.render([{ castShadow: false }]); // a second request in the same frame waits for the next frame
    });
    expect(getShadowFrameGate(r).stats.executed).toBe(1);
    expect(r.shadowMap.needsUpdate).toBe(true);
  });

  it('installs once and survives a renderer without a shadow map', () => {
    const r = fakeRenderer();
    expect(installShadowFrameGate(r)).toBe(installShadowFrameGate(r));
    expect(installShadowFrameGate({})).toBeNull();
    expect(runInShadowFrame({}, () => 7)).toBe(7);
  });
});

describe('shadow static cache', () => {
  function sceneWithCaster() {
    const scene = new THREE.Scene();
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.castShadow = true;
    light.position.set(5, 10, 5);
    scene.add(light, light.target);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    mesh.castShadow = true;
    scene.add(mesh);
    scene.updateMatrixWorld(true);
    return { scene, light, mesh };
  }

  function frame(r, scene, light) {
    runInShadowFrame(r, () => {
      scene.updateMatrixWorld();
      r.shadowMap.render([light], scene, null);
    });
  }

  it('draws once, then reuses the shadow map while nothing changes', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light } = sceneWithCaster();
    for (let i = 0; i < 5; i += 1) frame(r, scene, light);
    // Frame 1 allocates the map; frame 2 records that the map now exists; later frames cache.
    expect(r.shadowMap.calls).toBe(2);
    expect(getShadowFrameGate(r).stats.cached).toBe(3);
  });

  it('redraws when a shadow map is missing so Play/Stop can allocate it again', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light } = sceneWithCaster();
    frame(r, scene, light);
    frame(r, scene, light);
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(2);
    light.shadow.map = null;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
    expect(light.shadow.map).toBeTruthy();
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(4);
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(4);
  });

  it('draws again when a caster moves, a caster is hidden, or the light moves', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light, mesh } = sceneWithCaster();
    frame(r, scene, light);
    mesh.position.x = 2;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(2);
    mesh.visible = false;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
    light.position.y = 8;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(4);
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(4);
  });

  it('draws when a caster is added, its material changes or its geometry is edited', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light, mesh } = sceneWithCaster();
    frame(r, scene, light);
    const extra = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    extra.castShadow = true;
    scene.add(extra);
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(2);
    mesh.material.alphaTest = 0.5;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
    mesh.geometry.attributes.position.needsUpdate = true;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(4);
  });

  it('ignores receivers and non-casters, and a forced update always draws', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light } = sceneWithCaster();
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    scene.add(receiver);
    frame(r, scene, light);
    frame(r, scene, light);
    receiver.position.set(3, 0, 0);
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(2);
    r.shadowMap.needsUpdate = true;
    frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
  });

  it('never caches a scene with a skinned caster', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light } = sceneWithCaster();
    const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    skinned.castShadow = true;
    scene.add(skinned);
    for (let i = 0; i < 3; i += 1) frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
  });

  it('can be switched off, leaving one update per frame', () => {
    const r = fakeRenderer();
    const gate = installShadowFrameGate(r);
    gate.cacheEnabled = false;
    const { scene, light } = sceneWithCaster();
    for (let i = 0; i < 3; i += 1) frame(r, scene, light);
    expect(r.shadowMap.calls).toBe(3);
  });

  it('does not let an empty light list consume the frame update', () => {
    const r = fakeRenderer();
    installShadowFrameGate(r);
    const { scene, light } = sceneWithCaster();
    light.shadow.map = null;
    runInShadowFrame(r, () => {
      r.shadowMap.render([], scene, null);
      r.shadowMap.render([light], scene, null);
    });
    expect(r.shadowMap.calls).toBe(2);
    expect(light.shadow.map).toBeTruthy();
  });
});

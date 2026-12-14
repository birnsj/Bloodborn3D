import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyWorldFogToScene,
  threeToneMappingFromWorldName,
} from '../editor/preview/previewWorldLook.js';
import { toMeters } from '../core/units.js';

describe('previewWorldLook', () => {
  it('maps world tone-mapping names', () => {
    expect(threeToneMappingFromWorldName('None')).toBe(THREE.NoToneMapping);
    expect(threeToneMappingFromWorldName('ACESFilmic')).toBe(THREE.ACESFilmicToneMapping);
    expect(threeToneMappingFromWorldName('unknown')).toBe(THREE.ACESFilmicToneMapping);
  });

  it('applies linear and exp2 fog from world settings', () => {
    const scene = new THREE.Scene();
    applyWorldFogToScene(scene, {
      type: 'linear',
      color: '#112233',
      near: 100,
      far: 1000,
    });
    expect(scene.fog?.isFog).toBe(true);
    expect(scene.fog.near).toBeCloseTo(toMeters(100));
    expect(scene.fog.far).toBeCloseTo(toMeters(1000));

    applyWorldFogToScene(scene, { type: 'exp2', color: '#abcdef', density: 0.02 });
    expect(scene.fog?.isFogExp2).toBe(true);
    expect(scene.fog.density).toBeCloseTo(0.02);

    applyWorldFogToScene(scene, { type: 'linear', near: 1, far: 2 }, { enabled: false });
    expect(scene.fog).toBeNull();
  });

  it('previewFit pushes linear fog past desk-scale cameras and clamps exp2 density', () => {
    const scene = new THREE.Scene();
    applyWorldFogToScene(scene, {
      type: 'linear',
      color: '#112233',
      near: 280,
      far: 2000,
    }, { previewFit: true });
    expect(scene.fog?.isFog).toBe(true);
    expect(scene.fog.near).toBeGreaterThanOrEqual(6);

    applyWorldFogToScene(scene, { type: 'exp2', color: '#abcdef', density: 0.5 }, { previewFit: true });
    expect(scene.fog?.isFogExp2).toBe(true);
    expect(scene.fog.density).toBeLessThanOrEqual(0.08);
  });
});

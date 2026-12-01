import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cloneTextureForMaterial } from '../runtime/materialFactory.js';

function loadedTexture() {
  const tex = new THREE.Texture({ width: 4, height: 4 });
  // What TextureLoader does on load: image is ready and flagged once.
  tex.needsUpdate = true;
  return tex;
}

describe('cloneTextureForMaterial', () => {
  it('does not bump the shared source version (no re-upload of the cached image)', () => {
    const original = loadedTexture();
    const before = original.source.version;
    const clones = [1, 2, 3, 4, 5, 6].map(() => cloneTextureForMaterial(original, {
      transform: { repeatU: 2, repeatV: 2 },
      materialUv: { uvScale: { x: 2, y: 2 }, uvOffset: { x: 0.5, y: 0 }, uvRotation: 15 },
    }));
    expect(original.source.version).toBe(before);
    for (const clone of clones) {
      expect(clone.source).toBe(original.source);
      expect(clone.version).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives each clone its own UV transform and channel, leaving the original alone', () => {
    const original = loadedTexture();
    const originalRepeat = original.repeat.clone();
    const clone = cloneTextureForMaterial(original, {
      transform: { repeatU: 3, repeatV: 3 },
      materialUv: { uvScale: { x: 2, y: 2 } },
      channel: 1,
    });
    expect(clone).not.toBe(original);
    expect(clone.repeat.x).toBe(6);
    expect(clone.channel).toBe(1);
    expect(original.repeat.equals(originalRepeat)).toBe(true);
    expect(clone.userData.bbShared).toBe(false);
  });

  it('still uploads a clone whose source was never flagged', () => {
    const original = new THREE.Texture({ width: 2, height: 2 });
    expect(original.source.version).toBe(0);
    const clone = cloneTextureForMaterial(original, {});
    // The renderer uploads when texture.version > 0 and source.version differs from its record
    // (undefined for a never-uploaded source), so version 1 with source 0 is enough.
    expect(clone.version).toBeGreaterThanOrEqual(1);
  });
});

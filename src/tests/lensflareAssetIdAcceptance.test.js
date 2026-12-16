/**
 * Engine acceptance level that stores lensflareAssetId only (empty baked elements).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { createThreeLightFromComponent } from '../runtime/createThreeLight.js';
import { createStaticAssetResolver } from '../player/createStaticAssetResolver.js';
import { levelFixturePath, assetsFixtureDir } from './helpers/fixturePaths.js';
import { createLensflareFromPreset } from '../components/LightComponent.js';

const PUBLIC = path.resolve(assetsFixtureDir, '..');

async function fetchFromPublic(url) {
  const file = path.join(PUBLIC, decodeURIComponent(url.split('?')[0]));
  return JSON.parse(readFileSync(file, 'utf8'));
}

describe('acceptance-lensflare-asset-id', () => {
  const raw = JSON.parse(readFileSync(levelFixturePath('acceptance-lensflare-asset-id'), 'utf8'));

  it('authors asset-id lensflare without baked elements', () => {
    const world = deserializeLevel(raw);
    const light = world.actors.map((a) => a.getComponent('Light')).find(Boolean);
    expect(light.lensflareEnabled).toBe(true);
    expect(light.lensflareAssetId).toBe('flare_soft');
    expect(light.lensflareElements).toEqual([]);
  });

  it('builds a Lensflare in the player resolver path', async () => {
    const resolver = await createStaticAssetResolver({ fetchJson: fetchFromPublic });
    const light = deserializeLevel(raw).actors.map((a) => a.getComponent('Light')).find(Boolean);
    const built = await createThreeLightFromComponent(light, {
      resolveTextureUrl: (id) => resolver.getTextureUrl(id),
      getLensflareDefinition: (id) => resolver.getLensflareDefinition(id),
      loadTexture: async () => {
        const data = new Uint8Array([255, 255, 255, 255]);
        const tex = new THREE.DataTexture(data, 1, 1);
        tex.needsUpdate = true;
        return tex;
      },
    });
    expect(built.lensflare).toBeTruthy();
    expect(built.lensflare.userData.bbLensflareOwned?.length).toBeGreaterThan(0);
    // Soft preset is three elements when resolved from the library asset.
    expect(createLensflareFromPreset('soft').length).toBe(3);
    built.dispose();
  });
});

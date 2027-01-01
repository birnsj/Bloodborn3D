import { describe, expect, it } from 'vitest';
import { publicAssetUrl } from '../assets/publicAssetUrl.js';
import { publicAssetUrl as fromApi } from '../io/assetFileApi.js';

describe('publicAssetUrl', () => {
  it('builds a site-root URL from a registry-relative path', () => {
    expect(publicAssetUrl('Project Content/Meshes/a.glb')).toBe('/assets/Project Content/Meshes/a.glb');
    expect(publicAssetUrl('assets/Engine Content/Textures/t.png')).toBe('/assets/Engine Content/Textures/t.png');
  });

  it('keeps absolute, blob and http URLs, and returns null for empty input', () => {
    expect(publicAssetUrl('/vendor/draco/gltf/draco_decoder.wasm')).toBe('/vendor/draco/gltf/draco_decoder.wasm');
    expect(publicAssetUrl('blob:http://localhost/1')).toBe('blob:http://localhost/1');
    expect(publicAssetUrl('https://example.test/a.png')).toBe('https://example.test/a.png');
    expect(publicAssetUrl('')).toBeNull();
    expect(publicAssetUrl(null)).toBeNull();
  });

  it('is re-exported by the editor asset API client', () => {
    expect(fromApi).toBe(publicAssetUrl);
  });
});

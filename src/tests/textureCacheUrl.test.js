import { describe, expect, it } from 'vitest';
import { toCatalogAsset, versionedTextureUrl } from '../assets/assetCatalog.js';

describe('versioned texture cache URLs', () => {
  it('catalog texture url and preview use the same ?v= stamp as material loads', () => {
    const entry = {
      id: 'tex_wall',
      kind: 'texture',
      name: 'Wall',
      path: 'Engine Content/Textures/tex_wall.png',
      updatedAt: 1798316924915,
      folder: 'Engine Content/Textures',
    };
    const expected = versionedTextureUrl(entry.path, entry.updatedAt);
    const catalog = toCatalogAsset(entry);
    expect(expected).toBe('/assets/Engine Content/Textures/tex_wall.png?v=1798316924915');
    expect(catalog.url).toBe(expected);
    expect(catalog.preview.url).toBe(expected);
  });

  it('leaves non-texture catalog urls unversioned', () => {
    const mesh = toCatalogAsset({
      id: 'mesh_a',
      kind: 'mesh',
      name: 'Mesh',
      path: 'Engine Content/Meshes/mesh_a.glb',
      updatedAt: 9,
    });
    expect(mesh.url).toBe('/assets/Engine Content/Meshes/mesh_a.glb');
  });
});

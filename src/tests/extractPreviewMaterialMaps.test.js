// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  channelForPackedSlot,
  extractPreviewMaterialMaps,
  PREVIEW_MATERIAL_MAP_SLOTS,
  textureToDataUrl,
} from '../editor/meshy/extractPreviewMaterialMaps.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSrc(rel) {
  return fs.readFileSync(path.join(SRC, rel), 'utf8');
}

/** Fake decoded texture image (jsdom has no real 2D canvas). */
function makeImage(w = 32, h = 16, src = 'data:image/png;base64,preview') {
  return { width: w, height: h, src };
}

describe('extractPreviewMaterialMaps', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists albedo / normal / roughness / metallic / specular / AO / emission slots', () => {
    expect(PREVIEW_MATERIAL_MAP_SLOTS.map((s) => s.id)).toEqual([
      'albedo', 'normal', 'roughness', 'metallic', 'specular', 'ao', 'emission',
    ]);
  });

  it('turns a texture image into a preview URL', () => {
    const tex = new THREE.Texture(makeImage(64, 32, 'data:image/png;base64,abc'));
    const url = textureToDataUrl(tex);
    expect(url).toBe('data:image/png;base64,abc');
  });

  it('returns every slot and fills present maps from a skinned mesh', () => {
    const mat = new THREE.MeshStandardMaterial({
      map: new THREE.Texture(makeImage(16, 16, 'data:image/png;base64,albedo')),
      normalMap: new THREE.Texture(makeImage(16, 16, 'data:image/png;base64,normal')),
      roughnessMap: new THREE.Texture(makeImage(16, 16, 'data:image/png;base64,rough')),
      metalnessMap: new THREE.Texture(makeImage(16, 16, 'data:image/png;base64,metal')),
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    mesh.isSkinnedMesh = true;
    const root = new THREE.Group();
    root.add(mesh);

    const maps = extractPreviewMaterialMaps(root);
    expect(maps).toHaveLength(7);
    expect(maps.filter((m) => m.url).map((m) => m.id)).toEqual([
      'albedo', 'normal', 'roughness', 'metallic',
    ]);
    expect(maps.find((m) => m.id === 'specular')?.note).toMatch(/Not on this mesh/);
    expect(maps.find((m) => m.id === 'ao')?.url).toBeNull();
    expect(maps.find((m) => m.id === 'emission')?.url).toBeNull();
  });

  it('marks packed metal-rough channels for shared textures', () => {
    const packed = new THREE.Texture(makeImage());
    const bySlot = new Map([
      ['roughness', packed],
      ['metallic', packed],
      ['ao', packed],
    ]);
    expect(channelForPackedSlot(bySlot, 'roughness')).toBe('g');
    expect(channelForPackedSlot(bySlot, 'metallic')).toBe('b');
    expect(channelForPackedSlot(bySlot, 'ao')).toBe('r');
    expect(channelForPackedSlot(bySlot, 'albedo')).toBe('rgb');
  });

  it('wires Results maps above Staging as a collapsible strip', () => {
    const preview = readSrc('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('onMaterialMaps');
    expect(preview).toContain('showMaterialMaps');
    expect(preview).toContain('collapsible');
    expect(preview).toContain('defaultOpen={false}');
    expect(preview).toContain('summary="Material maps"');

    const strip = readSrc('editor/meshy/PreviewMaterialMapsStrip.jsx');
    expect(strip).toContain('collapsible');
    expect(strip).toContain('Not on this mesh');
    expect(strip).toContain('defaultOpen = false');

    const tripo = readSrc('editor/tripo/TripoResults.jsx');
    expect(tripo).toContain('PreviewMaterialMapsStrip');
    expect(tripo).toContain('showMaterialMaps={false}');
    expect(tripo).toContain('onMaterialMaps={setMaterialMaps}');
    expect(tripo).toContain('collapsible');
    expect(tripo).toContain('defaultOpen={false}');
    expect(tripo.indexOf('PreviewMaterialMapsStrip')).toBeLessThan(tripo.indexOf('Staging files'));

    const meshy = readSrc('editor/meshy/MeshyResults.jsx');
    expect(meshy).toContain('PreviewMaterialMapsStrip');
    expect(meshy).toContain('showMaterialMaps={false}');
    expect(meshy).toContain('onMaterialMaps={setMaterialMaps}');
    expect(meshy).toContain('collapsible');
    expect(meshy).toContain('defaultOpen={false}');
    const mapsJsx = meshy.indexOf('<PreviewMaterialMapsStrip');
    expect(mapsJsx).toBeGreaterThan(-1);
    expect(mapsJsx).toBeLessThan(meshy.indexOf('<summary>Import textures</summary>'));
    expect(mapsJsx).toBeLessThan(meshy.indexOf('<MeshyStagingBrowser'));
    expect(meshy).toContain('Import textures');

    const css = readSrc('styles/editor.css');
    expect(css).toContain('.bb-meshy-results__maps > summary');
    expect(css).not.toMatch(/\.bb-meshy-results__maps\s*\{[^}]*max-height:\s*min\(280px/s);
  });

  it('documents collapsible material maps above Staging', () => {
    const entry = getHelpEntry('meshy.materialMaps');
    expect(entry?.title).toBe('Material maps');
    expect(entry?.body).toMatch(/Staging/);
    expect(entry?.body).toMatch(/collaps/i);
  });
});

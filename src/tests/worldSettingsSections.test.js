// @vitest-environment jsdom
/**
 * World Settings keeps Scene Lighting and Fog as separate dropdowns, and the
 * fog noise sliders open inside Fog.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { World } from '../core/World.js';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';

const editor = vi.hoisted(() => ({
  world: null,
  gridSize: 50,
  levelName: 'test',
  mode: 'edit',
  revision: 0,
  updateWorldAmbient: () => {},
  updateWorldScene: () => {},
  updateWorldRenderer: () => {},
  updateWorldPlay: () => {},
  updateWorldPostProcessing: () => {},
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => editor,
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: { schemaVersion: 1, assets: [] },
    importTexture: async () => null,
    updateTextureMeta: async () => null,
    notify: () => {},
  }),
}));

const { WorldSettings } = await import('../editor/details/WorldSettings.jsx');

afterEach(async () => {
  await cleanupMounted();
  editor.world = null;
});

function section(container, title) {
  return [...container.querySelectorAll('.bb-collapse')]
    .find((node) => node.querySelector('.bb-collapse__head')?.textContent.trim() === title);
}

function labels(node) {
  return [...node.querySelectorAll('.bb-field__label')].map((el) => el.textContent.trim());
}

describe('World Settings sections', () => {
  it('keeps scene lighting and fog in separate dropdowns', async () => {
    editor.world = new World({ name: 'test' });
    editor.world.scene.fog.type = 'linear';
    const { container } = await mount(h(WorldSettings));
    const titles = [...container.querySelectorAll('.bb-collapse__head')]
      .map((head) => head.textContent.trim());

    expect(titles).toContain('Scene Lighting');
    expect(titles).toContain('Fog');
    expect(titles).toContain('Song');
    expect(titles).not.toContain('Scene');
    const song = section(container, 'Song');
    expect(song.querySelector('[aria-label="Song"]')).toBeTruthy();
    expect(song.textContent).toContain('No music');
    expect(song.querySelector('[aria-label="Loop"]')).toBeTruthy();

    const lighting = section(container, 'Scene Lighting');
    const fog = section(container, 'Fog');
    expect(labels(lighting)).toContain('Skybox');
    expect(labels(lighting)).toContain('Rotation (°)');
    expect(labels(lighting)).toContain('Objects offset (eu)');
    expect(labels(lighting)).toContain('Sky offset (eu)');
    expect(labels(lighting)).toContain('Top fade');
    expect(labels(lighting)).toContain('Bottom fade');
    expect(labels(lighting)).not.toContain('Fog near (eu)');
    expect(labels(fog)).toContain('Fog near (eu)');
    expect(labels(fog)).toContain('Noise');
    expect(labels(lighting)).not.toContain('Noise');
  });

  it('shows light shaft controls inside the Fog dropdown when volumetric is on', async () => {
    editor.world = new World({ name: 'test' });
    editor.world.scene.fog.type = 'linear';
    editor.world.scene.fog.volumetric = true;
    editor.world.scene.fog.volumetricLight = true;
    const { container } = await mount(h(WorldSettings));
    const fog = section(container, 'Fog');
    expect(labels(fog)).toContain('Light shafts');
    expect(labels(fog)).toContain('Shaft intensity');
  });

  it('shows fog noise sliders inside the Fog dropdown', async () => {
    editor.world = new World({ name: 'test' });
    editor.world.scene.fog.type = 'linear';
    editor.world.scene.fog.noise = true;
    const { container } = await mount(h(WorldSettings));
    const fog = section(container, 'Fog');
    const lighting = section(container, 'Scene Lighting');

    expect(fog.querySelectorAll('.bb-world-slider').length).toBeGreaterThanOrEqual(8);
    expect(lighting.querySelectorAll('.bb-world-slider').length).toBeGreaterThan(0);
    expect(labels(fog)).toContain('Noise opacity');
    expect(fog.querySelectorAll('.bb-world-slider__range').length).toBeGreaterThanOrEqual(8);
  });

  it('collapses the Fog dropdown without hiding Scene Lighting', async () => {
    editor.world = new World({ name: 'test' });
    const { container } = await mount(h(WorldSettings));
    const fogHead = section(container, 'Fog').querySelector('.bb-collapse__head');
    await click(fogHead);

    expect(section(container, 'Fog').querySelector('.bb-collapse__body')).toBeNull();
    expect(labels(section(container, 'Scene Lighting'))).toContain('Skybox');
  });
});

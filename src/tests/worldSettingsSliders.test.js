// @vitest-environment jsdom
/**
 * World Settings bounded numbers are sliders with the value, Undo, Copy, and Lock.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { World } from '../core/World.js';
import { act } from 'react';
import { cleanupMounted, click, fieldRow, mount, setValue } from './helpers/reactTestUtils.js';
import { resetWorldSettingFieldMemory } from '../editor/details/worldSettingFieldMemory.js';

const editor = vi.hoisted(() => ({
  world: null,
  gridSize: 50,
  levelName: 'slider-test',
  mode: 'edit',
  revision: 0,
  updateWorldAmbient: () => {},
  updateWorldScene: () => {},
  updateWorldRenderer: () => {},
  updateWorldPlay: () => {},
  commitWorldPlayGesture: () => {},
  updateWorldPostProcessing: () => {},
  commitWorldPostProcessingGesture: () => {},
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
  resetWorldSettingFieldMemory();
  editor.world = null;
  editor.revision = 0;
});

function sliderOf(container, labelText) {
  return fieldRow(container, labelText)?.querySelector('.bb-world-slider__range') || null;
}

describe('World Settings sliders', () => {
  it('puts a slider, value, undo, copy, and lock on bounded numbers and leaves sky scale as a number', async () => {
    const written = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { written.push(text); } },
    });
    editor.world = new World({ name: 'slider-test' });
    editor.world.scene.backgroundType = 'sky';
    editor.world.scene.fog.type = 'linear';
    editor.world.scene.fog.noise = true;
    editor.updateWorldAmbient = (partial) => {
      Object.assign(editor.world.ambient, partial);
      editor.revision += 1;
    };
    const { container, rerender } = await mount(h(WorldSettings));

    const intensity = fieldRow(container, 'Edit intensity');
    expect(intensity.querySelector('.bb-world-slider__range')).not.toBeNull();
    expect(intensity.querySelector('.bb-world-slider__input')).not.toBeNull();
    expect(intensity.querySelector('[aria-label="Undo Edit intensity"]')).not.toBeNull();
    expect(intensity.querySelector('[aria-label="Copy Edit intensity"]')).not.toBeNull();
    expect(intensity.querySelector('[aria-label="Lock Edit intensity"]')).not.toBeNull();

    await click(intensity.querySelector('[aria-label="Copy Edit intensity"]'));
    await act(async () => {});
    expect(written).toEqual([String(editor.world.ambient.intensity)]);

    expect(sliderOf(container, 'Fog near (eu)')).not.toBeNull();
    expect(sliderOf(container, 'Noise strength')).not.toBeNull();
    expect(sliderOf(container, 'Move speed')).not.toBeNull();
    expect(sliderOf(container, 'Exposure')).not.toBeNull();

    const scale = fieldRow(container, 'Scale');
    expect(scale.querySelector('.bb-world-slider')).toBeNull();
    expect(scale.querySelector('input')).not.toBeNull();

    const before = editor.world.ambient.intensity;
    await setValue(sliderOf(container, 'Edit intensity'), '2');
    await act(async () => {
      sliderOf(container, 'Edit intensity').dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    await rerender(h(WorldSettings));
    expect(editor.world.ambient.intensity).toBe(2);

    const undo = fieldRow(container, 'Edit intensity').querySelector('[aria-label="Undo Edit intensity"]');
    expect(undo.disabled).toBe(false);
    await click(undo);
    await rerender(h(WorldSettings));
    expect(editor.world.ambient.intensity).toBe(before);

    const lock = fieldRow(container, 'Edit intensity').querySelector('[aria-label="Lock Edit intensity"]');
    await click(lock);
    await rerender(h(WorldSettings));
    expect(sliderOf(container, 'Edit intensity').disabled).toBe(true);
    expect(fieldRow(container, 'Edit intensity').querySelector('.bb-world-slider__input').disabled).toBe(true);

    await click(fieldRow(container, 'Edit intensity').querySelector('[aria-label="Unlock Edit intensity"]'));
    await rerender(h(WorldSettings));
    expect(sliderOf(container, 'Edit intensity').disabled).toBe(false);
  });

  it('stops Sky offset where the image stops moving and lets Objects offset type the saved range', async () => {
    editor.world = new World({ name: 'slider-test' });
    const { container } = await mount(h(WorldSettings));
    const range = (label) => {
      const slider = sliderOf(container, label);
      const box = fieldRow(container, label).querySelector('.bb-world-slider__input');
      return { slider: [slider.min, slider.max], box: [box.min, box.max] };
    };

    expect(range('Sky offset (eu)')).toEqual({ slider: ['-1800', '1800'], box: ['-1800', '1800'] });
    expect(range('Objects offset (eu)')).toEqual({ slider: ['-2000', '2000'], box: ['-10000', '10000'] });
    expect(range('Top fade')).toEqual({ slider: ['0', '0.5'], box: ['0', '0.5'] });
    expect(range('Bottom fade')).toEqual({ slider: ['0', '0.5'], box: ['0', '0.5'] });
  });
});

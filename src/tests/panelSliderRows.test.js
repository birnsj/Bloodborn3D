// @vitest-environment jsdom
/**
 * Bounded numbers on the remaining authoring panels use the shared slider row:
 * slider, value, Undo, Copy, and Lock.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, useState } from 'react';
import { act } from 'react';
import { cleanupMounted, click, mount, setValue } from './helpers/reactTestUtils.js';
import { resetWorldSettingFieldMemory } from '../editor/details/worldSettingFieldMemory.js';

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'panel-slider-test' }),
}));

const { DraftSliderField } = await import('../editor/details/draftSliderField.jsx');
const { AdjustField } = await import('../editor/imageEdit/ImageEditFields.jsx');
const { TextureInspector } = await import('../editor/assets/TextureInspector.jsx');

afterEach(async () => {
  await cleanupMounted();
  resetWorldSettingFieldMemory();
});

function Harness({ onChange }) {
  const [value, setValueState] = useState(0.4);
  return h(DraftSliderField, {
    label: 'Mix',
    fieldKey: 'panel.mix',
    value,
    min: 0,
    max: 1,
    step: 0.01,
    onChange: (next) => {
      setValueState(next);
      onChange?.(next);
    },
  });
}

describe('panel slider rows', () => {
  it('puts a slider, value, undo, copy, and lock on a bounded draft number', async () => {
    const written = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { written.push(text); } },
    });
    const seen = [];
    const { container } = await mount(h(Harness, { onChange: (next) => seen.push(next) }));
    const row = container.querySelector('.bb-field--slider');
    expect(row.querySelector('.bb-world-slider__range')).not.toBeNull();
    expect(row.querySelector('.bb-world-slider__input')).not.toBeNull();
    expect(row.querySelector('[aria-label="Undo Mix"]')).not.toBeNull();
    expect(row.querySelector('[aria-label="Copy Mix"]')).not.toBeNull();
    expect(row.querySelector('[aria-label="Lock Mix"]')).not.toBeNull();

    await setValue(row.querySelector('.bb-world-slider__range'), 0.8);
    expect(seen.at(-1)).toBe(0.8);
    await click(row.querySelector('[aria-label="Copy Mix"]'));
    await act(async () => {});
    expect(written).toEqual(['0.8']);
  });

  it('uses the slider row for Image Editor brightness and Texture anisotropy', async () => {
    const adjust = vi.fn();
    const image = await mount(h(AdjustField, {
      label: 'Brightness',
      value: 0,
      onChange: adjust,
      help: 'imageEdit.brightness',
    }));
    expect(image.container.querySelector('.bb-world-slider__range')).not.toBeNull();
    await setValue(image.container.querySelector('.bb-world-slider__input'), 20);
    expect(adjust).toHaveBeenCalled();

    const onDraftChange = vi.fn();
    const texture = await mount(h(TextureInspector, {
      asset: { id: 'tex_a', path: 'Textures/a.png', meta: {} },
      updateTextureMeta: async () => ({}),
      notify: () => {},
      showPreview: false,
      categorized: true,
      onDraftChange,
    }));
    const aniso = [...texture.container.querySelectorAll('.bb-field')]
      .find((node) => node.querySelector('.bb-field__label')?.textContent.trim() === 'Aniso');
    expect(aniso.querySelector('.bb-world-slider__range')).not.toBeNull();
    expect(aniso.querySelector('[aria-label="Lock Aniso"]')).not.toBeNull();
  });
});

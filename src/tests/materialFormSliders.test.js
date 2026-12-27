// @vitest-environment jsdom
/**
 * Bounded material numbers use the shared slider row: value, Undo, Copy, and Lock.
 * Maps intensities and scales use a practical slider span; the number box can go past it.
 * Other open-range numbers stay number boxes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, useState } from 'react';
import { act } from 'react';
import { cleanupMounted, click, fieldRow, mount, openSection, setValue } from './helpers/reactTestUtils.js';
import { createMaterialDefinition } from '../materials/MaterialDefinition.js';
import { resetWorldSettingFieldMemory } from '../editor/details/worldSettingFieldMemory.js';

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'material-slider-test' }),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: { schemaVersion: 1, assets: [] },
    selectAsset: () => {},
    notify: () => {},
  }),
}));

vi.mock('../ui/contextMenu/EditorContextMenu.jsx', () => ({
  useEditorContextMenu: () => ({ openFromEvent: () => {} }),
  suppressNativeImageMenu: () => {},
}));

vi.mock('../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ referencesMenuItem: () => null }),
}));

vi.mock('../editor/canvas/useSendToWhiteboard.js', () => ({
  useSendToWhiteboard: () => ({ sendTexture: () => {} }),
}));

vi.mock('../editor/aiAuthoring/AiAuthoringPanel.jsx', () => ({
  AiAuthoringPanel: () => null,
}));

const { MaterialDefinitionForm } = await import('../editor/materials/MaterialDefinitionForm.jsx');
const { MaterialReflectiveControls } = await import('../editor/details/MaterialReflectiveControls.jsx');

afterEach(async () => {
  await cleanupMounted();
  resetWorldSettingFieldMemory();
});

function FormHarness({ initial, onDraft }) {
  const [draft, setDraft] = useState(initial);
  onDraft?.(draft);
  return h(MaterialDefinitionForm, {
    draft,
    onChange: (next) => setDraft(next),
  });
}

describe('face material Reflection controls', () => {
  const face = createMaterialDefinition({ id: 'mat_face', name: 'Face', roughness: 0.75 });
  const getFace = async () => face;

  it('saves only after a real change, and cancel puts the drag start value back', async () => {
    const save = vi.fn(async (id, payload) => payload);
    const { container } = await mount(h(MaterialReflectiveControls, {
      materialId: face.id,
      getMaterialDefinition: getFace,
      saveMaterialDefinition: save,
    }));
    await act(async () => {});

    for (const input of container.querySelectorAll('input')) {
      await act(async () => { input.focus(); });
      await act(async () => {
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
        input.blur();
      });
    }
    expect(save).not.toHaveBeenCalled();

    const slider = () => fieldRow(container, 'Roughness').querySelector('.bb-world-slider__range');
    await setValue(slider(), '0.2');
    await act(async () => {
      slider().dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }));
    });
    expect(slider().value).toBe('0.75');
    expect(save).not.toHaveBeenCalled();

    await setValue(slider(), '0.3');
    await act(async () => {
      slider().dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][1].roughness).toBe(0.3);
  });

  it('keeps the Undo value when the first edit gives the face its own material', async () => {
    const forked = { ...face, id: 'mat_face_own' };
    let saved = forked;
    function Surface() {
      const [materialId, setMaterialId] = useState(face.id);
      return h(MaterialReflectiveControls, {
        materialId,
        getMaterialDefinition: async (id) => (id === face.id ? face : saved),
        saveMaterialDefinition: async (id, payload) => {
          saved = { ...payload, id: forked.id };
          setMaterialId(forked.id);
          return saved;
        },
      });
    }
    const { container } = await mount(h(Surface));
    await act(async () => {});
    const row = () => fieldRow(container, 'Roughness');
    await setValue(row().querySelector('.bb-world-slider__range'), '0.3');
    await act(async () => {
      row().querySelector('.bb-world-slider__range').dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    await act(async () => {});
    expect(row().querySelector('[aria-label="Undo Roughness"]').disabled).toBe(false);
  });
});

describe('material form sliders', () => {
  it('leaves the map preview size slider off the material form', async () => {
    const initial = createMaterialDefinition({
      id: 'mat_slider',
      name: 'Slider',
    });
    const { container } = await mount(h(FormHarness, { initial }));
    expect(container.querySelector('[aria-label="Texture map preview size"]')).toBeNull();
    expect(container.querySelector('.bb-material-def__map-scale')).toBeNull();
    expect(container.querySelector('.bb-collapse-group__actions')?.textContent).toMatch(/Collapse All|Expand All/);
  });

  it('puts a slider, value, undo, copy, and lock on bounded numbers', async () => {
    const written = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { written.push(text); } },
    });
    const initial = createMaterialDefinition({
      id: 'mat_slider',
      name: 'Slider',
      roughness: 0.75,
      metalness: 0.05,
    });
    let latest = initial;
    const { container } = await mount(h(FormHarness, {
      initial,
      onDraft: (draft) => { latest = draft; },
    }));

    const roughness = fieldRow(container, 'Roughness');
    expect(roughness.querySelector('.bb-world-slider__range')).not.toBeNull();
    expect(roughness.querySelector('.bb-world-slider__input')).not.toBeNull();
    expect(roughness.querySelector('[aria-label="Undo Roughness"]')).not.toBeNull();
    expect(roughness.querySelector('[aria-label="Copy Roughness"]')).not.toBeNull();
    expect(roughness.querySelector('[aria-label="Lock Roughness"]')).not.toBeNull();

    expect(fieldRow(container, 'Env Map Intensity').querySelector('.bb-world-slider')).toBeNull();
    expect(fieldRow(container, 'Env Map Intensity').querySelector('input')).not.toBeNull();

    await click(roughness.querySelector('[aria-label="Copy Roughness"]'));
    await act(async () => {});
    expect(written).toEqual(['0.75']);

    const slider = roughness.querySelector('.bb-world-slider__range');
    await setValue(slider, '0.2');
    await act(async () => {
      slider.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(latest.roughness).toBe(0.2);

    const undo = fieldRow(container, 'Roughness').querySelector('[aria-label="Undo Roughness"]');
    expect(undo.disabled).toBe(false);
    await click(undo);
    expect(latest.roughness).toBe(0.75);

    const lock = fieldRow(container, 'Roughness').querySelector('[aria-label="Lock Roughness"]');
    await click(lock);
    expect(fieldRow(container, 'Roughness').querySelector('.bb-world-slider__range').disabled).toBe(true);
    expect(fieldRow(container, 'Roughness').querySelector('.bb-world-slider__input').disabled).toBe(true);

    await click(fieldRow(container, 'Roughness').querySelector('[aria-label="Unlock Roughness"]'));
    expect(fieldRow(container, 'Roughness').querySelector('.bb-world-slider__range').disabled).toBe(false);
  });

  it('keeps one material from locking another', async () => {
    const first = createMaterialDefinition({ id: 'mat_one', name: 'One' });
    const second = createMaterialDefinition({ id: 'mat_two', name: 'Two' });
    const { container, rerender } = await mount(h(FormHarness, { key: 'one', initial: first }));
    await click(fieldRow(container, 'Roughness').querySelector('[aria-label="Lock Roughness"]'));

    await rerender(h(FormHarness, { key: 'two', initial: second }));
    expect(fieldRow(container, 'Roughness').querySelector('.bb-world-slider__range').disabled).toBe(false);

    await rerender(h(FormHarness, { key: 'one', initial: first }));
    expect(fieldRow(container, 'Roughness').querySelector('.bb-world-slider__range').disabled).toBe(true);
  });

  it('puts the same slider row on the Maps numbers', async () => {
    const initial = createMaterialDefinition({
      id: 'mat_maps',
      name: 'Maps',
      aoMapIntensity: 1,
      bumpScale: 1,
      displacementScale: 1,
      displacementBias: 0,
      lightMapIntensity: 1,
    });
    let latest = initial;
    const { container } = await mount(h(FormHarness, {
      initial,
      onDraft: (draft) => { latest = draft; },
    }));
    await openSection(container, 'Maps');

    for (const label of ['AO Intensity', 'Bump Scale', 'Displacement Scale', 'Displacement Bias', 'Light Map Intensity']) {
      const row = fieldRow(container, label);
      expect(row.querySelector('.bb-world-slider__range'), label).not.toBeNull();
      expect(row.querySelector('.bb-world-slider__input'), label).not.toBeNull();
      expect(row.querySelector(`[aria-label="Undo ${label}"]`), label).not.toBeNull();
      expect(row.querySelector(`[aria-label="Copy ${label}"]`), label).not.toBeNull();
      expect(row.querySelector(`[aria-label="Lock ${label}"]`), label).not.toBeNull();
    }

    const bump = fieldRow(container, 'Bump Scale').querySelector('.bb-world-slider__range');
    expect(bump.min).toBe('-2');
    expect(bump.max).toBe('2');
    await setValue(fieldRow(container, 'Bump Scale').querySelector('.bb-world-slider__input'), '4');
    expect(latest.bumpScale).toBe(4);
    expect(fieldRow(container, 'Bump Scale').querySelector('.bb-world-slider__range').max).toBe('4');

    const ao = fieldRow(container, 'AO Intensity').querySelector('.bb-world-slider__range');
    await setValue(ao, '0.4');
    await act(async () => {
      ao.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(latest.aoMapIntensity).toBe(0.4);
    await click(fieldRow(container, 'AO Intensity').querySelector('[aria-label="Undo AO Intensity"]'));
    expect(latest.aoMapIntensity).toBe(1);
  });
});

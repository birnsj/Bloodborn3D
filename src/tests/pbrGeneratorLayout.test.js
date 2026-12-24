// @vitest-environment jsdom
/**
 * Generate PBR Maps uses the Material Editor layout: preview on the left,
 * categories and slider rows on the right, and no Grid or Snap chrome.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, useState } from 'react';
import { act } from 'react';
import { cleanupMounted, click, mount, openSection, setValue } from './helpers/reactTestUtils.js';
import { createDefaultPbrSession } from '../editor/materials/pbrGeneratorState.js';
import { resetWorldSettingFieldMemory } from '../editor/details/worldSettingFieldMemory.js';

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'pbr-layout-test' }),
}));

const { PbrGeneratorControls } = await import('../editor/materials/PbrGeneratorControls.jsx');

afterEach(async () => {
  await cleanupMounted();
  resetWorldSettingFieldMemory();
});

function fieldRow(container, labelText) {
  return [...container.querySelectorAll('.bb-field')]
    .find((node) => node.querySelector('.bb-field__label')?.textContent.trim() === labelText);
}

function ControlsHarness({ onSession }) {
  const [session, setSession] = useState(() => createDefaultPbrSession());
  onSession?.(session);
  return h(PbrGeneratorControls, {
    materialName: 'Verify Wall',
    session,
    error: null,
    genMs: 12,
    sourceSize: '64×64',
    busy: false,
    applying: false,
    mapsReady: true,
    showAfter: true,
    tilePreview: true,
    onShowAfter: () => {},
    onTilePreview: () => {},
    onPatchTiling: (partial) => setSession((prev) => ({
      ...prev,
      tiling: { ...prev.tiling, ...partial },
    })),
    onPatchNormal: (partial) => setSession((prev) => ({
      ...prev,
      normal: { ...prev.normal, ...partial },
    })),
    onPatchRoughness: (partial) => setSession((prev) => ({
      ...prev,
      roughness: { ...prev.roughness, ...partial },
    })),
    onPatchAo: (partial) => setSession((prev) => ({
      ...prev,
      ao: { ...prev.ao, ...partial },
    })),
    onClose: () => {},
    onApply: () => {},
  });
}

describe('PBR generator layout', () => {
  it('groups parameters in categories and uses material slider rows', async () => {
    let latest = createDefaultPbrSession();
    const { container } = await mount(h(ControlsHarness, {
      onSession: (session) => { latest = session; },
    }));

    expect(container.querySelector('[aria-label="Cancel"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Apply & Save"]')).not.toBeNull();
    expect(container.textContent).toMatch(/Tiling/);
    expect(container.textContent).toMatch(/Normal/);
    expect(container.textContent).toMatch(/Roughness/);
    expect(container.textContent).toMatch(/Height & AO/);

    const strength = fieldRow(container, 'Surface detail strength');
    expect(strength.querySelector('.bb-world-slider__range')).not.toBeNull();
    expect(strength.querySelector('[aria-label="Undo Surface detail strength"]')).not.toBeNull();
    expect(strength.querySelector('[aria-label="Copy Surface detail strength"]')).not.toBeNull();
    expect(strength.querySelector('[aria-label="Lock Surface detail strength"]')).not.toBeNull();

    const slider = strength.querySelector('.bb-world-slider__range');
    await setValue(slider, '2.5');
    await act(async () => {
      slider.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(latest.normal.strength).toBe(2.5);

    await openSection(container, 'Preview');
    expect(fieldRow(container, 'After (with maps)')).not.toBeUndefined();
  });

  it('resets the normal group from the category', async () => {
    let latest = createDefaultPbrSession();
    const { container } = await mount(h(ControlsHarness, {
      onSession: (session) => { latest = session; },
    }));
    const slider = fieldRow(container, 'Surface detail strength').querySelector('.bb-world-slider__range');
    await setValue(slider, '3');
    await act(async () => {
      slider.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(latest.normal.strength).toBe(3);
    const reset = [...container.querySelectorAll('button')]
      .find((button) => button.textContent.trim() === 'Reset normal');
    await click(reset);
    expect(latest.normal.strength).toBe(1.75);
  });
});

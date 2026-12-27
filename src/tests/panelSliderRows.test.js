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

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ registry: { schemaVersion: 1, assets: [] } }),
}));

vi.mock('../editor/aiAuthoring/AiAuthoringPanel.jsx', () => ({
  AiAuthoringPanel: () => null,
}));

const { DraftSliderField } = await import('../editor/details/draftSliderField.jsx');
const { ParticleDefinitionForm } = await import('../editor/particles/ParticleDefinitionForm.jsx');
const { RagdollFineTuneFields } = await import('../editor/characters/RagdollFineTuneFields.jsx');
const { listEditableRagdollJoints } = await import('../runtime/ragdoll/ragdollJointCatalog.js');
const {
  createParticleEmitterDefinition,
  createParticleSystemDefinition,
} = await import('../particles/ParticleSystemDefinition.js');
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

/** Focus, key-up, press, release and blur without changing anything: what tabbing through does. */
async function passThrough(row) {
  const range = row.querySelector('.bb-world-slider__range');
  const box = row.querySelector('.bb-world-slider__input');
  await act(async () => {
    range.focus();
    range.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
    range.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    range.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    range.blur();
  });
  await act(async () => { box.focus(); });
  await act(async () => {
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
}

async function releaseKey(el) {
  await act(async () => { el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true })); });
}

function rowOf(container, label) {
  return [...container.querySelectorAll('.bb-field--slider')]
    .find((node) => node.querySelector(`input[aria-label="${label}"]`));
}

function GestureHarness({ calls, cancellable = true }) {
  const [value, setValueState] = useState(0.4);
  return h(DraftSliderField, {
    label: 'Mix',
    value,
    min: 0,
    max: 1,
    step: 0.01,
    onChange: setValueState,
    onBegin: () => calls.push(`begin ${value}`),
    onCommit: () => calls.push('commit'),
    onCancel: cancellable ? () => calls.push('cancel') : undefined,
  });
}

describe('slider edits', () => {
  it('opens and commits a gesture only around a real change, keeping the Undo value', async () => {
    const calls = [];
    const { container } = await mount(h(GestureHarness, { calls }));
    const row = rowOf(container, 'Mix');
    const range = row.querySelector('.bb-world-slider__range');
    const undo = () => row.querySelector('[aria-label="Undo Mix"]');

    await passThrough(row);
    expect(calls).toEqual([]);
    expect(undo().disabled).toBe(true);

    await setValue(range, 0.8);
    await releaseKey(range);
    expect(calls).toEqual(['begin 0.4', 'commit']);

    await passThrough(row);
    expect(calls).toEqual(['begin 0.4', 'commit']);
    expect(undo().disabled).toBe(false);
    await click(undo());
    expect(range.value).toBe('0.4');
  });

  it('commits instead of leaving a gesture open when the field cannot cancel', async () => {
    const calls = [];
    const { container } = await mount(h(GestureHarness, { calls, cancellable: false }));
    const box = rowOf(container, 'Mix').querySelector('.bb-world-slider__input');
    await act(async () => { box.focus(); });
    await setValue(box, 0.9);
    await act(async () => {
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(calls).toEqual(['begin 0.4', 'commit']);
  });
});

describe('slider Undo and Lock per owner', () => {
  it('keeps one particle emitter from locking or restoring another', async () => {
    const draft = createParticleSystemDefinition({
      id: 'particle_scope',
      name: 'Scope',
      emitters: [
        createParticleEmitterDefinition({ id: 'em_a', name: 'First' }),
        createParticleEmitterDefinition({ id: 'em_b', name: 'Second' }),
      ],
    });
    function Particles({ system }) {
      const [value, setDraftState] = useState(system);
      return h(ParticleDefinitionForm, { draft: value, onChange: setDraftState });
    }
    const { container, rerender } = await mount(h(Particles, { key: 'a', system: draft }));
    const gravity = () => rowOf(container, 'Gravity');
    const emitterRow = (name) => [...container.querySelectorAll('.bb-particle-emitter-row')]
      .find((node) => node.textContent.includes(name));

    const range = gravity().querySelector('.bb-world-slider__range');
    await setValue(range, 2);
    await releaseKey(range);
    await click(gravity().querySelector('[aria-label="Lock Gravity"]'));

    await click(emitterRow('Second'));
    expect(gravity().querySelector('[aria-label="Undo Gravity"]').disabled).toBe(true);
    expect(gravity().querySelector('.bb-world-slider__range').disabled).toBe(false);

    await click(emitterRow('First'));
    expect(gravity().querySelector('.bb-world-slider__range').disabled).toBe(true);

    await rerender(h(Particles, { key: 'b', system: { ...draft, id: 'particle_other' } }));
    expect(gravity().querySelector('.bb-world-slider__range').disabled).toBe(false);
  });

  it('keeps one ragdoll joint from locking another', async () => {
    function Joints({ joint }) {
      return h(RagdollFineTuneFields, { selectedJointKey: joint });
    }
    const [first, second] = listEditableRagdollJoints().map((joint) => joint.key);
    const { container, rerender } = await mount(h(Joints, { joint: first }));
    await click(container.querySelector('[aria-label="Lock Bend min (°)"]'));
    await rerender(h(Joints, { joint: second }));
    expect(container.querySelector('[aria-label="Lock Bend min (°)"]')).not.toBeNull();
    await rerender(h(Joints, { joint: first }));
    expect(container.querySelector('[aria-label="Unlock Bend min (°)"]')).not.toBeNull();
  });
});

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

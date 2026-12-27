// @vitest-environment jsdom
/**
 * Material Editor actions are a compact icon bar.
 * Save, Save As, Undo, Redo, and Duplicate reuse the existing chrome icons.
 * Each button keeps its name, disabled rule, and click handler.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { MaterialEditorActions } from '../editor/materials/MaterialEditorActions.jsx';

afterEach(async () => {
  await cleanupMounted();
});

function button(container, label) {
  return container.querySelector(`[aria-label="${label}"]`);
}

describe('material editor actions', () => {
  it('names every action and shows an icon instead of a text label', async () => {
    const { container } = await mount(h(MaterialEditorActions, {
      hasBaseline: true,
      hasDraft: true,
      dirty: true,
      canUndo: true,
      canRedo: true,
      canCreateInstance: true,
      canConvert: true,
      canGeneratePbr: true,
    }));
    const labels = [
      'Save',
      'Save As…',
      'Undo',
      'Redo',
      'Cancel',
      'New',
      'Duplicate',
      'New Instance',
      'Choose parent material',
      'Generate PBR Maps',
    ];
    expect([...container.querySelectorAll('button')].map((el) => el.getAttribute('aria-label'))).toEqual(labels);
    for (const label of labels) {
      const el = button(container, label);
      expect(el, label).not.toBeNull();
      expect(el.querySelector('svg'), label).not.toBeNull();
      expect(el.textContent.trim(), label).toBe('');
      expect(el.disabled, label).toBe(false);
    }
    for (const label of ['Undo', 'Redo', 'Save', 'Save As…']) {
      expect(button(container, label).classList.contains('bb-btn--material-lg'), label).toBe(true);
      expect(button(container, label).querySelector('svg').getAttribute('width'), label).toBe('20');
    }
    expect(button(container, 'New').classList.contains('bb-btn--material-lg')).toBe(false);
    expect(button(container, 'Cancel').classList.contains('bb-btn--material-lg')).toBe(false);
    const pbr = button(container, 'Generate PBR Maps').querySelector('svg');
    const colors = [...pbr.querySelectorAll('[fill^="#"]')].map((node) => node.getAttribute('fill'));
    expect(new Set(colors).size).toBeGreaterThanOrEqual(6);
    expect(container.querySelector('[aria-label="Create material"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Material draft"]')).not.toBeNull();
  });

  it('keeps disabled rules and calls the matching handler', async () => {
    const handlers = {
      onCreate: vi.fn(),
      onDuplicate: vi.fn(),
      onCreateInstance: vi.fn(),
      onConvert: vi.fn(),
      onGeneratePbr: vi.fn(),
      onUndo: vi.fn(),
      onRedo: vi.fn(),
      onCancel: vi.fn(),
      onSave: vi.fn(),
      onSaveAs: vi.fn(),
    };
    const { container, rerender } = await mount(h(MaterialEditorActions, {
      hasBaseline: true,
      hasDraft: true,
      dirty: false,
      canUndo: false,
      canRedo: false,
      canCreateInstance: true,
      canConvert: false,
      canGeneratePbr: false,
      ...handlers,
    }));

    expect(button(container, 'Undo').disabled).toBe(true);
    expect(button(container, 'Redo').disabled).toBe(true);
    expect(button(container, 'Cancel').disabled).toBe(true);
    expect(button(container, 'Save').disabled).toBe(true);
    expect(button(container, 'Choose parent material').disabled).toBe(true);
    expect(button(container, 'Generate PBR Maps').disabled).toBe(true);
    expect(button(container, 'Save As…').disabled).toBe(false);

    await click(button(container, 'New'));
    expect(handlers.onCreate).toHaveBeenCalledTimes(1);

    await rerender(h(MaterialEditorActions, {
      hasBaseline: true,
      hasDraft: true,
      dirty: true,
      canUndo: true,
      canRedo: true,
      canCreateInstance: true,
      canConvert: true,
      canGeneratePbr: true,
      ...handlers,
    }));

    await click(button(container, 'Duplicate'));
    await click(button(container, 'New Instance'));
    await click(button(container, 'Choose parent material'));
    await click(button(container, 'Generate PBR Maps'));
    await click(button(container, 'Undo'));
    await click(button(container, 'Redo'));
    await click(button(container, 'Cancel'));
    await click(button(container, 'Save'));
    await click(button(container, 'Save As…'));

    expect(handlers.onDuplicate).toHaveBeenCalledTimes(1);
    expect(handlers.onCreateInstance).toHaveBeenCalledTimes(1);
    expect(handlers.onConvert).toHaveBeenCalledTimes(1);
    expect(handlers.onGeneratePbr).toHaveBeenCalledTimes(1);
    expect(handlers.onUndo).toHaveBeenCalledTimes(1);
    expect(handlers.onRedo).toHaveBeenCalledTimes(1);
    expect(handlers.onCancel).toHaveBeenCalledTimes(1);
    expect(handlers.onSave).toHaveBeenCalledTimes(1);
    expect(handlers.onSaveAs).toHaveBeenCalledTimes(1);
  });
});

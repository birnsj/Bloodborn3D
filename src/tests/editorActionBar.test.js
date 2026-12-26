// @vitest-environment jsdom
/**
 * Shared floating-editor action bar: named icon buttons, large Save / Save As,
 * and no visible text labels.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { EditorActionBar } from '../editor/layout/EditorActionBar.jsx';
import { IconPlus, IconSave, IconSaveAs } from '../ui/icons.jsx';

afterEach(async () => {
  await cleanupMounted();
});

describe('editor action bar', () => {
  it('names every action and shows an icon instead of a text label', async () => {
    const onSave = vi.fn();
    const { container } = await mount(h(EditorActionBar, {
      label: 'Editor actions',
      groups: [{
        label: 'Draft',
        actions: [
          { label: 'New', onClick: () => {}, icon: h(IconPlus) },
          { label: 'Save', primary: true, large: true, onClick: onSave, icon: h(IconSave, { width: 20, height: 20 }) },
          { label: 'Save As…', large: true, onClick: () => {}, icon: h(IconSaveAs, { width: 20, height: 20 }) },
        ],
      }],
    }));

    for (const label of ['New', 'Save', 'Save As…']) {
      const el = container.querySelector(`[aria-label="${label}"]`);
      expect(el, label).not.toBeNull();
      expect(el.querySelector('svg'), label).not.toBeNull();
      expect(el.textContent.trim(), label).toBe('');
    }
    expect(container.querySelector('[aria-label="Save"]').classList.contains('bb-btn--material-lg')).toBe(true);
    expect(container.querySelector('[aria-label="New"]').classList.contains('bb-btn--material-lg')).toBe(false);
    await click(container.querySelector('[aria-label="Save"]'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

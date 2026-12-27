// @vitest-environment jsdom
/**
 * Choose parent material opens a thumbnail list of parent materials.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { MaterialParentMenu } from '../editor/materials/MaterialParentMenu.jsx';

afterEach(async () => {
  await cleanupMounted();
  document.body.querySelectorAll('.bb-asset-select__menu').forEach((node) => node.remove());
});

const PARENTS = [
  {
    id: 'mat_stone',
    name: 'Stone',
    type: 'material',
    preview: { kind: 'image', url: '/assets/previews/stone.png' },
  },
  {
    id: 'mat_wood',
    name: 'Wood',
    type: 'material',
    preview: { kind: 'swatch', color: '#8a5a2b', secondary: '#2a3038' },
  },
];

describe('material parent thumbnail menu', () => {
  it('lists parent thumbnails and reports the chosen material', async () => {
    const onPick = vi.fn();
    const anchor = {
      getBoundingClientRect: () => ({
        top: 40, bottom: 64, left: 20, right: 48, width: 28, height: 24,
      }),
      contains: () => false,
    };
    await mount(h(MaterialParentMenu, {
      anchor,
      assets: PARENTS,
      onPick,
      onClose: () => {},
    }));

    const menu = document.body.querySelector('[aria-label="Parent materials"]');
    expect(menu).toBeTruthy();
    const options = [...menu.querySelectorAll('[role="option"]')];
    expect(options.map((opt) => opt.textContent)).toEqual(['Stone', 'Wood']);
    expect(options[0].querySelector('img')?.getAttribute('src')).toBe('/assets/previews/stone.png');
    expect(options[1].querySelector('.bb-asset-thumb--swatch')).toBeTruthy();

    await click(options[1]);
    expect(onPick).toHaveBeenCalledWith('mat_wood');
  });
});

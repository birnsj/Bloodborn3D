// @vitest-environment jsdom
/**
 * Asset dropdowns show the Content Browser thumbnail on the closed control and in the open list.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { AssetSelect } from '../editor/assets/AssetSelect.jsx';

vi.mock('../editor/details/MaterialDefinitionEditor.jsx', () => ({
  MaterialDefinitionEditor: () => null,
}));

const { BrushMaterialDetailsSection } = await import('../editor/details/BrushMaterialDetailsSection.jsx');
const { BrushComponent } = await import('../components/BrushComponent.js');
import {
  cleanupMounted,
  click,
  fieldControl,
  mount,
  setValue,
} from './helpers/reactTestUtils.js';

afterEach(async () => {
  await cleanupMounted();
  document.body.querySelectorAll('.bb-asset-select__menu').forEach((el) => el.remove());
});

const MATERIALS = [
  {
    id: 'mat_stone',
    name: 'Stone',
    kind: 'material',
    preview: { kind: 'image', url: '/assets/previews/stone.png' },
  },
  {
    id: 'mat_wood',
    name: 'Wood',
    kind: 'material',
    preview: { kind: 'swatch', color: '#8a5a2b', secondary: '#2a3038' },
  },
];

describe('AssetSelect thumbnails', () => {
  it('shows the chosen asset thumbnail on the closed control and in the list', async () => {
    const onChange = vi.fn();
    const { container } = await mount(h('label', { className: 'bb-field' }, [
      h('span', { className: 'bb-field__label', key: 'label' }, 'Material'),
      h(AssetSelect, {
        key: 'select',
        value: 'mat_stone',
        assets: MATERIALS,
        leading: [{ value: '', label: '(fallback color)' }],
        onChange,
      }),
    ]));

    const trigger = container.querySelector('.bb-asset-select__trigger');
    expect(trigger.querySelector('img')?.getAttribute('src')).toBe('/assets/previews/stone.png');
    expect(trigger.textContent).toContain('Stone');

    await click(trigger);
    const menu = document.body.querySelector('.bb-asset-select__menu');
    expect(menu).toBeTruthy();
    const options = [...menu.querySelectorAll('[role="option"]')];
    expect(options.some((opt) => opt.querySelector('img')?.getAttribute('src') === '/assets/previews/stone.png')).toBe(true);
    expect(options.some((opt) => opt.querySelector('.bb-asset-thumb--swatch'))).toBe(true);

    const wood = options.find((opt) => opt.textContent.includes('Wood'));
    await click(wood);
    expect(onChange).toHaveBeenCalledWith('mat_wood');
    expect(document.body.querySelector('.bb-asset-select__menu')).toBeNull();
  });

  it('keeps a native select so Details edits still go through the Material field', async () => {
    const updateSelectedBrush = vi.fn();
    const selectAsset = vi.fn();
    const { container } = await mount(h(BrushMaterialDetailsSection, {
      brush: new BrushComponent({ materialId: 'mat_stone' }),
      disabled: false,
      materials: MATERIALS,
      selectAsset,
      updateSelectedBrush,
    }));

    const select = fieldControl(container, 'Material');
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect(container.querySelector('.bb-asset-select__trigger img')).toBeTruthy();
    await setValue(select, 'mat_wood');
    expect(updateSelectedBrush).toHaveBeenCalledWith({ materialId: 'mat_wood', faceMaterials: null });
    expect(selectAsset).toHaveBeenCalledWith('mat_wood');
  });
});
